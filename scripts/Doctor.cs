using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
class Doctor : Form {
 TextBox log=new TextBox();Button check=new Button(),test=new Button();Process worker;
 Doctor(){Text="JARVIS Doctor";Width=760;Height=500;StartPosition=FormStartPosition.CenterScreen;
 log.SetBounds(16,60,710,370);log.Multiline=true;log.ReadOnly=true;log.TabStop=false;log.ScrollBars=ScrollBars.Both;log.WordWrap=true;Controls.Add(log);
 check.SetBounds(16,15,190,32);check.Text="Run health check";Controls.Add(check);check.Click+=(s,e)=>Run(false);
 test.SetBounds(220,15,220,32);test.Text="Test local reply and speed";Controls.Add(test);test.Click+=(s,e)=>Run(true);
 check.TabIndex=0;test.TabIndex=1;AcceptButton=check;
 FormClosed+=(s,e)=>{try{if(worker!=null&&!worker.HasExited)worker.Kill();}catch{}};
 }
 void Run(bool local){try{check.Enabled=test.Enabled=false;log.Clear();string root=AppDomain.CurrentDomain.BaseDirectory;
 worker=new Process{StartInfo=new ProcessStartInfo{FileName=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe"),Arguments="\""+Path.Combine(root,"scripts","doctor.mjs")+"\""+(local?" --local-test":""),WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true},EnableRaisingEvents=true};
 DataReceivedEventHandler output=(s,e)=>{if(e.Data!=null&&!IsDisposed)BeginInvoke((Action)(()=>log.AppendText(e.Data+Environment.NewLine)));};worker.OutputDataReceived+=output;worker.ErrorDataReceived+=output;
 worker.Exited+=(s,e)=>{if(!IsDisposed)BeginInvoke((Action)(()=>{check.Enabled=test.Enabled=true;}));};worker.Start();worker.BeginOutputReadLine();worker.BeginErrorReadLine();
 }catch(Exception error){check.Enabled=test.Enabled=true;log.AppendText(error.Message);}}
 [STAThread]static void Main(){Application.EnableVisualStyles();Application.Run(new Doctor());}
}
