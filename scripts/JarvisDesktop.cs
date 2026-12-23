using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;

class JarvisDesktop : ApplicationContext {
    NotifyIcon tray;
    string root = AppDomain.CurrentDomain.BaseDirectory;
    string node;
    Process backend;
    static Mutex singleton;
    static readonly object logLock = new object();

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        bool first;
        singleton = new Mutex(true, "Local\\JarvisDesktopWindow", out first);
        try {
            var app = new JarvisDesktop(first);
            if (first) Application.Run(app);
        } catch (Exception e) {
            MessageBox.Show(e.Message, "JARVIS startup error", MessageBoxButtons.OK, MessageBoxIcon.Error);
        } finally { if (first) singleton.ReleaseMutex(); singleton.Dispose(); }
    }
    JarvisDesktop(bool first) {
        node = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
        if (!File.Exists(node)) throw new Exception("Node.js was not found. Install Node.js before opening JARVIS.");
        if (!File.Exists(Path.Combine(root, "scripts", "desktop.mjs")))
            throw new Exception("Keep JARVIS.exe in its project folder, beside the scripts folder.");
        Directory.CreateDirectory(Path.Combine(root, "workspace"));
        if (!first) { var opener = Launch("", false); opener.WaitForExit(5000); return; }
        var menu = new ContextMenuStrip();
        menu.Items.Add("Open JARVIS", null, (s,e) => Launch("", false));
        menu.Items.Add("Open logs", null, (s,e) => Process.Start("explorer.exe", Path.Combine(root, "workspace")));
        menu.Items.Add("AI and PC access settings", null, (s,e) => Process.Start(Path.Combine(root,"Groq-Setup.exe")));
        menu.Items.Add("Gemini backup settings", null, (s,e) => Process.Start(Path.Combine(root,"Gemini-Setup.exe")));
        menu.Items.Add("Local AI setup", null, (s,e) => Process.Start(Path.Combine(root,"Local-AI-Setup.exe")));
        menu.Items.Add("Health check / local speed test", null, (s,e) => Process.Start(Path.Combine(root,"JARVIS-Doctor.exe")));
        menu.Items.Add("Open project files", null, (s,e) => {string path=Path.Combine(root,"workspace","projects");Directory.CreateDirectory(path);Process.Start("explorer.exe",path);});
        menu.Items.Add("Open recovery guide", null, (s,e) => Process.Start(Path.Combine(root,"START_HERE.txt")));
        menu.Items.Add("Restart JARVIS", null, (s,e) => {try{var stop=Launch("--stop",false);stop.WaitForExit(5000);if(backend!=null)backend.WaitForExit(5000);backend=Launch("",true);}catch(Exception error){MessageBox.Show(error.Message,"JARVIS");}});
        menu.Items.Add("Connect Android phone", null, (s,e) => Process.Start(Path.Combine(root,"Phone-Setup.exe")));
        menu.Items.Add("Stop JARVIS and exit", null, (s,e) => Stop());
        tray = new NotifyIcon { Icon = SystemIcons.Application, Text = "JARVIS starting", ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (s,e) => Launch("", false);
        backend = Launch("", true);
    }
    Process Launch(string args, bool primary) {
        var start = new ProcessStartInfo {
            FileName = node, Arguments = "\"" + Path.Combine(root, "scripts", "desktop.mjs") + "\" " + args,
            WorkingDirectory = root, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        start.EnvironmentVariables["JARVIS_DESKTOP_HOST"] = "native";
        var p = new Process { StartInfo = start, EnableRaisingEvents = true };
        p.OutputDataReceived += (s,e) => {
            Log(e.Data);
            if (e.Data != null && e.Data.Contains("JARVIS_READY") && tray != null) {
                tray.Text = "JARVIS running";
                tray.ShowBalloonTip(3000, "JARVIS", "Ready. Close its window to keep phone access running; use the tray menu to stop.", ToolTipIcon.Info);
            }
        };
        p.ErrorDataReceived += (s,e) => {
            Log(e.Data);
            if (e.Data != null && e.Data.StartsWith("JARVIS_ERROR:"))
                MessageBox.Show(e.Data.Substring(13), "JARVIS", MessageBoxButtons.OK, MessageBoxIcon.Error);
        };
        p.Exited += (s,e) => {
            if (primary && p.ExitCode != 0 && tray != null) {
                tray.Text = "JARVIS stopped";
                tray.ShowBalloonTip(6000, "JARVIS could not start", "Open logs from this tray menu for details.", ToolTipIcon.Error);
            }
        };
        p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); return p;
    }
    void Log(string line) {
        if (line == null) return;
        lock(logLock) File.AppendAllText(Path.Combine(root,"workspace","launcher.log"), DateTime.Now.ToString("s")+" "+line+Environment.NewLine);
    }
    void Stop() {
        try { var stop = Launch("--stop", false); stop.WaitForExit(5000); }
        finally { tray.Visible = false; tray.Dispose(); ExitThread(); }
    }
}

