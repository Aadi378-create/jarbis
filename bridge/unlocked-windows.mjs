import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
const api=`
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class JarvisDesktopGuard {
 [DllImport("user32.dll",SetLastError=true)] static extern IntPtr OpenInputDesktop(uint flags,bool inherit,uint access);
 [DllImport("user32.dll",SetLastError=true)] static extern bool CloseDesktop(IntPtr d);
 [DllImport("user32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h,int i,StringBuilder s,int n,out int needed);
 [DllImport("Wtsapi32.dll",SetLastError=true)] static extern bool WTSQuerySessionInformation(IntPtr h,uint id,int info,out IntPtr buffer,out int bytes);
 [DllImport("Wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr m);
 public static bool Unlocked() {
  var id=(uint)System.Diagnostics.Process.GetCurrentProcess().SessionId;
  if(id==0)return false;
  IntPtr buffer;int size;
  if(!WTSQuerySessionInformation(IntPtr.Zero,id,8,out buffer,out size))return false;
  try { if(size<4||Marshal.ReadInt32(buffer)!=0)return false; } finally { WTSFreeMemory(buffer); }
  var d=OpenInputDesktop(0,false,1);if(d==IntPtr.Zero)return false;
  try { var name=new StringBuilder(128); int n;
    return GetUserObjectInformation(d,2,name,name.Capacity*2,out n)&&name.ToString()=="Default";
  } finally { CloseDesktop(d); }
 }
}
'@
if([JarvisDesktopGuard]::Unlocked()){Write-Output 'unlocked'}else{Write-Output 'locked'}
`;
export async function windowsUnlocked({runner=run,platform=process.platform}={}) {
  if(platform!=='win32')return false;
  try{const out=await runner('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(api,'utf16le').toString('base64')],{windowsHide:true,timeout:5500,maxBuffer:2048});return out.stdout.trim()==='unlocked';}
  catch{return false;}
}
export async function requireUnlocked(check=windowsUnlocked){
  if(!await check())throw new Error('The Windows session is locked, disconnected, or cannot be verified. Unlock it before trying again.');
}
