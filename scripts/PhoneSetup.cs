using System;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using System.Collections.Generic;
class PhoneSetup : Form {
    TextBox output=new TextBox();Button connect=new Button();string url="";
    string root=AppDomain.CurrentDomain.BaseDirectory;
    public PhoneSetup(){
        Text="JARVIS - private phone connection";Width=640;Height=365;StartPosition=FormStartPosition.CenterScreen;
        var note=new Label {Left=18,Top=15,Width=580,Height=68,Text="Install Tailscale on this PC and your Android phone, then sign in to the same private network. This connects your phone to PC JARVIS and its PC tools. Your PC must stay on. It does not control Android apps or bypass the phone lock."};Controls.Add(note);
        var install=new LinkLabel {Left=18,Top=86,Width=580,Text="Install / sign in to Tailscale"};install.Click+=(s,e)=>Process.Start("https://tailscale.com/download");Controls.Add(install);
        connect.Left=18;connect.Top=118;connect.Width=250;connect.Height=32;connect.Text="Connect with private HTTPS";Controls.Add(connect);
        output.Left=18;output.Top=165;output.Width=585;output.Height=95;output.Multiline=true;output.ReadOnly=true;Controls.Add(output);
        var copy=new Button {Left=18,Top=275,Width=160,Text="Copy phone URL"};copy.Click+=(s,e)=>{if(url!="")Clipboard.SetText(url);};Controls.Add(copy);
        var disable=new Button {Left=200,Top=275,Width=180,Text="Disable phone access"};Controls.Add(disable);
        connect.Click+=async(s,e)=>await Configure(false);
        disable.Click+=async(s,e)=>await Configure(true);
    }
    string Run(string args){
        string exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Tailscale","tailscale.exe");
        if(!File.Exists(exe))throw new Exception("Install Tailscale on this PC first and sign in.");
        var p=new Process {StartInfo=new ProcessStartInfo {FileName=exe,Arguments=args,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true}};
        p.Start();var errorTask=p.StandardError.ReadToEndAsync();var textTask=p.StandardOutput.ReadToEndAsync();
        if(!p.WaitForExit(20000)){p.Kill();throw new Exception("Tailscale timed out. Complete sign-in or enable HTTPS in the Tailscale app, then retry.");}
        if(p.ExitCode!=0)throw new Exception(errorTask.Result+textTask.Result);
        return textTask.Result;
    }
    async Task Configure(bool disable){
        connect.Enabled=false;output.Text="Checking private connection...";
        try{
            string result=await Task.Run(()=>{
                string config=Path.Combine(root,"phone-origin.txt");
                if(disable){if(!File.Exists(config))return "No JARVIS phone route has been configured.";Run("serve --https=443 off");File.Delete(config);return "Phone route disabled. Restart JARVIS.";}
                var status=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(Run("status --json"));
                if(!status.ContainsKey("BackendState")||Convert.ToString(status["BackendState"])!="Running")throw new Exception("Sign in to Tailscale on this PC first.");
                var self=(Dictionary<string,object>)status["Self"];
                string origin="https://"+Convert.ToString(self["DNSName"]).TrimEnd('.');
                Uri parsed;if(!Uri.TryCreate(origin,UriKind.Absolute,out parsed)||!parsed.Host.EndsWith(".ts.net"))throw new Exception("Enable MagicDNS and HTTPS in your Tailscale network first.");
                string existingText=Run("serve status --json");
                var existing=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(existingText);
                if(existing!=null && existing.ContainsKey("AllowFunnel") && existingText.Contains("true"))throw new Exception("Disable existing public Tailscale Funnel routes before connecting JARVIS privately.");
                if(existing!=null && existing.ContainsKey("TCP") && existing["TCP"] is Dictionary<string,object> && ((Dictionary<string,object>)existing["TCP"]).ContainsKey("443") && !existingText.Contains("http://127.0.0.1:5173"))throw new Exception("Tailscale HTTPS port 443 already serves another application. Keep that route and configure JARVIS separately.");
                Run("serve --bg --https=443 http://127.0.0.1:5173");
                File.WriteAllText(config,origin);url=origin;
                return origin+"\r\nRestart JARVIS, then open this address in Android Chrome with Tailscale connected. Allow microphone/camera and add it to your home screen.";
            });
            output.Text=result;
        }catch(Exception error){output.Text=error.Message;}
        finally{connect.Enabled=true;}
    }
    [STAThread]static void Main(){Application.EnableVisualStyles();Application.Run(new PhoneSetup());}
}
