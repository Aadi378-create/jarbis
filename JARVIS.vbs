Option Explicit
Dim sh, fs, folder, nodePath
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = folder
nodePath = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
If Not fs.FileExists(nodePath) Then
  MsgBox "Node.js was not found. Install Node.js first.", 48, "JARVIS"
  WScript.Quit 1
End If
sh.Run """" & nodePath & """ """ & folder & "\scripts\desktop.mjs""", 0, False

