using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
class LocalSetup : Form {
    TextBox log=new TextBox();Button start=new Button();Process worker;
    LocalSetup(){
        Text="JARVIS - Local AI setup";Width=650;Height=420;StartPosition=FormStartPosition.CenterScreen;
        Controls.Add(new Label{Left=18,Top=15,Width=595,Height=45,Text="Local chat for a 16 GB laptop: Qwen3 1.7B (~1.4 GB download). CPU inference, thinking off. This first local version supports chat, without PC actions."});
        var link=new LinkLabel{Left=18,Top=67,Width=595,Text="Install Ollama first if needed: ollama.com/download/windows"};link.Click+=(s,e)=>Process.Start("https://ollama.com/download/windows");Controls.Add(link);
        log.SetBounds(18,100,595,205);log.Multiline=true;log.ReadOnly=true;log.ScrollBars=ScrollBars.Vertical;Controls.Add(log);
        start.SetBounds(18,320,260,35);start.Text="Download / resume local model";Controls.Add(start);
        start.Click+=(s,e)=>{
            try {
                start.Enabled=false;
                string root=AppDomain.CurrentDomain.BaseDirectory,node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
                worker=new Process{StartInfo=new ProcessStartInfo{FileName=node,Arguments="\""+Path.Combine(root,"scripts","local-ai.mjs")+"\"",WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true},EnableRaisingEvents=true};
                DataReceivedEventHandler output=(sender,args)=>{if(args.Data!=null&&!IsDisposed)BeginInvoke((Action)(()=>log.AppendText(args.Data+Environment.NewLine)));};worker.OutputDataReceived+=output;worker.ErrorDataReceived+=output;
                worker.Exited+=(sender,args)=>{if(!IsDisposed)BeginInvoke((Action)(()=>{start.Enabled=true;log.AppendText(worker.ExitCode==0?"Setup finished. Restart JARVIS and select Local / offline chat.\r\n":"Setup stopped. Resolve the message above, then resume.\r\n");}));};
                worker.Start();worker.BeginOutputReadLine();worker.BeginErrorReadLine();
            }catch(Exception error){start.Enabled=true;log.AppendText(error.Message+Environment.NewLine);}
        };
        FormClosed+=(s,e)=>{try{if(worker!=null&&!worker.HasExited)worker.Kill();}catch{}};
    }
    [STAThread] static void Main(){Application.EnableVisualStyles();Application.Run(new LocalSetup());}
}
