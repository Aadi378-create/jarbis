Option Explicit
Dim sh, fs, folder, nodePath
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
folder = fs.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = folder
nodePath = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
sh.Run """" & nodePath & """ """ & folder & "\scripts\desktop.mjs"" --stop", 0, False

