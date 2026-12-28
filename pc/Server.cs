// The part of Ellie for PC that talks to the TV: shared folders -> library -> small HTTP server.
//
//   GET /ellie/info                        {app, id, name, version}            no token needed
//   GET /ellie/pair?code=123456&name=...   {token}                             no token needed
//   GET /ellie/library?t=TOKEN             {name, folders:[..], videos:[..]}
//   GET /ellie/video/ID.ext?t=TOKEN        the file, with byte ranges for seeking
//   GET /ellie/thumb/ID.jpg?t=TOKEN        the picture Windows Explorer shows for the file
//   GET /ellie/frame/ID.jpg?t=TOKEN&at=90  picture at second 90, for the timeline (404 when Windows cannot read the format)
//   GET /ellie/details/ID.json?t=TOKEN     {tracks:[{type, format, lang, name}]} from the header of the file
//   GET /ellie/sub/ID.vtt?t=TOKEN          subtitle (.srt .vtt .ass .ssa .sub) converted to UTF-8 WebVTT
//
// The TV can only ask for IDs of files found in the shared folders, never for a path.
// Written for the C# 5 compiler that is part of Windows (see build.js).
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

namespace EllieForPC
{
    public class PairedTv { public string name { get; set; } public string tokenHash { get; set; } public string added { get; set; } }

    /// <summary>Settings kept in the user's profile. Tokens are stored as hashes only.</summary>
    public class Config
    {
        public string id { get; set; }
        public List<string> folders { get; set; }
        public List<PairedTv> tvs { get; set; }
        public bool trayHintShown { get; set; }

        [ScriptIgnore] public string Dir;
        string FilePath { get { return Path.Combine(Dir, "config.json"); } }

        public static Config Load(string dir)
        {
            Directory.CreateDirectory(dir);
            Config c = null;
            try { c = new JavaScriptSerializer().Deserialize<Config>(File.ReadAllText(Path.Combine(dir, "config.json"))); } catch { }
            if (c == null) c = new Config();
            c.Dir = dir;
            if (c.folders == null) c.folders = new List<string>();
            if (c.tvs == null) c.tvs = new List<PairedTv>();
            if (string.IsNullOrEmpty(c.id)) { c.id = Util.RandomHex(8); c.Save(); }
            return c;
        }
        public void Save()
        {
            lock (this)
            {
                string tmp = FilePath + ".tmp";
                File.WriteAllText(tmp, new JavaScriptSerializer().Serialize(this));
                if (File.Exists(FilePath)) File.Replace(tmp, FilePath, null); else File.Move(tmp, FilePath);
            }
        }
    }

    public static class Util
    {
        public static string RandomHex(int bytes)
        {
            var b = new byte[bytes];
            using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
            return Hex(b);
        }
        public static string RandomCode()
        {
            var b = new byte[4];
            using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
            return (BitConverter.ToUInt32(b, 0) % 1000000).ToString("000000");
        }
        public static string Hex(byte[] b) { return BitConverter.ToString(b).Replace("-", "").ToLowerInvariant(); }
        public static string Sha(string s) { using (var h = SHA256.Create()) return Hex(h.ComputeHash(Encoding.UTF8.GetBytes(s))); }

        /// <summary>IPv4 addresses of this PC on the home network, the one with a router first.</summary>
        public static List<string> LanAddresses()
        {
            return NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
                .OrderByDescending(n => n.GetIPProperties().GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork && !g.Address.Equals(IPAddress.Any)))
                .SelectMany(n => n.GetIPProperties().UnicastAddresses)
                .Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork && IsPrivate(a.Address) && !IPAddress.IsLoopback(a.Address))
                .Select(a => a.Address.ToString()).Where(a => !a.StartsWith("169.254.")).ToList();
        }
        public static bool IsPrivate(IPAddress ip)
        {
            if (IPAddress.IsLoopback(ip)) return true;
            byte[] b = ip.GetAddressBytes();
            if (b.Length != 4) return false;
            return b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] < 32) || (b[0] == 192 && b[1] == 168) || (b[0] == 169 && b[1] == 254);
        }
    }

    /* ======================= library ======================= */

    public class Sub { public string Id, Path, Label, Lang; }
    public class Video { public string Id, Path, Name, FolderId; public long Size; public DateTime Modified; public List<Sub> Subs = new List<Sub>(); }
    public class Folder { public string Id, Name, Path; }

    public class Library
    {
        [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern int StrCmpLogicalW(string a, string b);

        public static readonly Dictionary<string, string> Types = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
            {".mp4","video/mp4"},{".m4v","video/mp4"},{".mkv","video/x-matroska"},{".webm","video/webm"},{".mov","video/quicktime"},{".avi","video/x-msvideo"},
            {".ts","video/mp2t"},{".m2ts","video/mp2t"},{".mts","video/mp2t"},{".mpg","video/mpeg"},{".mpeg","video/mpeg"},{".vob","video/mpeg"},
            {".wmv","video/x-ms-wmv"},{".flv","video/x-flv"},{".3gp","video/3gpp"} };
        static readonly Dictionary<string, string> Langs = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
            {"ar","Arabic"},{"ara","Arabic"},{"arabic","Arabic"},{"en","English"},{"eng","English"},{"english","English"},{"fr","French"},{"fre","French"},{"fra","French"},{"french","French"},
            {"de","German"},{"ger","German"},{"deu","German"},{"german","German"},{"es","Spanish"},{"spa","Spanish"},{"spanish","Spanish"},{"it","Italian"},{"ita","Italian"},{"tr","Turkish"},{"tur","Turkish"} };

        public volatile List<Folder> Folders = new List<Folder>();
        public volatile List<Video> Videos = new List<Video>();
        public volatile Dictionary<string, Video> ById = new Dictionary<string, Video>();
        public volatile Dictionary<string, Sub> SubById = new Dictionary<string, Sub>();
        public volatile bool Scanning;
        public event Action Changed;

        readonly Config config;
        readonly AutoResetEvent wake = new AutoResetEvent(false);
        readonly List<FileSystemWatcher> watchers = new List<FileSystemWatcher>();

        public Library(Config c) { config = c; }

        public void Start() { new Thread(Loop) { IsBackground = true, Name = "library" }.Start(); }
        /// <summary>Call after the list of shared folders changed.</summary>
        public void Rescan() { wake.Set(); }

        void Loop()
        {
            while (true)
            {
                try { Scan(); } catch { Scanning = false; }
                Watch();
                wake.WaitOne(TimeSpan.FromMinutes(10));   // network drives do not always report changes
                Thread.Sleep(1500);                       // let a copy or rename finish first
            }
        }

        void Watch()
        {
            foreach (var w in watchers) w.Dispose();
            watchers.Clear();
            foreach (string f in Shared())
            {
                try
                {
                    var w = new FileSystemWatcher(f) { IncludeSubdirectories = true, NotifyFilter = NotifyFilters.FileName | NotifyFilters.DirectoryName };
                    FileSystemEventHandler h = (s, e) => { if (Relevant(e.FullPath)) wake.Set(); };
                    w.Created += h; w.Deleted += h; w.Renamed += (s, e) => wake.Set();
                    w.EnableRaisingEvents = true;
                    watchers.Add(w);
                }
                catch { }
            }
        }
        static bool Relevant(string p) { string e = Path.GetExtension(p); return e == "" || Types.ContainsKey(e) || IsSub(p); }
        static readonly string[] SubTypes = { ".srt", ".vtt", ".ass", ".ssa", ".sub" };
        static bool IsSub(string p) { return SubTypes.Contains(Path.GetExtension(p).ToLowerInvariant()); }
        List<string> Shared() { lock (config) return config.folders.ToList(); }

        void Scan()
        {
            Scanning = true; Raise();
            var folders = new List<Folder>(); var videos = new List<Video>();
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (string root in Shared()) ScanDir(new DirectoryInfo(root), folders, videos, seen, 0);

            // two folders called "Season 1" need their parent's name to be told apart
            foreach (var g in folders.GroupBy(f => f.Name, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1).ToList())
                foreach (var f in g) { var p = Directory.GetParent(f.Path); if (p != null) f.Name = p.Name.TrimEnd('\\') + " / " + f.Name; }

            var byId = new Dictionary<string, Video>(); var subs = new Dictionary<string, Sub>();
            foreach (var v in videos) { byId[v.Id] = v; foreach (var s in v.Subs) subs[s.Id] = s; }
            ById = byId; SubById = subs; Folders = folders; Videos = videos;
            Scanning = false; Raise();
        }
        void Raise() { var c = Changed; if (c != null) c(); }

        void ScanDir(DirectoryInfo dir, List<Folder> folders, List<Video> videos, HashSet<string> seen, int depth)
        {
            FileInfo[] files; DirectoryInfo[] dirs;
            try { files = dir.GetFiles(); dirs = dir.GetDirectories(); } catch { return; }   // no permission, or the drive is not connected
            if (depth > 12 || !seen.Add(dir.FullName.TrimEnd('\\'))) return;
            var here = files.Where(f => Types.ContainsKey(f.Extension) && (f.Attributes & (FileAttributes.Hidden | FileAttributes.System)) == 0
                && (f.Extension.ToLowerInvariant() != ".ts" || f.Length > 1000000)).ToArray();   // small .ts files are source code
            if (here.Length > 0)
            {
                Array.Sort(here, (a, b) => StrCmpLogicalW(a.Name, b.Name));
                var folder = new Folder { Id = "f" + Util.Sha(dir.FullName.ToLowerInvariant()).Substring(0, 16), Name = dir.Parent == null ? dir.FullName : dir.Name, Path = dir.FullName };
                folders.Add(folder);
                // a .sub with an .idx next to it contains pictures instead of text
                var subFiles = files.Where(f => IsSub(f.Name) && !(f.Extension.ToLowerInvariant() == ".sub" && File.Exists(Path.ChangeExtension(f.FullName, ".idx")))).ToArray();
                foreach (var f in here)
                {
                    var v = new Video { Id = "p" + Util.Sha(f.FullName.ToLowerInvariant()).Substring(0, 16), Path = f.FullName, Name = CleanName(Path.GetFileNameWithoutExtension(f.Name)),
                        FolderId = folder.Id, Size = f.Length, Modified = f.LastWriteTimeUtc };
                    string stem = Path.GetFileNameWithoutExtension(f.Name);
                    foreach (var s in subFiles)
                    {
                        string name = Path.GetFileNameWithoutExtension(s.Name);
                        bool own = name.Equals(stem, StringComparison.OrdinalIgnoreCase) || name.StartsWith(stem + ".", StringComparison.OrdinalIgnoreCase) || name.StartsWith(stem + "_", StringComparison.OrdinalIgnoreCase);
                        if (!own && here.Length > 1) continue;     // a folder with a single movie: any subtitle belongs to it
                        string tail = own ? name.Substring(stem.Length) : name, lang = null;
                        foreach (string w in tail.Split('.', '_', '-', ' ', '(', ')', '[', ']')) if (Langs.TryGetValue(w, out lang)) break;
                        v.Subs.Add(new Sub { Id = "s" + Util.Sha(s.FullName.ToLowerInvariant()).Substring(0, 16), Path = s.FullName, Lang = lang ?? "", Label = lang ?? "Subtitle " + (v.Subs.Count + 1) });
                    }
                    videos.Add(v);
                }
            }
            Array.Sort(dirs, (a, b) => StrCmpLogicalW(a.Name, b.Name));
            foreach (var d in dirs)
                if ((d.Attributes & (FileAttributes.Hidden | FileAttributes.System | FileAttributes.ReparsePoint)) == 0) ScanDir(d, folders, videos, seen, depth + 1);
        }

        static readonly Regex Junk = new Regex(@"[\s\(\[]+(2160p|1080p|1080i|720p|576p|480p|4k|uhd|web-?dl|web-?rip|web|blu-?ray|b[rd]rip|hdrip|dvdrip|dvd|hdtv|remux|x26[45]|h\.?26[45]|hevc|xvid|10bit|proper|repack|extended|unrated)\b.*$", RegexOptions.IgnoreCase | RegexOptions.Compiled);
        static readonly Regex Year = new Regex(@"^(.+?)[\s\(\[]+((?:19|20)\d\d)[\)\]]?$", RegexOptions.Compiled);

        /// <summary>"The.Movie.2019.1080p.BluRay.x264" -> "The Movie (2019)"</summary>
        public static string CleanName(string n)
        {
            string s = n;
            if (s.IndexOf(' ') < 0) s = s.Replace('.', ' ').Replace('_', ' ');
            s = Junk.Replace(s, "").Trim(' ', '-', '.', '[', '(');
            var y = Year.Match(s);
            if (y.Success) s = y.Groups[1].Value.Trim(' ', '-', '.') + " (" + y.Groups[2].Value + ")";
            return s.Length == 0 ? n : s;
        }
    }

    /* ======================= subtitles ======================= */

    public static class Subtitles
    {
        public static string ToVtt(string path)
        {
            string text = Decode(File.ReadAllBytes(path)).Replace("\r\n", "\n").Replace('\r', '\n').TrimStart('\uFEFF');
            if (text.StartsWith("WEBVTT")) return text;
            string type = Path.GetExtension(path).ToLowerInvariant();
            if (type == ".ass" || type == ".ssa") return Ass(text);
            if (type == ".sub" && text.StartsWith("{")) return MicroDvd(text);
            return "WEBVTT\n\n" + Regex.Replace(text, @"(\d{1,2}:\d\d:\d\d)[,.](\d{1,3})", m => m.Groups[1].Value.PadLeft(8, '0') + "." + m.Groups[2].Value.PadRight(3, '0'));
        }
        /// <summary>Dialogue: 0,0:00:01.00,0:00:03.50,Style,Name,0,0,0,,Text with {\codes} and \N line breaks. Only the words are kept.</summary>
        static string Ass(string text)
        {
            var cues = new List<Tuple<double, double, string>>(); int start = 1, end = 2, words = 9;
            bool events = false;
            foreach (string line in text.Split('\n'))
            {
                if (line.StartsWith("[")) events = line.StartsWith("[Events]", StringComparison.OrdinalIgnoreCase);
                if (!events) continue;
                if (line.StartsWith("Format:", StringComparison.OrdinalIgnoreCase))
                {
                    var names = line.Substring(7).Split(',').Select(x => x.Trim().ToLowerInvariant()).ToList();
                    if (names.Contains("start") && names.Contains("end") && names.Contains("text")) { start = names.IndexOf("start"); end = names.IndexOf("end"); words = names.IndexOf("text"); }
                }
                if (!line.StartsWith("Dialogue:", StringComparison.OrdinalIgnoreCase)) continue;
                var p = line.Substring(9).Split(new[] { ',' }, words + 1); double a, b;
                if (p.Length <= words || !AssTime(p[start], out a) || !AssTime(p[end], out b)) continue;
                if (Regex.IsMatch(p[words], @"\\p[1-9]")) continue;              // a drawing, not words
                string t = Regex.Replace(p[words], @"\{[^}]*\}", "").Replace("\\N", "\n").Replace("\\n", "\n").Replace("\\h", " ").Trim();
                if (t.Length > 0) cues.Add(Tuple.Create(a, b, t));
            }
            return Vtt(cues.OrderBy(c => c.Item1));
        }
        static bool AssTime(string s, out double seconds)
        {
            var m = Regex.Match(s, @"^\s*(\d+):(\d\d):(\d\d(?:\.\d+)?)\s*$"); seconds = 0;
            if (m.Success) seconds = int.Parse(m.Groups[1].Value) * 3600 + int.Parse(m.Groups[2].Value) * 60 + double.Parse(m.Groups[3].Value, CultureInfo.InvariantCulture);
            return m.Success;
        }
        /// <summary>{100}{150}First|Second: numbers of pictures. The first line may say how many there are in a second.</summary>
        static string MicroDvd(string text)
        {
            double fps = 23.976; var cues = new List<Tuple<double, double, string>>();
            foreach (Match m in Regex.Matches(text, @"^\{(\d+)\}\{(\d*)\}(.*)$", RegexOptions.Multiline))
            {
                double a = double.Parse(m.Groups[1].Value), b = m.Groups[2].Value == "" ? a + fps * 4 : double.Parse(m.Groups[2].Value), f; string t = m.Groups[3].Value.Trim();
                if (a <= 1 && double.TryParse(t.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out f)) { if (f > 10 && f < 100) fps = f; continue; }
                t = Regex.Replace(t, @"\{[^}]*\}", "").Replace("|", "\n");
                if (t.Length > 0) cues.Add(Tuple.Create(a / fps, b / fps, t));
            }
            return Vtt(cues);
        }
        static string Vtt(IEnumerable<Tuple<double, double, string>> cues)
        {
            var s = new StringBuilder("WEBVTT\n\n");
            foreach (var c in cues) s.Append(Clock(c.Item1)).Append(" --> ").Append(Clock(c.Item2)).Append('\n').Append(Regex.Replace(c.Item3, @"\n\s*\n", "\n")).Append("\n\n");
            return s.ToString();
        }
        static string Clock(double t) { return TimeSpan.FromMilliseconds(Math.Round(t * 1000)).ToString(@"hh\:mm\:ss\.fff"); }

        /// <summary>UTF-8/UTF-16 when valid, otherwise Windows Arabic or Western depending on how much is not plain ASCII.</summary>
        static string Decode(byte[] b)
        {
            if (b.Length > 1 && b[0] == 0xFF && b[1] == 0xFE) return Encoding.Unicode.GetString(b);
            if (b.Length > 1 && b[0] == 0xFE && b[1] == 0xFF) return Encoding.BigEndianUnicode.GetString(b);
            try { return new UTF8Encoding(false, true).GetString(b); } catch (DecoderFallbackException) { }
            int high = b.Count(x => x >= 0xC0), low = b.Count(x => (x >= 'a' && x <= 'z') || (x >= 'A' && x <= 'Z'));
            return Encoding.GetEncoding(high > low / 3 ? 1256 : 1252).GetString(b);
        }
    }

    /* ======================= thumbnails: the same pictures Explorer shows ======================= */

    public class Thumbnails
    {
        [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr bitmap); }
        [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        static extern void SHCreateItemFromParsingName(string path, IntPtr bind, [MarshalAs(UnmanagedType.LPStruct)] Guid iid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory item);
        [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);

        class Job { public string Path; public byte[] Result; public ManualResetEvent Done = new ManualResetEvent(false); }
        readonly Queue<Job> jobs = new Queue<Job>();
        readonly string dir;

        public Thumbnails(string cacheDir)
        {
            dir = cacheDir; Directory.CreateDirectory(dir);
            var t = new Thread(Work) { IsBackground = true, Name = "thumbnails" };
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
        }

        public byte[] Get(Video v)
        {
            string file = Path.Combine(dir, v.Id + "-" + v.Modified.Ticks.ToString("x") + ".jpg");
            try { if (File.Exists(file)) return File.ReadAllBytes(file); } catch { }
            var j = new Job { Path = v.Path };
            lock (jobs) { jobs.Enqueue(j); Monitor.Pulse(jobs); }
            j.Done.WaitOne(20000);
            if (j.Result != null) try { File.WriteAllBytes(file, j.Result); } catch { }
            return j.Result;
        }

        void Work()
        {
            while (true)
            {
                Job j;
                lock (jobs) { while (jobs.Count == 0) Monitor.Wait(jobs); j = jobs.Dequeue(); }
                try { j.Result = Extract(j.Path); } catch { }
                j.Done.Set();
            }
        }
        static byte[] Extract(string path)
        {
            IShellItemImageFactory f; IntPtr h = IntPtr.Zero;
            SHCreateItemFromParsingName(path, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out f);
            try
            {
                if (f.GetImage(new SIZE { cx = 640, cy = 640 }, 0x8 | 0x1, out h) != 0) return null;   // thumbnail only, never the file icon
                using (var bmp = Image.FromHbitmap(h))
                using (var ms = new MemoryStream())
                {
                    var q = new EncoderParameters(1); q.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, 82L);
                    bmp.Save(ms, ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg"), q);
                    return ms.ToArray();
                }
            }
            finally { if (h != IntPtr.Zero) DeleteObject(h); Marshal.ReleaseComObject(f); }
        }
    }

    /* ======================= HTTP server ======================= */

    public class Server
    {
        public const int FirstPort = 47810;
        public string Name = Environment.MachineName;
        public const string Version = "1.1.1";
        [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);

        public int Port { get; private set; }
        public string Code { get; private set; }
        public event Action Changed;       // code or list of TVs changed

        readonly Config config; readonly Library library; readonly Thumbnails thumbs; readonly Frames frames = new Frames();
        readonly SemaphoreSlim slots = new SemaphoreSlim(64);
        TcpListener listener;
        int wrongCodes; DateTime lockedUntil;

        public Server(Config c, Library l, Thumbnails t) { config = c; library = l; thumbs = t; Code = Util.RandomCode(); }

        /// <summary>localOnly listens on 127.0.0.1 only (used by the tests; no firewall question).</summary>
        public void Start(bool localOnly, int port)
        {
            for (int p = port; ; p++)
            {
                try { listener = new TcpListener(localOnly ? IPAddress.Loopback : IPAddress.Any, p) { ExclusiveAddressUse = true }; listener.Start(50); Port = p; break; }
                catch (SocketException) { if (p >= port + 4) throw; }
            }
            new Thread(Accept) { IsBackground = true, Name = "http" }.Start();
        }

        void Accept()
        {
            while (true)
            {
                TcpClient c;
                try { c = listener.AcceptTcpClient(); } catch { Thread.Sleep(200); continue; }
                if (!Util.IsPrivate(((IPEndPoint)c.Client.RemoteEndPoint).Address) || !slots.Wait(0)) { c.Close(); continue; }
                new Thread(() => { try { Serve(c); } catch { } finally { c.Close(); slots.Release(); } }) { IsBackground = true }.Start();
            }
        }

        void Serve(TcpClient c)
        {
            c.NoDelay = true; c.ReceiveTimeout = 30000;
            c.SendTimeout = 0;      // a paused movie stops reading for as long as it is paused
            c.Client.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true);
            var net = c.GetStream();
            var input = new BufferedStream(net, 8192);
            while (true)
            {
                string line = ReadLine(input);
                if (string.IsNullOrEmpty(line)) return;
                string[] parts = line.Split(' ');
                if (parts.Length < 3) return;
                var headers = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                for (string h; (h = ReadLine(input)) != ""; )
                {
                    if (h == null || headers.Count > 100) return;
                    int i = h.IndexOf(':');
                    if (i > 0) headers[h.Substring(0, i).Trim()] = h.Substring(i + 1).Trim();
                }
                if (headers.ContainsKey("Content-Length") && headers["Content-Length"] != "0") return;   // nothing here takes a body
                bool keep = !(headers.ContainsKey("Connection") && headers["Connection"].ToLowerInvariant() == "close");
                Handle(net, parts[0], parts[1], headers, ((IPEndPoint)c.Client.RemoteEndPoint).Address.ToString());
                if (!keep) return;
            }
        }
        static string ReadLine(Stream s)
        {
            var b = new List<byte>();
            for (int x; (x = s.ReadByte()) >= 0; )
            {
                if (x == '\n') return Encoding.UTF8.GetString(b.ToArray()).TrimEnd('\r');
                b.Add((byte)x);
                if (b.Count > 8192) return null;
            }
            return null;
        }

        void Handle(Stream o, string method, string target, Dictionary<string, string> headers, string remote)
        {
            if (method == "OPTIONS") { Send(o, 204, null, new byte[0], false, "Access-Control-Allow-Methods: GET, HEAD\r\nAccess-Control-Allow-Headers: Range\r\nAccess-Control-Allow-Private-Network: true\r\n"); return; }
            bool head = method == "HEAD";
            if (method != "GET" && !head) { Error(o, 405, head); return; }
            string path = target, query = "";
            int qi = target.IndexOf('?');
            if (qi >= 0) { path = target.Substring(0, qi); query = target.Substring(qi + 1); }
            var q = new Dictionary<string, string>();
            foreach (string kv in query.Split('&')) { int e = kv.IndexOf('='); if (e > 0) q[kv.Substring(0, e)] = Uri.UnescapeDataString(kv.Substring(e + 1).Replace('+', ' ')); }

            if (path == "/ellie/info") { Json(o, 200, new { app = "ellie-for-pc", id = config.id, name = Name, version = Version }, head); return; }
            if (path == "/ellie/pair") { Pair(o, q, head); return; }
            string token; q.TryGetValue("t", out token);
            if (!Allowed(token)) { Json(o, 401, new { error = "not paired" }, head); return; }

            var m = Regex.Match(path, @"^/ellie/(library|video|thumb|frame|details|sub)(?:/([a-z0-9]+)(?:\.\w+)?)?$");
            if (!m.Success) { Error(o, 404, head); return; }
            string id = m.Groups[2].Value; Video v; Sub s;
            switch (m.Groups[1].Value)
            {
                case "library": SendLibrary(o, head); return;
                case "video": if (library.ById.TryGetValue(id, out v)) SendFile(o, v, headers, head); else Error(o, 404, head); return;
                case "thumb":
                    byte[] jpg = library.ById.TryGetValue(id, out v) ? thumbs.Get(v) : null;
                    if (jpg == null) Error(o, 404, head); else Send(o, 200, "image/jpeg", jpg, head, "Cache-Control: max-age=86400\r\n");
                    return;
                case "frame":
                    string at; int second; q.TryGetValue("at", out at);
                    byte[] shot = library.ById.TryGetValue(id, out v) && int.TryParse(at, out second) ? frames.Get(v, second) : null;
                    if (shot == null) Error(o, 404, head); else Send(o, 200, "image/jpeg", shot, head, "Cache-Control: max-age=86400\r\n");
                    return;
                case "details":
                    if (library.ById.TryGetValue(id, out v)) Json(o, 200, new { tracks = Tracks.Read(v.Path) }, head); else Error(o, 404, head);
                    return;
                default:
                    if (!library.SubById.TryGetValue(id, out s) || !File.Exists(s.Path) || new FileInfo(s.Path).Length > 5000000) { Error(o, 404, head); return; }
                    Send(o, 200, "text/vtt; charset=utf-8", Encoding.UTF8.GetBytes(Subtitles.ToVtt(s.Path)), head, "");
                    return;
            }
        }

        bool Allowed(string token)
        {
            if (string.IsNullOrEmpty(token)) return false;
            string h = Util.Sha(token);
            lock (config) return config.tvs.Any(t => t.tokenHash == h);
        }

        void Pair(Stream o, Dictionary<string, string> q, bool head)
        {
            string code, name; q.TryGetValue("code", out code); q.TryGetValue("name", out name);
            string token = null; bool locked;
            lock (this)
            {
                locked = DateTime.UtcNow < lockedUntil;
                if (!locked)
                {
                    if (code == Code)
                    {
                        token = Util.RandomHex(24);
                        name = Regex.Replace(name ?? "", @"[^\w \-\.\(\)]", "").Trim();
                        lock (config) config.tvs.Add(new PairedTv { name = name.Length == 0 ? "TV" : name.Substring(0, Math.Min(40, name.Length)), tokenHash = Util.Sha(token), added = DateTime.Now.ToString("yyyy-MM-dd HH:mm") });
                        config.Save();
                        wrongCodes = 0; Code = Util.RandomCode();
                    }
                    else if (++wrongCodes >= 5) { wrongCodes = 0; lockedUntil = DateTime.UtcNow.AddSeconds(30); Code = Util.RandomCode(); }   // no guessing
                }
            }
            if (token != null) Json(o, 200, new { token = token }, head);
            else Json(o, locked ? 429 : 403, new { error = locked ? "locked" : "wrong code" }, head);
            var c = Changed; if (c != null) c();
        }

        public void RemoveTv(PairedTv tv) { lock (config) config.tvs.Remove(tv); config.Save(); }

        void SendLibrary(Stream o, bool head)
        {
            Json(o, 200, new
            {
                name = Name, frames = true, scanning = library.Scanning, shared = config.folders.Count,
                folders = library.Folders.Select(f => new { id = f.Id, name = f.Name }),
                videos = library.Videos.Select(v => new { id = v.Id, name = v.Name, folder = v.FolderId, size = v.Size, added = (long)(v.Modified - new DateTime(1970, 1, 1)).TotalSeconds,
                    ext = Path.GetExtension(v.Path).TrimStart('.').ToLowerInvariant(), subs = v.Subs.Select(s => new { id = s.Id, label = s.Label, lang = s.Lang }) })
            }, head);
        }

        void SendFile(Stream o, Video v, Dictionary<string, string> headers, bool head)
        {
            FileStream f;
            try { f = new FileStream(v.Path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16, FileOptions.SequentialScan); }
            catch { Error(o, 404, head); return; }
            using (f)
            {
                long len = f.Length, from = 0, to = len - 1; string range; int status = 200;
                if (headers.TryGetValue("Range", out range))
                {
                    var m = Regex.Match(range, @"^bytes=(\d*)-(\d*)$");
                    long a, b; bool hasA = long.TryParse(m.Groups[1].Value, out a), hasB = long.TryParse(m.Groups[2].Value, out b);
                    if (m.Success && (hasA || hasB))
                    {
                        if (hasA) { from = a; if (hasB) to = Math.Min(b, len - 1); } else from = Math.Max(0, len - b);
                        if (from > to || from >= len) { Send(o, 416, null, new byte[0], head, "Content-Range: bytes */" + len + "\r\n"); return; }
                        status = 206;
                    }
                }
                Header(o, status, Library.Types[Path.GetExtension(v.Path)], to - from + 1,
                    "Accept-Ranges: bytes\r\n" + (status == 206 ? "Content-Range: bytes " + from + "-" + to + "/" + len + "\r\n" : ""));
                if (head) return;
                f.Position = from;
                var buf = new byte[1 << 18]; long left = to - from + 1; int awake = Environment.TickCount - 60000;
                while (left > 0)
                {
                    int n = f.Read(buf, 0, (int)Math.Min(buf.Length, left));
                    if (n <= 0) throw new IOException("file became shorter");
                    o.Write(buf, 0, n); left -= n;
                    if (Environment.TickCount - awake > 30000) { awake = Environment.TickCount; SetThreadExecutionState(1); }   // the PC should not sleep during a movie
                }
            }
        }

        static void Json(Stream o, int status, object data, bool head)
        {
            var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            Send(o, status, "application/json; charset=utf-8", Encoding.UTF8.GetBytes(js.Serialize(data)), head, "Cache-Control: no-store\r\n");
        }
        static void Error(Stream o, int status, bool head) { Send(o, status, "text/plain", Encoding.ASCII.GetBytes("error " + status), head, ""); }
        static void Send(Stream o, int status, string type, byte[] body, bool head, string extra)
        {
            Header(o, status, type, body.Length, extra);
            if (!head) o.Write(body, 0, body.Length);
        }
        static void Header(Stream o, int status, string type, long length, string extra)
        {
            var text = new Dictionary<int, string> { {200,"OK"},{204,"No Content"},{206,"Partial Content"},{401,"Unauthorized"},{403,"Forbidden"},{404,"Not Found"},{405,"Method Not Allowed"},{416,"Range Not Satisfiable"},{429,"Too Many Requests"} };
            byte[] h = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + " " + text[status] + "\r\nServer: EllieForPC\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Expose-Headers: Content-Range, Content-Length\r\n"
                + (type == null ? "" : "Content-Type: " + type + "\r\nX-Content-Type-Options: nosniff\r\n") + (status == 204 ? "" : "Content-Length: " + length + "\r\n") + extra + "\r\n");
            o.Write(h, 0, h.Length);
        }
    }
}
