using System;
using System.IO;
using System.Text;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Diagnostics;
class GeminiSetup : Form {
    TextBox key=new TextBox(); TextBox model=new TextBox(); CheckBox free=new CheckBox();
    GeminiSetup() {
        Text="JARVIS - Gemini backup";Width=600;Height=340;StartPosition=FormStartPosition.CenterScreen;
        Controls.Add(new Label{Left=20,Top=15,Width=540,Height=48,Text="Optional Gemini API backup. Conversations and tool results go to Google when Groq is unavailable. Your Gemini app subscription is separate from API access."});
        key.SetBounds(20,70,540,24);key.UseSystemPasswordChar=true;Controls.Add(key);
        var link=new LinkLabel{Left=20,Top=102,Width=540,Text="Get your API key privately at Google AI Studio"};link.Click+=(s,e)=>Process.Start("https://aistudio.google.com/apikey");Controls.Add(link);
        Controls.Add(new Label{Left=20,Top=135,Width=100,Text="Model"});model.SetBounds(125,132,435,24);model.Text="gemini-2.5-flash-lite";Controls.Add(model);
        free.SetBounds(20,170,540,45);free.Text="My API project is on the Free tier with billing disabled.\r\nJARVIS cannot verify or enforce Google's billing settings.";Controls.Add(free);
        var save=new Button{Left=20,Top=230,Width=230,Height=35,Text="Save Gemini backup"};Controls.Add(save);
        save.Click+=(s,e)=>{try{
            if(!free.Checked)throw new Exception("Check your project is on the Free tier before enabling this backup.");
            string value=key.Text.Trim(),name=model.Text.Trim();if(value.Length<20)throw new Exception("Enter your Gemini API key.");
            if(!System.Text.RegularExpressions.Regex.IsMatch(name,@"^gemini-[a-zA-Z0-9.\-]+$"))throw new Exception("Enter a Gemini model ID.");
            string data=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"workspace");Directory.CreateDirectory(data);
            File.WriteAllBytes(Path.Combine(data,"gemini-key.dat"),ProtectedData.Protect(Encoding.UTF8.GetBytes(value),null,DataProtectionScope.CurrentUser));
            File.WriteAllText(Path.Combine(data,"gemini.json"),"{\"enabled\":true,\"model\":\""+name+"\",\"freeTierConfirmed\":true}");
            key.Clear();MessageBox.Show("Saved and encrypted for your Windows account. Restart JARVIS to load the backup.","JARVIS");Close();
        }catch(Exception error){MessageBox.Show(error.Message,"JARVIS");}};
    }
    [STAThread] static void Main(){Application.EnableVisualStyles();Application.Run(new GeminiSetup());}
}
