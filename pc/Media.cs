// What is inside a video file, and pictures from the middle of it. Uses only what Windows 10/11 already has.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Media.Editing;
using Windows.Storage;
using Windows.Storage.Streams;

namespace EllieForPC
{
    /* ======================= pictures for the timeline ======================= */

    /// <summary>One picture every 10 seconds, made when the TV asks for it. Null when Windows cannot read the format.</summary>
    public class Frames
    {
        const int Step = 10, Keep = 400;
        readonly Dictionary<string, byte[]> made = new Dictionary<string, byte[]>();
        readonly Queue<string> order = new Queue<string>();
        readonly HashSet<string> unreadable = new HashSet<string>();
        string openId; object open; DateTime used; readonly Timer closer;

        public Frames() { closer = new Timer(x => { lock (this) if (open != null && DateTime.UtcNow - used > TimeSpan.FromMinutes(2)) { open = null; openId = null; GC.Collect(); } }, null, 60000, 60000); }

        public byte[] Get(Video v, int second)
        {
            second = Math.Max(0, second / Step * Step);
            string file = v.Id + v.Modified.Ticks, key = file + "." + second; byte[] jpg;
            lock (this)      // one at a time: the TV waits for a picture before it asks for the next
            {
                if (made.TryGetValue(key, out jpg)) return jpg;
                if (unreadable.Contains(file)) return null;
                try { jpg = Make(v.Path, file, second); }
                catch { if (openId != file) unreadable.Add(file); return null; }
                finally { used = DateTime.UtcNow; }
                made[key] = jpg; order.Enqueue(key);
                if (order.Count > Keep) made.Remove(order.Dequeue());
                return jpg;
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]     // so that a Windows without these parts fails here, inside the try above
        byte[] Make(string path, string file, int second)
        {
            if (openId != file)
            {
                open = null; openId = null;
                var c = new MediaComposition();
                c.Clips.Add(Wait(MediaClip.CreateFromFileAsync(Wait(StorageFile.GetFileFromPathAsync(path)))));
                open = c; openId = file;
            }
            var all = (MediaComposition)open;
            if (second >= all.Duration.TotalSeconds) second = Math.Max(0, (int)all.Duration.TotalSeconds - 1);
            using (var s = Wait(all.GetThumbnailAsync(TimeSpan.FromSeconds(second), 0, 180, VideoFramePrecision.NearestKeyFrame)))
            using (var r = new DataReader(s.GetInputStreamAt(0)))
            {
                var load = r.LoadAsync((uint)s.Size);
                while (load.Status == AsyncStatus.Started) Thread.Sleep(2);
                var b = new byte[load.GetResults()];
                r.ReadBytes(b);
                return b;
            }
        }
        static T Wait<T>(IAsyncOperation<T> op)
        {
            for (int i = 0; op.Status == AsyncStatus.Started; i++) { if (i > 1000) { op.Cancel(); throw new TimeoutException(); } Thread.Sleep(10); }
            return op.GetResults();
        }
    }

    /* ======================= tracks of a file ======================= */

    public class Track { public string type, format, lang, name; }

    /// <summary>Reads only the header of MKV, WebM, MP4 and MOV files: which picture and sound formats are in it.</summary>
    public static class Tracks
    {
        static readonly Dictionary<string, string> Names = new Dictionary<string, string> {
            {"A_DTS","DTS"},{"A_TRUEHD","Dolby TrueHD"},{"A_MLP","Dolby TrueHD"},{"A_AC3","Dolby Digital"},{"A_EAC3","Dolby Digital Plus"},{"A_AAC","AAC"},{"A_OPUS","Opus"},{"A_VORBIS","Vorbis"},{"A_FLAC","FLAC"},{"A_MPEG/L3","MP3"},{"A_MPEG/L2","MP2"},{"A_PCM","PCM"},{"A_ALAC","ALAC"},
            {"V_MPEG4/ISO/AVC","H.264"},{"V_MPEGH/ISO/HEVC","HEVC"},{"V_AV1","AV1"},{"V_VP9","VP9"},{"V_VP8","VP8"},{"V_MPEG4","MPEG-4"},{"V_MPEG2","MPEG-2"},{"V_MS/VFW","VC-1"},
            {"avc1","H.264"},{"avc3","H.264"},{"hvc1","HEVC"},{"hev1","HEVC"},{"dvh1","Dolby Vision"},{"dvhe","Dolby Vision"},{"av01","AV1"},{"vp09","VP9"},{"mp4v","MPEG-4"},{"apch","ProRes"},{"apcn","ProRes"},
            {"mp4a","AAC"},{"ac-3","Dolby Digital"},{"ec-3","Dolby Digital Plus"},{"ac-4","Dolby AC-4"},{"dtsc","DTS"},{"dtsh","DTS"},{"dtsl","DTS"},{"dtse","DTS"},{"mlpa","Dolby TrueHD"},{"Opus","Opus"},{"fLaC","FLAC"},{"alac","ALAC"},{".mp3","MP3"} };

        public static List<Track> Read(string path)
        {
            try
            {
                using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                {
                    var b = new byte[8]; if (f.Read(b, 0, 8) < 8) return new List<Track>();
                    f.Position = 0;
                    if (b[0] == 0x1A && b[1] == 0x45 && b[2] == 0xDF && b[3] == 0xA3) return Mkv(f);
                    string t = Encoding.ASCII.GetString(b, 4, 4);
                    return t == "ftyp" || t == "moov" || t == "mdat" || t == "wide" || t == "free" ? Mp4(f) : new List<Track>();
                }
            }
            catch { return new List<Track>(); }      // damaged or unusual: say nothing about it
        }
        static string Nice(string id) { foreach (var n in Names.OrderByDescending(n => n.Key.Length)) if (id.StartsWith(n.Key, StringComparison.Ordinal)) return n.Value; return id.Trim(); }

        /* ---- Matroska: id, size, content ---- */
        static long Number(Stream s, bool keepMark)
        {
            int first = s.ReadByte(); if (first <= 0) throw new InvalidDataException();
            int n = 1; for (int mask = 0x80; (first & mask) == 0; mask >>= 1) n++;
            long v = keepMark ? first : first & (0xFF >> n); bool all = (first & (0xFF >> n)) == (0xFF >> n);
            for (int i = 1; i < n; i++) { int x = s.ReadByte(); if (x < 0) throw new EndOfStreamException(); v = v * 256 + x; all &= x == 0xFF; }
            return !keepMark && all ? -1 : v;       // all ones = length unknown
        }
        static byte[] Bytes(Stream s, long n) { if (n < 0 || n > 1 << 24) throw new InvalidDataException(); var b = new byte[n]; int at = 0, r; while (at < n && (r = s.Read(b, at, (int)n - at)) > 0) at += r; return b; }

        static List<Track> Mkv(Stream s)
        {
            Number(s, true); long skip = Number(s, false); s.Position += skip;     // EBML header
            if (Number(s, true) != 0x18538067) return new List<Track>();   // Segment
            Number(s, false);
            for (int i = 0; i < 200 && s.Position < s.Length; i++)
            {
                long id = Number(s, true), size = Number(s, false);
                if (id == 0x1654AE6B) return MkvTracks(new MemoryStream(Bytes(s, size)));
                if (size < 0 || id == 0x1F43B675) break;                  // the pictures start: no header before them
                s.Position += size;
            }
            return new List<Track>();
        }
        static List<Track> MkvTracks(Stream s)
        {
            var list = new List<Track>();
            while (s.Position < s.Length)
            {
                long id = Number(s, true); var body = Bytes(s, Number(s, false));
                if (id != 0xAE) continue;
                var t = new Track { type = "", format = "", lang = "eng", name = "" }; var m = new MemoryStream(body);
                while (m.Position < m.Length)
                {
                    long e = Number(m, true); var v = Bytes(m, Number(m, false)); string text = Encoding.UTF8.GetString(v).TrimEnd('\0');
                    if (e == 0x83) t.type = v.Length == 0 ? "" : v[0] == 1 ? "video" : v[0] == 2 ? "audio" : v[0] == 17 ? "text" : "";
                    else if (e == 0x86) t.format = Nice(text); else if (e == 0x22B59C) t.lang = text; else if (e == 0x536E) t.name = text;
                }
                if (t.type != "") list.Add(t);
            }
            return list;
        }

        /* ---- MP4: size, name, content ---- */
        static uint U32(byte[] b, long at) { return (uint)(b[at] << 24 | b[at + 1] << 16 | b[at + 2] << 8 | b[at + 3]); }
        static List<Track> Mp4(Stream s)
        {
            while (s.Position + 8 <= s.Length)
            {
                long start = s.Position; var head = Bytes(s, 8); long size = U32(head, 0);
                if (size == 1) { var big = Bytes(s, 8); size = (long)U32(big, 0) * 4294967296L + U32(big, 4); }
                if (size == 0) size = s.Length - start;
                if (size < 8) break;
                if (Encoding.ASCII.GetString(head, 4, 4) == "moov")
                {
                    if (size > 200000000) break;
                    var b = new byte[start + size - s.Position]; int at = 0, r; while (at < b.Length && (r = s.Read(b, at, b.Length - at)) > 0) at += r;
                    var list = new List<Track>();
                    foreach (var trak in Boxes(b, 0, b.Length, "trak")) { var t = Trak(b, trak); if (t != null) list.Add(t); }
                    return list;
                }
                s.Position = start + size;
            }
            return new List<Track>();
        }
        static IEnumerable<long[]> Boxes(byte[] b, long from, long to, string name)
        {
            while (from + 8 <= to)
            {
                long size = U32(b, from); if (size < 8 || from + size > to) yield break;
                if (Encoding.ASCII.GetString(b, (int)from + 4, 4) == name) yield return new[] { from + 8, from + size };
                from += size;
            }
        }
        static long[] Inside(byte[] b, long[] box, params string[] names) { foreach (string n in names) { if (box == null) return null; box = Boxes(b, box[0], box[1], n).FirstOrDefault(); } return box; }
        static Track Trak(byte[] b, long[] trak)
        {
            var mdia = Inside(b, trak, "mdia"); var hdlr = Inside(b, mdia ?? new long[] { 0, 0 }, "hdlr"); var stsd = Inside(b, mdia ?? new long[] { 0, 0 }, "minf", "stbl", "stsd"); var mdhd = Inside(b, mdia ?? new long[] { 0, 0 }, "mdhd");
            if (hdlr == null || stsd == null || stsd[1] - stsd[0] < 16) return null;
            string kind = Encoding.ASCII.GetString(b, (int)hdlr[0] + 8, 4), lang = "und";
            if (kind != "vide" && kind != "soun") return null;
            if (mdhd != null) { long at = mdhd[0] + (b[mdhd[0]] == 1 ? 32 : 20); int l = b[at] << 8 | b[at + 1]; if (l >= 0x400) lang = "" + (char)((l >> 10 & 31) + 96) + (char)((l >> 5 & 31) + 96) + (char)((l & 31) + 96); }
            return new Track { type = kind == "vide" ? "video" : "audio", format = Nice(Encoding.ASCII.GetString(b, (int)stsd[0] + 12, 4)), lang = lang, name = "" };
        }
    }
}
