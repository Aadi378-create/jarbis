$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$framework=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc=Join-Path $framework 'csc.exe'
if(-not(Test-Path -LiteralPath $csc)){throw '.NET Framework 4.x C# compiler is required.'}
$refs=@('System.Windows.Forms.dll','System.Drawing.dll','System.Security.dll','System.Web.Extensions.dll',(Join-Path $framework 'WPF\UIAutomationClient.dll'),(Join-Path $framework 'WPF\UIAutomationTypes.dll'),(Join-Path $framework 'WPF\WindowsBase.dll'))|ForEach-Object {"/reference:$_"}
$targets=[ordered]@{
 'JarvisBedrock.exe'='JarvisBedrockApp.cs'
 'JarvisBrowser.exe'='JarvisBrowser.cs'
 'PcControl.exe'='PcControl.cs'
 'JARVIS.exe'='JarvisDesktop.cs'
 'JARVIS-Doctor.exe'='Doctor.cs'
 'Gemini-Setup.exe'='GeminiSetup.cs'
 'Groq-Setup.exe'='GroqSetup.cs'
 'Local-AI-Setup.exe'='LocalSetup.cs'
 'Phone-Setup.exe'='PhoneSetup.cs'
}
foreach($name in $targets.Keys){
 $input=Join-Path $PSScriptRoot ('scripts\'+$targets[$name])
 $out=Join-Path $PSScriptRoot $name
 $kind=if($name -in @('JarvisBrowser.exe','PcControl.exe')){'exe'}else{'winexe'}
 & $csc /nologo "/target:$kind" "/out:$out" @refs $input
 if($LASTEXITCODE -ne 0){throw "Compiler failed for $name"}
}
Write-Output "Built $($targets.Count) launchers from source"