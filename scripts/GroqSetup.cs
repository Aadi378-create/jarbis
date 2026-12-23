using System;
using System.IO;
using System.Text;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Diagnostics;
class GroqSetup : Form {
    TextBox key = new TextBox();
    CheckBox access = new CheckBox();
    public GroqSetup() {
        Text="JARVIS - Groq setup"; Width=560; Height=290;
        StartPosition=FormStartPosition.CenterScreen; FormBorderStyle=FormBorderStyle.FixedDialog; MaximizeBox=false;
        var label=new Label { Left=20,Top=15,Width=510,Height=42,Text="Paste your Groq API key here. It is encrypted for your Windows account. Conversations and tool results are sent to Groq." }; Controls.Add(label);
        key.Left=20;key.Top=65;key.Width=500;key.UseSystemPasswordChar=true;Controls.Add(key);
        var link=new LinkLabel {Left=20,Top=98,Width=500,Text="Get a key at console.groq.com/keys (stay on the Free plan)"};
        link.Click+=(s,e)=>Process.Start("https://console.groq.com/keys");Controls.Add(link);
        access.Left=20;access.Top=130;access.Width=510;access.Height=40;access.Checked=true;
        access.Text="Run PC commands and file actions without approval prompts\r\n(commands have your Windows account's access)";Controls.Add(access);
        var save=new Button {Left=20,Top=190,Width=230,Height=32,Text="Save and use Groq"};Controls.Add(save);
        save.Click+=(s,e)=>{
            try {
                string value=key.Text.Trim();
                if(!value.StartsWith("gsk_") || value.Length<20) throw new Exception("Enter a valid Groq API key.");
                string data=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"workspace");Directory.CreateDirectory(data);
                File.WriteAllBytes(Path.Combine(data,"groq-key.dat"),ProtectedData.Protect(Encoding.UTF8.GetBytes(value),null,DataProtectionScope.CurrentUser));
                File.WriteAllText(Path.Combine(data,"groq.json"),"{\"enabled\":true,\"model\":\"openai/gpt-oss-20b\",\"fullAccess\":"+(access.Checked?"true":"false")+"}");
                key.Clear();MessageBox.Show("Saved. Exit JARVIS from the tray, then reopen it to use Groq.","JARVIS");Close();
            } catch(Exception err) {MessageBox.Show(err.Message,"JARVIS setup");}
        };
    }
    [STAThread] static void Main(){Application.EnableVisualStyles();Application.Run(new GroqSetup());}
}
