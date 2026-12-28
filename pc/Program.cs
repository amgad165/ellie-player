// Window and tray icon of Ellie for PC.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Ellie for PC")]
[assembly: AssemblyProduct("Ellie for PC")]
[assembly: AssemblyDescription("Shares your video folders with Ellie Pro Player on your TV")]
[assembly: AssemblyCompany("AmgadTech")]
[assembly: AssemblyVersion("1.0.0.0")]

namespace EllieForPC
{
    static class Program
    {
        /* Options, used by the tests:
             --config DIR   keep settings in DIR
             --local        listen on this PC only
             --port N
             --headless     no window; prints the port and the TV code (--name NAME: name shown on the TV)
             --tray         start hidden in the tray (used by "Start with Windows") */
        [STAThread]
        static void Main(string[] args)
        {
            Func<string, string> opt = n => { int i = Array.IndexOf(args, n); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; };
            bool headless = args.Contains("--headless"), local = args.Contains("--local");
            string custom = opt("--config");
            string dir = custom ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "EllieForPC");

            bool first; var mutex = new Mutex(true, "EllieForPC-" + Util.Sha(dir.ToLowerInvariant()).Substring(0, 12), out first);
            var show = new EventWaitHandle(false, EventResetMode.AutoReset, "EllieForPC-show-" + Util.Sha(dir.ToLowerInvariant()).Substring(0, 12));
            if (!first) { show.Set(); return; }      // already running: bring that window to the front

            var config = Config.Load(dir);
            var library = new Library(config);
            var server = new Server(config, library, new Thumbnails(Path.Combine(custom ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "EllieForPC"), "thumbs")));
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try { server.Start(local, opt("--port") == null ? Server.FirstPort : int.Parse(opt("--port"))); }
            catch (Exception e)
            {
                if (headless) Console.WriteLine("error " + e.Message);
                else MessageBox.Show("Ellie for PC could not start its connection for the TV.\n\n" + e.Message, "Ellie for PC", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return;
            }
            if (headless && opt("--name") != null) server.Name = opt("--name");
            library.Start();
            if (headless)
            {
                Console.WriteLine("ready " + server.Port + " " + server.Code);
                server.Changed += () => Console.WriteLine("code " + server.Code);
                Thread.Sleep(Timeout.Infinite);
            }
            Application.Run(new MainWindow(config, library, server, show, args.Contains("--tray")));
            GC.KeepAlive(mutex);
        }
    }

    class MainWindow : Form
    {
        const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
        static readonly Color Brand = Color.FromArgb(0xC2, 0x25, 0x5F), Ink = Color.FromArgb(0x17, 0x1B, 0x24), Muted = Color.FromArgb(0x5A, 0x63, 0x73), Line = Color.FromArgb(0xD9, 0xDE, 0xE7);

        readonly Config config; readonly Library library; readonly Server server;
        readonly float scale;
        readonly NotifyIcon tray; readonly ListBox folders, tvs;
        readonly Label count, code, address, noTv; readonly Button removeFolder, removeTv;
        bool quitting, startHidden;

        int S(int n) { return (int)Math.Round(n * scale); }

        public MainWindow(Config c, Library l, Server s, EventWaitHandle show, bool hidden)
        {
            config = c; library = l; server = s; startHidden = hidden;
            using (var g = Graphics.FromHwnd(IntPtr.Zero)) scale = g.DpiX / 96f;
            Text = "Ellie for PC"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            AutoScaleMode = AutoScaleMode.None; Font = new Font("Segoe UI", 10f); BackColor = Color.White; ForeColor = Ink;
            FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(S(760), S(646));

            var head = new Panel { BackColor = Brand, Bounds = new Rectangle(0, 0, ClientSize.Width, S(96)) };
            head.Controls.Add(Lbl("Ellie for PC", 32, 16, 500, 34, 18f, FontStyle.Bold, Color.White));
            head.Controls.Add(Lbl("Keep this program open while you watch on the TV.", 33, 54, 660, 24, 10f, FontStyle.Regular, Color.White));
            Controls.Add(head);

            Controls.Add(Lbl("Shared folders", 32, 116, 300, 26, 12f, FontStyle.Bold, Ink));
            count = Lbl("", 330, 119, 398, 22, 10f, FontStyle.Regular, Muted); count.TextAlign = ContentAlignment.TopRight; Controls.Add(count);
            folders = List(32, 148, 526, 128); Controls.Add(folders);
            Controls.Add(Btn("Add folder…", 574, 148, true, AddFolder));
            removeFolder = Btn("Remove", 574, 192, false, RemoveFolder); Controls.Add(removeFolder);

            Controls.Add(Rule(296));
            Controls.Add(Lbl("Connect a TV", 32, 312, 300, 26, 12f, FontStyle.Bold, Ink));
            Controls.Add(Lbl("On the TV, open Ellie Pro Player, choose My PC and select this computer. Then enter this code:", 32, 340, 400, 48, 10f, FontStyle.Regular, Muted));
            address = Lbl("", 32, 396, 400, 24, 10f, FontStyle.Regular, Muted); Controls.Add(address);
            code = Lbl("", 440, 324, 292, 80, 34f, FontStyle.Bold, Brand); code.TextAlign = ContentAlignment.MiddleRight; Controls.Add(code);

            Controls.Add(Rule(438));
            Controls.Add(Lbl("Connected TVs", 32, 454, 300, 26, 12f, FontStyle.Bold, Ink));
            tvs = List(32, 486, 526, 84); Controls.Add(tvs);
            noTv = Lbl("No TV connected yet.", 44, 496, 400, 24, 10f, FontStyle.Regular, Muted); Controls.Add(noTv); noTv.BringToFront();
            removeTv = Btn("Disconnect", 574, 486, false, RemoveTv); Controls.Add(removeTv);

            var auto = new CheckBox { Text = "Start with Windows", Checked = AutoStart, AutoSize = true, Location = new Point(S(32), S(596)) };
            auto.CheckedChanged += (o, e) => AutoStart = auto.Checked;
            Controls.Add(auto);

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Ellie for PC", null, (o, e) => Reveal());
            menu.Items.Add("Exit", null, (o, e) => { quitting = true; Close(); });
            tray = new NotifyIcon { Icon = Icon, Text = "Ellie for PC", Visible = true, ContextMenuStrip = menu };
            tray.DoubleClick += (o, e) => Reveal();
            tray.BalloonTipClicked += (o, e) => Reveal();

            folders.SelectedIndexChanged += (o, e) => removeFolder.Enabled = folders.SelectedIndex >= 0;
            tvs.SelectedIndexChanged += (o, e) => removeTv.Enabled = tvs.SelectedIndex >= 0;
            CreateHandle();
            library.Changed += () => OnUi(RefreshCount);
            server.Changed += () => OnUi(RefreshTv);
            new Thread(() => { while (true) { show.WaitOne(); OnUi(Reveal); } }) { IsBackground = true }.Start();
            var timer = new System.Windows.Forms.Timer { Interval = 15000, Enabled = true };   // the address changes when the PC joins another network
            timer.Tick += (o, e) => RefreshAddress();
            RefreshFolders(); RefreshCount(); RefreshTv(); RefreshAddress();
        }

        void OnUi(Action a) { try { BeginInvoke(a); } catch (InvalidOperationException) { } }
        protected override void SetVisibleCore(bool v) { if (startHidden) { startHidden = false; v = false; } base.SetVisibleCore(v); }
        void Reveal() { Show(); WindowState = FormWindowState.Normal; Activate(); }

        Label Lbl(string t, int x, int y, int w, int h, float size, FontStyle style, Color color)
        {
            return new Label { Text = t, Bounds = new Rectangle(S(x), S(y), S(w), S(h)), Font = new Font("Segoe UI", size, style), ForeColor = color, BackColor = Color.Transparent };
        }
        ListBox List(int x, int y, int w, int h)
        {
            return new ListBox { Bounds = new Rectangle(S(x), S(y), S(w), S(h)), BorderStyle = BorderStyle.FixedSingle, IntegralHeight = false, HorizontalScrollbar = true };
        }
        Button Btn(string t, int x, int y, bool main, Action click)
        {
            var b = new Button { Text = t, Bounds = new Rectangle(S(x), S(y), S(154), S(36)), FlatStyle = FlatStyle.Flat, BackColor = main ? Brand : Color.White, ForeColor = main ? Color.White : Ink, UseVisualStyleBackColor = false };
            b.FlatAppearance.BorderColor = main ? Brand : Line;
            b.Click += (o, e) => click();
            return b;
        }
        Panel Rule(int y) { return new Panel { BackColor = Line, Bounds = new Rectangle(S(32), S(y), S(696), 1) }; }

        void AddFolder()
        {
            using (var d = new FolderBrowserDialog { Description = "Choose a folder with videos. Its subfolders are included.", ShowNewFolderButton = false })
            {
                if (d.ShowDialog(this) != DialogResult.OK) return;
                lock (config) if (!config.folders.Contains(d.SelectedPath, StringComparer.OrdinalIgnoreCase)) config.folders.Add(d.SelectedPath);
                config.Save(); RefreshFolders(); library.Rescan(); RefreshCount();
            }
        }
        void RemoveFolder()
        {
            if (folders.SelectedItem == null) return;
            lock (config) config.folders.Remove((string)folders.SelectedItem);     // only stops sharing; no file is touched
            config.Save(); RefreshFolders(); library.Rescan();
        }
        void RemoveTv() { if (tvs.SelectedIndex >= 0) { server.RemoveTv(config.tvs[tvs.SelectedIndex]); RefreshTv(); } }

        void RefreshFolders() { folders.Items.Clear(); foreach (string f in config.folders) folders.Items.Add(f); removeFolder.Enabled = false; }
        void RefreshCount()
        {
            int n = library.Videos.Count;
            count.Text = config.folders.Count == 0 ? "Add a folder to start" : library.Scanning ? "Looking for videos…" : n == 0 ? "No videos found" : n == 1 ? "1 video" : n + " videos";
        }
        void RefreshTv()
        {
            code.Text = server.Code.Substring(0, 3) + " " + server.Code.Substring(3);
            tvs.Items.Clear();
            foreach (var t in config.tvs) tvs.Items.Add(t.name + "   (since " + t.added + ")");
            removeTv.Enabled = false; noTv.Visible = config.tvs.Count == 0;
        }
        void RefreshAddress()
        {
            string ip = Util.LanAddresses().FirstOrDefault();
            address.Text = ip == null ? "This computer is not connected to a network." : Environment.MachineName + "   " + ip + (server.Port == Server.FirstPort ? "" : ":" + server.Port);
        }

        static bool AutoStart
        {
            get { using (var k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("EllieForPC") != null; }
            set
            {
                using (var k = Registry.CurrentUser.CreateSubKey(RunKey))
                    if (value) k.SetValue("EllieForPC", "\"" + Application.ExecutablePath + "\" --tray"); else k.DeleteValue("EllieForPC", false);
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!quitting && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true; Hide();
                if (!config.trayHintShown)
                {
                    config.trayHintShown = true; config.Save();
                    tray.ShowBalloonTip(6000, "Ellie for PC is still running", "Your TV can keep playing. To close it, right-click this icon and choose Exit.", ToolTipIcon.Info);
                }
                return;
            }
            tray.Visible = false;
            base.OnFormClosing(e);
        }
    }
}
