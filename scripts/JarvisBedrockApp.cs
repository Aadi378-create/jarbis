using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Windows.Forms;
static class JarvisBedrockApp {
 [STAThread] static void Main(string[] args) {
  Application.EnableVisualStyles();
  string root=AppDomain.CurrentDomain.BaseDirectory;
  try {
   bool pair=Array.IndexOf(args,"--pair")>=0;
   bool live=false;
   try {var request=WebRequest.CreateHttp("http://127.0.0.1:5173/bridge/health"); request.Timeout=900; using(var response=(HttpWebResponse)request.GetResponse())using(var reader=new StreamReader(response.GetResponseStream()))live=reader.ReadToEnd().Contains("\"ok\":true");}catch(WebException){}
   if(live && pair){MessageBox.Show("Jarvis is already running. Stop the active session first, then open Jarvis Paired Devices again. This keeps your existing session intact.","Jarvis",MessageBoxButtons.OK,MessageBoxIcon.Information);return;}
   if(live){OpenWindow();return;}
   var ps=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),@"System32\WindowsPowerShell\v1.0\powershell.exe");
   var script=Path.Combine(root,"Start-Jarvis-Bedrock.ps1");
   if(!File.Exists(script))throw new IOException("Keep JarvisBedrock.exe next to the Jarvis project.");
   var start=new ProcessStartInfo(ps,"-NoProfile -ExecutionPolicy RemoteSigned -File \""+script+"\" -AppWindow"+(pair?" -PairPhone":""));
   start.WorkingDirectory=root;start.UseShellExecute=false;start.CreateNoWindow=true;
   Process.Start(start);
  }catch(Exception e){MessageBox.Show(e.Message,"Jarvis couldn't open",MessageBoxButtons.OK,MessageBoxIcon.Error);}
 }
 static void OpenWindow(){
  string[] candidates={Path.Combine(Environment.GetEnvironmentVariable("ProgramFiles(x86)")??"C:\\Program Files (x86)",@"Microsoft\Edge\Application\msedge.exe"),Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),@"Microsoft\Edge\Application\msedge.exe")};
  foreach(var edge in candidates) if(File.Exists(edge)){Process.Start(edge,"--app=http://127.0.0.1:5173/ --new-window");return;}
  throw new IOException("Microsoft Edge is required to open the Jarvis app window.");
 }
}
