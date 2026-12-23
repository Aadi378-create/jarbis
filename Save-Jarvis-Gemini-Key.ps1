$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\bedrock-key-store.ps1')
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$form=New-Object Windows.Forms.Form
$form.Text='Jarvis Gemini backup';$form.Width=615;$form.Height=245;$form.StartPosition='CenterScreen';$form.TopMost=$true
$label=New-Object Windows.Forms.Label
$label.Text='Paste your Gemini API key. It is encrypted for your Windows account.';$label.AutoSize=$true;$label.Left=14;$label.Top=15;$form.Controls.Add($label)
$box=New-Object Windows.Forms.TextBox
$box.UseSystemPasswordChar=$true;$box.Left=14;$box.Top=43;$box.Width=565;$form.Controls.Add($box)
$check=New-Object Windows.Forms.CheckBox
$check.Left=14;$check.Top=78;$check.Width=565;$check.Height=50;$check.Text='I confirmed my Gemini project uses the Free Tier with billing disabled. Text sent to the free API may be used to improve Google products.';$form.Controls.Add($check)
$link=New-Object Windows.Forms.LinkLabel
$link.Text='Get your key in Google AI Studio';$link.AutoSize=$true;$link.Left=14;$link.Top=137;$link.Add_LinkClicked({Start-Process 'https://aistudio.google.com/apikey'});$form.Controls.Add($link)
$button=New-Object Windows.Forms.Button
$button.Text='Save key';$button.Left=14;$button.Top=166;$button.Width=120;$button.Enabled=$false;$button.DialogResult=[Windows.Forms.DialogResult]::OK;$form.AcceptButton=$button;$form.Controls.Add($button)
$check.Add_CheckedChanged({$button.Enabled=$check.Checked -and $box.Text.Trim().Length -ge 20})
$box.Add_TextChanged({$button.Enabled=$check.Checked -and $box.Text.Trim().Length -ge 20})
if($form.ShowDialog() -ne [Windows.Forms.DialogResult]::OK){$form.Dispose();return}
$secret=ConvertTo-SecureString $box.Text.Trim() -AsPlainText -Force
$box.Clear();$form.Dispose()
$ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try{
  $token=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $status=0
  try{$r=Invoke-WebRequest -UseBasicParsing -Method Get -Uri 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite' -Headers @{'x-goog-api-key'=$token} -MaximumRedirection 0 -TimeoutSec 15 -ErrorAction Stop;$status=[int]$r.StatusCode}
  catch{if($_.Exception.Response -and $_.Exception.Response.StatusCode){$status=[int]$_.Exception.Response.StatusCode}}
  if($status -ne 200){[void][Windows.Forms.MessageBox]::Show("Gemini model metadata check returned HTTP $status. The key was not saved. Check your project eligibility, key, and free tier.",'Jarvis Gemini backup'); return}
  Save-JarvisBedrockKey -Secret $secret -Path (Join-Path $env:LOCALAPPDATA 'JarvisBedrock\gemini-key.dpapi')
  [void][Windows.Forms.MessageBox]::Show('Key saved encrypted. Google accepted the model metadata request. Restart Jarvis to use the Gemini backup; actual generation access still needs testing.','Jarvis Gemini backup')
}finally{$token=$null;[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr);$secret.Dispose()}