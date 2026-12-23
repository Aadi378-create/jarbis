param([Parameter(Mandatory)][string]$PlatformJar,[Parameter(Mandatory)][string]$BuildTools)
$ErrorActionPreference='Stop'
function Check($Executable,[string[]]$ArgsList) {
  & $Executable @ArgsList
  if($LASTEXITCODE -ne 0){throw "$Executable failed ($LASTEXITCODE)"}
}
$PlatformJar=(Resolve-Path -LiteralPath $PlatformJar).Path
$BuildTools=(Resolve-Path -LiteralPath $BuildTools).Path
$out=(New-Item -ItemType Directory -Force -Path "$PSScriptRoot\out").FullName
$b=(New-Item -ItemType Directory -Force -Path (Join-Path $out ([Guid]::NewGuid().ToString('n')))).FullName
$classes=(New-Item -ItemType Directory -Force -Path "$b\classes").FullName
$tests=(New-Item -ItemType Directory -Force -Path "$b\tests").FullName
$src="$PSScriptRoot\src\com\jarvis\devicecompanion"
Check javac @('--release','8','-encoding','UTF-8','-d',$tests,"$src\DevicePolicy.java","$PSScriptRoot\test\DevicePolicyTest.java")
Check java @('-classpath',$tests,'com.jarvis.devicecompanion.DevicePolicyTest')
Check javac @('--release','8','-encoding','UTF-8','-classpath',$PlatformJar,'-d',$classes,"$src\MainActivity.java","$src\AssistantActivity.java","$src\DevicePolicy.java")
Check jar @('cf',"$b\classes.jar",'-C',$classes,'.')
Check "$BuildTools\d8.bat" @('--lib',$PlatformJar,'--min-api','26','--output',$b,"$b\classes.jar")
Check "$BuildTools\aapt2.exe" @('link','-I',$PlatformJar,'--manifest',"$PSScriptRoot\AndroidManifest.xml",'-o',"$b\unsigned.apk")
Push-Location $b
try {Check jar @('uf',"$b\unsigned.apk",'classes.dex')} finally {Pop-Location}
Check "$BuildTools\zipalign.exe" @('-f','4',"$b\unsigned.apk","$b\aligned.apk")
$key="$out\local-debug.p12"
if(!(Test-Path -LiteralPath $key)){Check keytool @('-genkeypair','-keystore',$key,'-storetype','PKCS12','-storepass','android','-alias','jarvis-device-test','-keyalg','RSA','-keysize','2048','-validity','3650','-dname','CN=Jarvis Companion Local Test')}
$apk="$out\Jarvis-Companion.apk"
Check "$BuildTools\apksigner.bat" @('sign','--ks',$key,'--ks-pass','pass:android','--out',$apk,"$b\aligned.apk")
Check "$BuildTools\apksigner.bat" @('verify','--verbose',$apk)
Check "$BuildTools\zipalign.exe" @('-c','4',$apk)
Check "$BuildTools\aapt2.exe" @('dump','badging',$apk)
Get-FileHash -LiteralPath $apk -Algorithm SHA256

