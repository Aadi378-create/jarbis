using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;

// Deliberately no arbitrary keystrokes, cookies, profiles, or credential access.
internal static class JarvisBrowser {
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd,int state);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll",SetLastError=true)] static extern IntPtr OpenInputDesktop(uint flags,bool inherit,uint access);
 [DllImport("user32.dll",SetLastError=true)] static extern bool CloseDesktop(IntPtr desktop);
 [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h,int index,StringBuilder value,int size,out int required);
 [DllImport("Wtsapi32.dll",SetLastError=true)] static extern bool WTSQuerySessionInformation(IntPtr server,uint id,int state,out IntPtr response,out int bytes);
 [DllImport("Wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr response);
 private static void RequireUnlocked(){
  uint session=(uint)Process.GetCurrentProcess().SessionId;
  IntPtr bytes;int count;
  bool active=false;
  if(session!=0 && WTSQuerySessionInformation(IntPtr.Zero,session,8,out bytes,out count)){
   try{active=count>=4 && Marshal.ReadInt32(bytes)==0;}finally{WTSFreeMemory(bytes);}
  }
  if(active){
   var desktop=OpenInputDesktop(0,false,1);
   if(desktop!=IntPtr.Zero){
    try{
     var name=new StringBuilder(128);int needed;
     if(GetUserObjectInformation(desktop,2,name,name.Capacity*2,out needed)&&name.ToString()=="Default")return;
    }finally{CloseDesktop(desktop);}
   }
  }
  throw new Exception("The Windows session is locked, disconnected, or cannot be verified. Unlock it before trying again.");
 }
 private static JavaScriptSerializer json = new JavaScriptSerializer();
 private static string Arg(Dictionary<string,object> data,string name) {
  object value;return data.TryGetValue(name,out value) ? Convert.ToString(value) : "";
 }
 private static bool YouTube(Uri uri) {
  return uri != null && uri.Scheme=="https" && uri.IsDefaultPort &&
    (uri.IdnHost=="youtube.com" || uri.IdnHost=="www.youtube.com" || uri.IdnHost=="m.youtube.com");
 }
 private static Uri Website(string value,bool implicitHttps=false) {
  Uri uri;
  if(implicitHttps && !value.Contains("://"))value="https://"+value;
  if(!Uri.TryCreate(value,UriKind.Absolute,out uri) || (uri.Scheme!="https" && uri.Scheme!="http") || uri.UserInfo.Length>0)
   return null;
  return uri;
 }
 private static bool ChromeWindow(AutomationElement win) {
  try{
   if(win.Current.ClassName!="Chrome_WidgetWin_1" || win.Current.NativeWindowHandle==0)return false;
   var name=Process.GetProcessById(win.Current.ProcessId).ProcessName;
   return name=="msedge" || name=="chrome";
  }catch{return false;}
 }
 private static AutomationElement Address(AutomationElement win) {
  var selection=win.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Edit));
  for(int i=0;i<selection.Count;i++){
   var e=selection[i];string name=e.Current.Name;
   if((String.Equals(name,"Address and search bar",StringComparison.OrdinalIgnoreCase) ||
       String.Equals(name,"Search or enter web address",StringComparison.OrdinalIgnoreCase) ||
       e.Current.AutomationId=="addressEditBox") && !IsPage(e,win))return e;
  }
  return null;
 }
 private static bool IsPage(AutomationElement e,AutomationElement win) {
  for(int i=0;i<20 && e!=null && !e.Equals(win);i++){
   if(e.Current.ControlType==ControlType.Document)return true;
   e=TreeWalker.ControlViewWalker.GetParent(e);
  }
  return false;
 }
 private static string AddressText(AutomationElement win) {
  object pattern;
  var edit=Address(win);
  return edit!=null && edit.TryGetCurrentPattern(ValuePattern.Pattern,out pattern) ? ((ValuePattern)pattern).Current.Value : "";
 }
 private static bool Foreground(AutomationElement win) {
  var hwnd=new IntPtr(win.Current.NativeWindowHandle);
  if(IsIconic(hwnd))ShowWindow(hwnd,9);
  if(GetForegroundWindow()!=hwnd)SetForegroundWindow(hwnd);
  return GetForegroundWindow()==hwnd;
 }
 private static bool SameSite(Uri a,Uri b) {
  if(a==null || b==null)return false;
  return (YouTube(a) && YouTube(b)) || (a.Scheme==b.Scheme && a.IdnHost==b.IdnHost && a.Port==b.Port);
 }
 private static IEnumerable<AutomationElement> BrowserTabs(AutomationElement win) {
  var nodes=win.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.TabItem));
  foreach(AutomationElement e in nodes)if(!IsPage(e,win))yield return e;
 }
 private static bool IsUnoccupied(string s) {
  return String.IsNullOrWhiteSpace(s) || s=="about:blank" || s=="edge://newtab/" || s=="chrome://newtab/";
 }
 private static bool TabTitleMayMatch(string title,Uri target) {
  if(YouTube(target))return title=="YouTube" || title.EndsWith(" - YouTube",StringComparison.OrdinalIgnoreCase);
  if(target.IdnHost=="instagram.com" || target.IdnHost=="www.instagram.com")
   return title.Equals("Instagram",StringComparison.OrdinalIgnoreCase) || title.EndsWith(" - Instagram",StringComparison.OrdinalIgnoreCase)
     || title.EndsWith(" on Instagram",StringComparison.OrdinalIgnoreCase) || title.EndsWith(") Instagram",StringComparison.OrdinalIgnoreCase);
  if(target.IdnHost=="google.com" || target.IdnHost=="www.google.com")
   return title.Equals("Google",StringComparison.OrdinalIgnoreCase) || title.EndsWith(" - Google Search",StringComparison.OrdinalIgnoreCase);
  // An arbitrary document title might also mention the hostname. Always verify actual URL before navigating.
  return title.IndexOf(target.IdnHost,StringComparison.OrdinalIgnoreCase)>=0;
 }
 private static bool SelectTab(AutomationElement tab) {
  object pattern;
  if(!tab.TryGetCurrentPattern(SelectionItemPattern.Pattern,out pattern))return false;
  ((SelectionItemPattern)pattern).Select();
  return true;
 }
 private static bool AwaitNavigation(AutomationElement win,Uri target) {
  for(int i=0;i<16;i++){
   Thread.Sleep(160);
   var observed=Website(AddressText(win),true);
   if(observed!=null && !Address(win).Current.HasKeyboardFocus &&
      (String.Equals(observed.AbsoluteUri,target.AbsoluteUri,StringComparison.Ordinal) ||
       (SameSite(observed,target) && observed.PathAndQuery==target.PathAndQuery)))return true;
  }
  return false;
 }
 private static object ShellOpen(Uri target,bool focusFailed){
  RequireUnlocked();
  try{Process.Start(new ProcessStartInfo(target.AbsoluteUri){UseShellExecute=true});}
  catch(Exception){throw new Exception("Windows could not open the default browser.");}
  return new {mode="default-browser",opened=true,verified=false,url=target.AbsoluteUri,
   reason=focusFailed?"regular-window-unfocused":"no-regular-window",
   note=focusFailed?"Windows could not focus the regular browsing window. The link was handed once to the Windows default browser; resulting tab not verified.":"Windows accepted the link in your default browser; resulting tab not verified."};
 }
 private static bool IsStillForeground(AutomationElement window){
  return GetForegroundWindow()==new IntPtr(window.Current.NativeWindowHandle);
 }
 private static bool AwaitBlankTab(AutomationElement window){
  for(int i=0;i<9;i++){
   Thread.Sleep(140);
   if(!IsStillForeground(window))return false;
   try{if(Address(window)!=null && IsUnoccupied(AddressText(window)))return true;}
   catch(ElementNotAvailableException){}
  }
  return false;
 }
 private static object Open(Uri target) {
  if(target==null)throw new Exception("Only an HTTP or HTTPS URL without credentials is supported.");
  RequireUnlocked();
  var roots=AutomationElement.RootElement.FindAll(TreeScope.Children,
    new PropertyCondition(AutomationElement.ClassNameProperty,"Chrome_WidgetWin_1"));
  var windows=new List<AutomationElement>();
  foreach(AutomationElement w in roots)if(ChromeWindow(w))try{if(Address(w)!=null)windows.Add(w);}catch{}
  windows=windows.OrderByDescending(w=>new IntPtr(w.Current.NativeWindowHandle)==GetForegroundWindow()).ToList();
  AutomationElement chosen=null;
  bool reuse=false;
  foreach(var w in windows){
   try{
    if(SameSite(Website(AddressText(w),true),target) && Foreground(w)){chosen=w;reuse=true;break;}
    if(!BrowserTabs(w).Any(t=>TabTitleMayMatch(t.Current.Name,target)))continue;
    if(!Foreground(w))continue;
    foreach(var tab in BrowserTabs(w)){
     if(!TabTitleMayMatch(tab.Current.Name,target) || !SelectTab(tab))continue;
     Thread.Sleep(140);
     if(SameSite(Website(AddressText(w),true),target) && Foreground(w)){chosen=w;reuse=true;break;}
    }
    if(chosen!=null)break;
   }catch(InvalidOperationException){}
    catch(ElementNotAvailableException){}
  }
  if(chosen==null)chosen=windows.FirstOrDefault(Foreground);
  // Only before any browser keys or URL submission. A shell handoff is not confirmed navigation.
  if(chosen==null || !IsStillForeground(chosen))return ShellOpen(target,windows.Count!=0);
  var last=AddressText(chosen);
  var before=Website(last,true);
  reuse=SameSite(before,target);
  var currentTab=chosen.Current.NativeWindowHandle.ToString();
  if(reuse && (target.PathAndQuery=="/" || before.AbsoluteUri==target.AbsoluteUri))
   return new {mode="regular-browser",tab=currentTab,opened=true,verified=true,reused=true,url=before.AbsoluteUri};
  if(!reuse && !IsUnoccupied(last)){
   RequireUnlocked();SendKeys.SendWait("^t");
   if(!AwaitBlankTab(chosen))throw new Exception("Could not verify a new blank tab; no URL was entered.");
  }
  var address=Address(chosen);
  object value;
  if(address==null || !address.TryGetCurrentPattern(ValuePattern.Pattern,out value))throw new Exception("Browser address bar unavailable.");
  RequireUnlocked();address.SetFocus();
  if(!IsStillForeground(chosen) || !address.Current.HasKeyboardFocus)throw new Exception("Could not focus the browser address bar.");
  ((ValuePattern)value).SetValue(target.AbsoluteUri);
  if(!IsStillForeground(chosen) || !address.Current.HasKeyboardFocus)throw new Exception("Browser focus changed; did not submit navigation.");
  RequireUnlocked();SendKeys.SendWait("{ENTER}");
  bool verified=AwaitNavigation(chosen,target);
  var final=Website(AddressText(chosen),true);
  bool loginWall=final!=null && (final.IdnHost=="instagram.com" || final.IdnHost=="www.instagram.com")
    && final.AbsolutePath.StartsWith("/accounts/login",StringComparison.OrdinalIgnoreCase);
  return new {mode="regular-browser",tab=currentTab,opened=true,verified=verified,reused=reuse,url=target.AbsoluteUri,loginWall=loginWall,
   note=verified?"Navigation verified in the browser.":"Navigation submitted; the final URL could not be verified."};
 }

 private static AutomationElement ByHandle(string text) {
  long handle;
  if(!long.TryParse(text,out handle) || handle<=0)throw new Exception("Use the window returned by Open.");
  var w=AutomationElement.FromHandle(new IntPtr(handle));
  if(!ChromeWindow(w))throw new Exception("The browser window is no longer available.");
  var url=Website(AddressText(w),true);
  if(!YouTube(url))throw new Exception("No active public YouTube page in that window.");
  return w;
 }
 private static List<AutomationElement> PageItems(AutomationElement win,ControlType type){
  var list=new List<AutomationElement>();
  var nodes=win.FindAll(TreeScope.Descendants,new PropertyCondition(AutomationElement.ControlTypeProperty,type));
  foreach(AutomationElement e in nodes){
   if(list.Count>=90)break;
   if(IsPage(e,win) && !e.Current.IsOffscreen && !String.IsNullOrWhiteSpace(e.Current.Name))list.Add(e);
  }
  return list;
 }
 private static string NormalizeTitle(string text){
  return (text??"").Trim().ToLowerInvariant();
 }
 private static object YoutubeAction(string action, string tab, string label){
  RequireUnlocked();var win=ByHandle(tab);
  var url=Website(AddressText(win),true);
  if(action=="read"){
   var links=PageItems(win,ControlType.Hyperlink).Select(e=>e.Current.Name).Where(s=>s.Length>=3 && s.Length<=250).Distinct().Take(60).ToArray();
   return new {title=win.Current.Name,url=url.AbsoluteUri,links=links,note="Names from the active YouTube page. Use open_video only with the exact displayed title when the user wants to open that result."};
  }
  if(!Foreground(win))throw new Exception("Windows could not focus the YouTube tab.");
  bool watch=url.AbsolutePath=="/watch";
  if(action=="play"){
   if(!watch)throw new Exception("Open a YouTube video first.");
   var buttons=PageItems(win,ControlType.Button);
   if(buttons.Any(e=>e.Current.Name=="Pause" || e.Current.Name=="Pause (k)"))
    return new {playing=true,url=url.AbsoluteUri};
   var play=buttons.FirstOrDefault(e=>e.Current.Name=="Play" || e.Current.Name=="Play (k)");
   if(play==null)throw new Exception("No Play control was found. Playback was not started.");
   object invoker;
   if(!play.TryGetCurrentPattern(InvokePattern.Pattern,out invoker))throw new Exception("The browser did not expose the player button.");
   ((InvokePattern)invoker).Invoke();
   for(int i=0;i<8;i++){
    Thread.Sleep(200);
    if(PageItems(win,ControlType.Button).Any(e=>e.Current.Name=="Pause" || e.Current.Name=="Pause (k)"))
     return new {playing=true,url=url.AbsoluteUri};
   }
   throw new Exception("Play was requested but the player did not confirm.");
  }
  if(action!="open_video" || !(url.AbsolutePath=="/results" || url.AbsolutePath.StartsWith("/@",StringComparison.Ordinal)))
   throw new Exception("Open a public YouTube search or channel first.");
  var normalized=NormalizeTitle(label);
  if(normalized.Length<3 || normalized.Length>250)throw new Exception("Provide the exact video title as displayed by Read.");
  var candidates=PageItems(win,ControlType.Hyperlink).Where(e=>NormalizeTitle(e.Current.Name)==normalized).ToArray();
  if(candidates.Length!=1)throw new Exception("The exact video title did not uniquely match a visible hyperlink.");
  object click;
  if(!candidates[0].TryGetCurrentPattern(InvokePattern.Pattern,out click))throw new Exception("The browser did not expose the link activation control.");
  ((InvokePattern)click).Invoke();
  for(int i=0;i<12;i++){
   Thread.Sleep(200);
   var observed=Website(AddressText(win),true);
   if(YouTube(observed) && observed.AbsolutePath=="/watch")return new {title=win.Current.Name,url=observed.AbsoluteUri,verified=true,tab=tab};
  }
  throw new Exception("YouTube did not confirm a video opened in the same tab. Do not retry automatically.");
 }

 [STAThread] private static void Main(){
  try{
   var request=json.Deserialize<Dictionary<string,object>>(Console.In.ReadToEnd());
   string action=Arg(request,"action");
   if(action=="read" || action=="play" || action=="open_video"){
    Console.Write(json.Serialize(YoutubeAction(action,Arg(request,"tab"),Arg(request,"label"))));return;
   }
   if(action!="open")throw new Exception("Unknown browser operation.");
   Console.Write(json.Serialize(Open(Website(Arg(request,"url")))));
  }catch(Exception e){Console.Write(json.Serialize(new {error=e.Message}));Environment.ExitCode=1;}
 }
}