using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;

class Installer : Form {
    Label label;
    Button button;
    bool completed=false, failed=false;
    string target = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads", "JARVIS_Gemini_Edition", "JARVIS-Gemini");
    string node = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
    [STAThread] static void Main() { Application.EnableVisualStyles(); Application.Run(new Installer()); }
    Installer() {
        Text = "JARVIS Update"; Width = 620; Height = 260; StartPosition = FormStartPosition.CenterScreen;
        label = new Label { Left=22, Top=20, Width=560, Height=130, Text="Update the existing JARVIS installation:\n\n"+target+"\n\nClose old JARVIS/CMD windows first. Existing dependencies and private settings are preserved." };
        button = new Button { Left=22, Top=158, Width=220, Height=36, Text="Install / update JARVIS" };
        button.Click += (s,e) => { if(completed) { Process.Start(new ProcessStartInfo { FileName=Path.Combine(target,"JARVIS.exe"),WorkingDirectory=target,UseShellExecute=true }); Close(); return; } if(failed) { Close(); return; } button.Enabled=false; new Thread(Install) { IsBackground=true }.Start(); };
        Controls.Add(label); Controls.Add(button);
    }
    void Status(string text) { BeginInvoke((Action)(()=>label.Text=text)); }
    void StopInstalledTray() {
        string executable=Path.GetFullPath(Path.Combine(target,"JARVIS.exe"));
        foreach(var process in Process.GetProcessesByName("JARVIS")) {
            using(process) {
                string runningPath;
                try { if(process.HasExited)continue;runningPath=Path.GetFullPath(process.MainModule.FileName); }
                catch { continue; } // Never stop a process whose exact path cannot be verified.
                if(!runningPath.Equals(executable,StringComparison.OrdinalIgnoreCase))continue;
                process.CloseMainWindow();
                if(!process.WaitForExit(1200)) { process.Kill(); if(!process.WaitForExit(5000))throw new Exception("Exit JARVIS from its tray menu, then run this update again."); }
            }
        }
        if(!File.Exists(executable))return;
        // Windows may need a moment to release an executable image after exit.
        for(int attempt=0;attempt<30;attempt++) {
            try { using(File.Open(executable,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){} return; }
            catch(IOException) { Thread.Sleep(100); }
        }
        throw new Exception("JARVIS.exe is still in use. Right-click its tray icon and choose Stop JARVIS and exit, or end that exact JARVIS process in Task Manager, then run the update again.");
    }
    void RunNode(string script, string args) {
        string logs=Path.Combine(target,"workspace"); Directory.CreateDirectory(logs);
        var p = new Process { StartInfo = new ProcessStartInfo {
            FileName=node, Arguments="\""+script+"\" "+args, WorkingDirectory=target,
            UseShellExecute=false, CreateNoWindow=true, RedirectStandardOutput=true, RedirectStandardError=true
        }};
        p.StartInfo.EnvironmentVariables["JARVIS_DESKTOP_HOST"]="native";
        object gate = new object();
        using(var log=new StreamWriter(Path.Combine(logs,"install.log"),true)) {
            DataReceivedEventHandler capture=(s,e)=>{ if(e.Data!=null) lock(gate) { log.WriteLine(e.Data); log.Flush(); } };
            p.OutputDataReceived+=capture; p.ErrorDataReceived+=capture;
            p.Start(); p.BeginOutputReadLine(); p.BeginErrorReadLine(); p.WaitForExit();
            if(p.ExitCode!=0) throw new Exception("Build/install failed. Details: "+Path.Combine(logs,"install.log"));
        }
    }
    void Install() {
        try {
            if(!File.Exists(node)) throw new Exception("Install Node.js first. Expected: "+node);
            Directory.CreateDirectory(target);
            Status("Stopping the existing background server...");
            string oldDesktop=Path.Combine(target,"scripts","desktop.mjs");
            if(File.Exists(oldDesktop) && File.Exists(Path.Combine(target,"workspace","desktop-control.json"))) RunNode(oldDesktop,"--stop");
            Status("Closing the installed JARVIS tray application...");
            StopInstalledTray();
            string settings=Path.Combine(target,"workspace");
            string snapshot=Path.Combine(settings,"backups","settings-"+DateTime.Now.ToString("yyyyMMdd-HHmmss"));
            foreach(string name in new[]{"memory.json","groq.json","groq-key.dat","gemini.json","gemini-key.dat","local.json"}) {
                string existing=Path.Combine(settings,name);
                if(File.Exists(existing)){Directory.CreateDirectory(snapshot);File.Copy(existing,Path.Combine(snapshot,name),true);}
            }
            Status("Copying the latest application files...");
            using(var resource=Assembly.GetExecutingAssembly().GetManifestResourceStream("JarvisPayload.zip"))
            using(var zip=new ZipArchive(resource,ZipArchiveMode.Read)) {
                foreach(var entry in zip.Entries) {
                    const string prefix="JARVIS-Gemini/";
                    if(!entry.FullName.StartsWith(prefix,StringComparison.Ordinal)) continue;
                    string relative=entry.FullName.Substring(prefix.Length);
                    if(relative.Length==0 || entry.FullName.EndsWith("/")) continue;
                    if(relative.Equals(".env.local",StringComparison.OrdinalIgnoreCase) || relative.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase)) continue;
                    string path=Path.GetFullPath(Path.Combine(target,relative.Replace('/',Path.DirectorySeparatorChar)));
                    if(!path.StartsWith(Path.GetFullPath(target)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)) throw new Exception("Unsafe archive entry refused.");
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    // Refuse directory junctions that could redirect a write outside this installation.
                    string parent=Path.GetDirectoryName(path);
                    while(parent!=null && parent.StartsWith(target,StringComparison.OrdinalIgnoreCase)) {
                        if((File.GetAttributes(parent)&FileAttributes.ReparsePoint)!=0) throw new Exception("Directory link refused: "+parent);
                        if(parent.Equals(target,StringComparison.OrdinalIgnoreCase)) break;
                        parent=Path.GetDirectoryName(parent);
                    }
                    if(File.Exists(path) && (File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0) throw new Exception("File link refused: "+path);
                    using(var input=entry.Open())
                    using(var memory=new MemoryStream()) {
                        input.CopyTo(memory); byte[] bytes=memory.ToArray();
                        if(File.Exists(path)) {
                            using(var sha=System.Security.Cryptography.SHA256.Create()) {
                                string oldHash=Convert.ToBase64String(sha.ComputeHash(File.ReadAllBytes(path)));
                                string newHash=Convert.ToBase64String(sha.ComputeHash(bytes));
                                if(oldHash==newHash) continue;
                            }
                        }
                        File.WriteAllBytes(path,bytes);
                    }
                }
            }
            if(!File.Exists(Path.Combine(target,"node_modules","vite","bin","vite.js"))) {
                Status("Installing dependencies. Internet access is required for this step...");
                string npm=Path.Combine(Path.GetDirectoryName(node),"node_modules","npm","bin","npm-cli.js");
                if(!File.Exists(npm)) throw new Exception("npm is missing. Repair the Node.js installation.");
                RunNode(npm,"install --no-audit --no-fund");
            }
            string portable=Path.GetFullPath(Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location),"..","local-ai"));
            string localReady=Path.Combine(portable,"ready.json");
            if(File.Exists(localReady)) {
                string exact=Path.GetFullPath(Path.Combine(portable,"ollama.exe"));
                foreach(var process in Process.GetProcessesByName("ollama")) {
                    using(process) {
                        try {
                            if(!process.HasExited && Path.GetFullPath(process.MainModule.FileName).Equals(exact,StringComparison.OrdinalIgnoreCase)) {
                                process.Kill();process.WaitForExit(5000);
                            }
                        } catch { } // Do not touch unverified or unrelated runtimes.
                    }
                }
                Directory.CreateDirectory(Path.Combine(target,"workspace"));
                string runtime=Path.Combine(portable,"ollama.exe").Replace("\\","\\\\");
                File.WriteAllText(Path.Combine(target,"workspace","local.json"),"{\"enabled\":true,\"model\":\"qwen3:1.7b\",\"runtimePath\":\""+runtime+"\"}");
            }
            Status("Building JARVIS. Please wait...");
            RunNode(Path.Combine(target,"node_modules","typescript","bin","tsc"),"-b");
            RunNode(Path.Combine(target,"node_modules","vite","bin","vite.js"),"build");
            BeginInvoke((Action)(()=>{
                label.Text="Update completed.\n\nFor fast Groq voice, run Groq-Setup.exe in:\n"+target+"\n\nEnter your key there, then open JARVIS.";
                completed=true; button.Text="Open JARVIS"; button.Enabled=true;

            }));
        } catch(Exception error) {
            BeginInvoke((Action)(()=>{ label.Text="Update did not complete:\n\n"+error.Message; failed=true; button.Text="Close"; button.Enabled=true; }));
        }
    }
}

