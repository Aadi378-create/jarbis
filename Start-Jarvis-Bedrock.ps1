
param([switch]$PairPhone,[switch]$ShowPairingCode,[switch]$AppWindow,[switch]$ReplaceKey,[switch]$SaveKeyOnly,[switch]$CheckKey)
# Secrets are entered locally and optionally saved using current-user Windows DPAPI. Only the bridge receives them.
. (Join-Path $PSScriptRoot 'scripts\bedrock-key-store.ps1')
Set-Location -LiteralPath $PSScriptRoot
$old=@{}; $vars='AWS_BEARER_TOKEN_BEDROCK','JARVIS_PHONE_TOKEN','JARVIS_TAILSCALE_LOGIN','JARVIS_PUBLIC_ORIGIN','JARVIS_BRIDGE_HOST','JARVIS_ALLOW_WRITES'
foreach($name in $vars){$old[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
try {
  $env:JARVIS_BRIDGE_HOST = '127.0.0.1'
  if($ReplaceKey -or $SaveKeyOnly){$env:AWS_BEARER_TOKEN_BEDROCK=$null}
  if(-not $env:AWS_BEARER_TOKEN_BEDROCK -and -not $ReplaceKey -and -not $SaveKeyOnly) {
    $saved=Read-JarvisBedrockKey
    if($saved){
      $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($saved)
      try{$env:AWS_BEARER_TOKEN_BEDROCK=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()}
      finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$saved.Dispose()}
    }
  }
  if($CheckKey){
    if(-not $env:AWS_BEARER_TOKEN_BEDROCK){Write-Output 'No locally saved Bedrock API key.';return}
    $status=Get-JarvisBedrockKeyStatus $env:AWS_BEARER_TOKEN_BEDROCK
    Write-Output "AWS model-list response: HTTP $status"
    return
  }
  $geminiReady=$false
  if(-not $ReplaceKey -and -not $SaveKeyOnly){
    $backupKey=Read-JarvisBedrockKey -Path (Join-Path $env:LOCALAPPDATA 'JarvisBedrock\gemini-key.dpapi')
    if($backupKey){$geminiReady=$backupKey.Length -ge 8;$backupKey.Dispose()}
  }
  if (-not $env:AWS_BEARER_TOKEN_BEDROCK -and -not $geminiReady) {
    if($AppWindow) {
      Add-Type -AssemblyName System.Windows.Forms
      Add-Type -AssemblyName System.Drawing
      $form=New-Object Windows.Forms.Form
      $form.Text='Jarvis • AWS Bedrock';$form.Width=535;$form.Height=175
      $form.StartPosition='CenterScreen';$form.TopMost=$true
      $label=New-Object Windows.Forms.Label
      $label.Text='Paste your AWS Bedrock API key. Saved encrypted for this Windows account.'
      $label.AutoSize=$true;$label.Left=14;$label.Top=15;$form.Controls.Add($label)
      $box=New-Object Windows.Forms.TextBox
      $box.UseSystemPasswordChar=$true;$box.Left=14;$box.Top=43;$box.Width=475;$form.Controls.Add($box)
      $button=New-Object Windows.Forms.Button
      $button.Text='Save key';$button.Left=14;$button.Top=78;$button.Width=110
      $button.DialogResult=[Windows.Forms.DialogResult]::OK;$form.AcceptButton=$button;$form.Controls.Add($button)
      if($form.ShowDialog() -ne [Windows.Forms.DialogResult]::OK){$form.Dispose();return}
      $secret=ConvertTo-SecureString -String $box.Text -AsPlainText -Force
      $box.Clear();$form.Dispose()
    } else { $secret=Read-Host "Paste your AWS Bedrock API key (input hidden)" -AsSecureString }
    $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
    try {
      $env:AWS_BEARER_TOKEN_BEDROCK=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
      if(-not $env:AWS_BEARER_TOKEN_BEDROCK){throw 'No Bedrock key entered.'}
      $status=Get-JarvisBedrockKeyStatus $env:AWS_BEARER_TOKEN_BEDROCK
      if($status -eq 401){throw 'AWS rejected this key. It has not been saved. Use a valid Bedrock key.'}
      Save-JarvisBedrockKey $secret
      if($status -eq 200){Write-Output 'Bedrock key saved securely; AWS model list accepted the key.'}
      else{Write-Output "Bedrock key saved securely; AWS model-list check returned HTTP $status. Inference may still need account or region access."}
    }
    finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secret.Dispose()}
  }
  if (-not $env:AWS_BEARER_TOKEN_BEDROCK -and -not $geminiReady) {throw 'No Bedrock or Gemini key available.'}
  if($SaveKeyOnly){
    if($AppWindow){
      $result=if($status -eq 200){'AWS accepted the key. It is encrypted for this Windows account. Reopen Jarvis to use it.'}else{"Key encrypted for this Windows account. AWS model-list check returned HTTP $status; inference access is not verified. Reopen Jarvis to try it."}
      [void][Windows.Forms.MessageBox]::Show($result,'Jarvis Bedrock')
    }
    return
  }
  if ($PairPhone) {
    $tailscale=(Get-Command tailscale.exe -ErrorAction Stop).Source
    $state=(& $tailscale status --json | ConvertFrom-Json)
    if ($state.BackendState -ne 'Running' -or -not $state.Self.DNSName) {throw 'Sign into Tailscale on Windows first.'}
    $name=$state.Self.DNSName.TrimEnd('.')
    $who=$state.User.PSObject.Properties[[string]$state.Self.UserID].Value.LoginName
    if ($name -notmatch '^[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net$' -or -not $who) {throw 'Could not verify the private Tailscale identity.'}
    $cfg=& $tailscale serve status --json | ConvertFrom-Json
    if($cfg.AllowFunnel -and ($cfg.AllowFunnel.PSObject.Properties.Value -contains $true)){throw 'Public Funnel is enabled. Refusing to start device control.'}
    $origin='https://'+$name
    $target='http://127.0.0.1:5173'
    $prior=if($cfg.Web){$cfg.Web.PSObject.Properties[$name+':443']}
    if($prior){
      $root=$prior.Value.Handlers.PSObject.Properties['/']
      if(-not $root -or $root.Value.Proxy -ne $target){throw 'A different service already uses the private HTTPS address. No changes made.'}
    }else{
      & $tailscale serve --bg $target
      if($LASTEXITCODE -ne 0){throw 'Private HTTPS setup did not finish. Follow the Tailscale prompt, then reopen Jarvis.'}
      $cfg=& $tailscale serve status --json | ConvertFrom-Json
      $web=if($cfg.Web){$cfg.Web.PSObject.Properties[$name+':443']}
      if(-not $web){throw 'Private HTTPS did not activate. Reopen Jarvis after completing the Tailscale prompt.'}
    }
    $env:JARVIS_PUBLIC_ORIGIN=$origin
    $env:JARVIS_TAILSCALE_LOGIN=$who
    $env:JARVIS_ALLOW_WRITES='0'
    $dir=Join-Path $env:LOCALAPPDATA 'JarvisBedrock'
    $pair=Join-Path $dir 'phone-pair.dpapi'
    [void](New-Item -ItemType Directory -Path $dir -Force)
    $show=$ShowPairingCode -or -not (Test-Path -LiteralPath $pair)
    if(-not(Test-Path -LiteralPath $pair)){
      $bytes=New-Object byte[] 32
      $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
      try{$rng.GetBytes($bytes)}finally{$rng.Dispose()}
      $code=[BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
      $encoded=ConvertFrom-SecureString -SecureString (ConvertTo-SecureString $code -AsPlainText -Force)
      Set-Content -LiteralPath $pair -Value $encoded -Encoding ascii
    }else{
      $secret=(Get-Content -LiteralPath $pair -Raw).Trim() | ConvertTo-SecureString
      $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
      try{$code=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}
      finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secret.Dispose()}
    }
    $env:JARVIS_PHONE_TOKEN=$code
    Write-Host "Private Jarvis for your phone: $origin"
    if($AppWindow -and $show){
      Add-Type -AssemblyName System.Windows.Forms
      $message="Open the Android Jarvis app and connect to this private address:" + [Environment]::NewLine + $origin
      if($show){$message += [Environment]::NewLine + [Environment]::NewLine + "Enter this pairing code in your Jarvis Companion: " + $code}
      [void][Windows.Forms.MessageBox]::Show($message,'Pair Jarvis with your phone')
    } elseif($show){Write-Host "Enter this code only in your Jarvis Companion app: $code"}
    $code=$null
  }else{
    $env:JARVIS_PUBLIC_ORIGIN=$null
    $env:JARVIS_TAILSCALE_LOGIN=$null
    $env:JARVIS_PHONE_TOKEN=$null
  }
  if(-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'dist\index.html'))){throw 'The Jarvis app build is missing. Run the project build before opening Jarvis.'}
  $node=(Get-Command node.exe -ErrorAction Stop).Source
  if($AppWindow){& $node scripts/start.mjs --production --app}else{& $node scripts/start.mjs --production}
  switch ($LASTEXITCODE) {
    0 { break }
    21 { throw 'Jarvis did not become ready. Close any old Jarvis windows and try again.' }
    22 { throw 'Jarvis could not open its Microsoft Edge app window. Check that Edge is installed.' }
    default { throw 'Jarvis stopped unexpectedly. Check that ports 5173 and 8787 are free, then reopen Jarvis.' }
  }
}catch{
  if($AppWindow){Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'Jarvis setup')}else{throw}
}finally{
  foreach($name in $vars){[Environment]::SetEnvironmentVariable($name,$old[$name],'Process')}
}
