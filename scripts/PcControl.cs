using System;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;
class PcControl {
    static JavaScriptSerializer json=new JavaScriptSerializer();
    [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int n);
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")]static extern bool PostMessage(IntPtr h,uint message,IntPtr wParam,IntPtr lParam);
    [DllImport("user32.dll")]static extern bool IsWindow(IntPtr h);
    static string S(Dictionary<string,object> d,string key){return d.ContainsKey(key)?Convert.ToString(d[key]):"";}
    static List<string> Apps(){
        var files=new List<string>();
        foreach(var root in new[]{Environment.GetFolderPath(Environment.SpecialFolder.StartMenu),Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu)})
          if(Directory.Exists(root))files.AddRange(Directory.GetFiles(root,"*.lnk",SearchOption.AllDirectories));
        return files;
    }
    static AutomationElement Window(string handle){return AutomationElement.FromHandle(new IntPtr(long.Parse(handle)));}
    static string Id(AutomationElement element){return string.Join(".",element.GetRuntimeId().Select(x=>x.ToString()).ToArray());}
    static AutomationElement Element(AutomationElement window,string id){
        var all=window.FindAll(TreeScope.Descendants,Condition.TrueCondition);
        for(int i=0;i<Math.Min(all.Count,1200);i++)if(Id(all[i])==id)return all[i];
        throw new Exception("The control is no longer present. Inspect the window again.");
    }
    static object Run(Dictionary<string,object> data){
        string action=S(data,"action");
        if(action=="apps")return Apps().Select(p=>new {name=Path.GetFileNameWithoutExtension(p),path=p}).Take(400).ToArray();
        if(action=="open"){
            string name=S(data,"name");
            var known=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase){{"notepad","notepad.exe"},{"calculator","calc.exe"},{"file explorer","explorer.exe"},{"paint","mspaint.exe"}};
            string executable;
            if(!known.TryGetValue(name,out executable)){
                var matches=Apps().Where(p=>string.Equals(Path.GetFileNameWithoutExtension(p),name,StringComparison.OrdinalIgnoreCase)).ToArray();
                if(matches.Length!=1)throw new Exception("Find the exact application name with apps first.");
                executable=matches[0];
            }
            Process.Start(executable);return new {opened=name};
        }
        if(action=="windows"){
            var rows=new List<object>();
            var all=AutomationElement.RootElement.FindAll(TreeScope.Children,Condition.TrueCondition);
            for(int i=0;i<all.Count;i++){
                try {var e=all[i];if(!string.IsNullOrWhiteSpace(e.Current.Name))rows.Add(new {handle=e.Current.NativeWindowHandle.ToString(),title=e.Current.Name});}catch{}
            }
            return rows;
        }
        var win=Window(S(data,"handle"));
        if(action=="close"){
            IntPtr handle=new IntPtr(win.Current.NativeWindowHandle);
            if(!PostMessage(handle,0x0010,IntPtr.Zero,IntPtr.Zero))throw new Exception("Windows refused the close request.");
            System.Threading.Thread.Sleep(200);
            return new {closeRequested=true,windowStillOpen=IsWindow(handle),note="If still open, inspect for a save prompt. Never discard unsaved work without the user's explicit instruction."};
        }
        if(action=="focus"){IntPtr handle=new IntPtr(win.Current.NativeWindowHandle);ShowWindow(handle,9);if(!SetForegroundWindow(handle)&&GetForegroundWindow()!=handle)throw new Exception("Windows refused foreground focus.");return new {focused=true};}
        if(action=="inspect"){
            var rows=new List<object>();var all=win.FindAll(TreeScope.Descendants,Condition.TrueCondition);
            string query=S(data,"query").Trim(); bool filtered=query.Length>0; int limit=Math.Min(all.Count,filtered?2500:600);
            for(int i=0;i<limit;i++){
                try {var e=all[i];if(e.Current.IsOffscreen || e.Current.IsPassword)continue; string label=e.Current.Name??""; if(filtered && label.IndexOf(query,StringComparison.OrdinalIgnoreCase)<0)continue; rows.Add(new {id=Id(e),name=filtered && label.Length>180?label.Substring(0,180):label,type=e.Current.ControlType.ProgrammaticName,enabled=e.Current.IsEnabled}); if(filtered && rows.Count>=15)break;}catch{}
            }
            return rows;
        }
        if(action=="key"){
            if(GetForegroundWindow()!=new IntPtr(win.Current.NativeWindowHandle))throw new Exception("Focus the requested window first.");
            var keys=new Dictionary<string,string>{{"enter","{ENTER}"},{"tab","{TAB}"},{"escape","{ESC}"},{"ctrl+a","^a"},{"ctrl+c","^c"},{"ctrl+v","^v"},{"ctrl+s","^s"},{"ctrl+z","^z"},{"alt+f4","%{F4}"},{"down","{DOWN}"},{"up","{UP}"},{"space"," "}};
            string key;if(!keys.TryGetValue(S(data,"key"),out key))throw new Exception("Unsupported key.");
            SendKeys.SendWait(key);return new {sent=true};
        }
        var element=Element(win,S(data,"id"));
        if(element.Current.IsPassword)throw new Exception("Password controls are not available.");
        object pattern;
        if(action=="click"){
            if(element.TryGetCurrentPattern(InvokePattern.Pattern,out pattern))((InvokePattern)pattern).Invoke();
            else if(element.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern))((SelectionItemPattern)pattern).Select();
            else if(element.TryGetCurrentPattern(TogglePattern.Pattern,out pattern))((TogglePattern)pattern).Toggle();
            else throw new Exception("This control has no supported accessibility action.");
            return new {activated=true};
        }
        if(action=="type"){
            if(element.TryGetCurrentPattern(ValuePattern.Pattern,out pattern))((ValuePattern)pattern).SetValue(S(data,"text"));
            else {
                if(element.Current.ControlType!=ControlType.Edit && element.Current.ControlType!=ControlType.Document)throw new Exception("This control does not support text entry.");
                if(!SetForegroundWindow(new IntPtr(win.Current.NativeWindowHandle)) && GetForegroundWindow()!=new IntPtr(win.Current.NativeWindowHandle))throw new Exception("Focus the application before typing.");
                element.SetFocus();
                string escaped="";
                foreach(char c in S(data,"text")) {
                    if(c=='\r')continue;
                    if(c=='\n')escaped+="{ENTER}";
                    else if(c=='\t')escaped+="{TAB}";
                    else if("+^%~(){}[]".IndexOf(c)>=0)escaped+="{"+c+"}";
                    else escaped+=c;
                }
                SendKeys.SendWait(escaped);
            }
            return new {entered=true};
        }
        throw new Exception("Unknown action.");
    }
    [STAThread]static void Main(){
        try {var data=json.Deserialize<Dictionary<string,object>>(Console.In.ReadToEnd());Console.Write(json.Serialize(Run(data)));}
        catch(Exception error){Console.Write(json.Serialize(new {error=error.Message}));Environment.ExitCode=1;}
    }
}
