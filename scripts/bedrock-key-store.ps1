# Keep the credential outside the repository, encrypted with Windows DPAPI for the current user.
function Get-JarvisBedrockKeyPath {
    Join-Path (Join-Path $env:LOCALAPPDATA 'JarvisBedrock') 'bedrock-key.dpapi'
}
function Read-JarvisBedrockKey([string]$Path=(Get-JarvisBedrockKeyPath)) {
    if(-not (Test-Path -LiteralPath $Path -PathType Leaf)){return $null}
    try { return (Get-Content -LiteralPath $Path -Raw -ErrorAction Stop).Trim() | ConvertTo-SecureString -ErrorAction Stop }
    catch { return $null }
}
function Save-JarvisBedrockKey([Security.SecureString]$Secret,[string]$Path=(Get-JarvisBedrockKeyPath)) {
    if(-not $Secret -or $Secret.Length -lt 8){throw 'The entered key is empty or invalid.'}
    $dir=Split-Path -Parent $Path
    [void](New-Item -ItemType Directory -Path $dir -Force -ErrorAction Stop)
    $temp=Join-Path $dir ([IO.Path]::GetRandomFileName())
    try {
        $encrypted=ConvertFrom-SecureString -SecureString $Secret -ErrorAction Stop
        [IO.File]::WriteAllText($temp,$encrypted,[Text.Encoding]::ASCII)
        if(Test-Path -LiteralPath $Path){$prior=Join-Path $dir ([IO.Path]::GetRandomFileName()); try{[IO.File]::Replace($temp,$Path,$prior)}finally{if(Test-Path -LiteralPath $prior){Remove-Item -LiteralPath $prior -ErrorAction SilentlyContinue}}}
        else{[IO.File]::Move($temp,$Path)}
    } finally { if(Test-Path -LiteralPath $temp){Remove-Item -LiteralPath $temp -ErrorAction SilentlyContinue} }
}
function Get-JarvisBedrockKeyStatus([string]$Token) {
    # Read-only AWS model catalog check. No inference, no prompt, and no redirects.
    try {
        $response=Invoke-WebRequest -UseBasicParsing -Method Get -Uri 'https://bedrock-mantle.ap-southeast-2.api.aws/v1/models' -Headers @{Authorization=('Bearer '+$Token)} -MaximumRedirection 0 -TimeoutSec 15 -ErrorAction Stop
        return [int]$response.StatusCode
    }catch {
        if($_.Exception.Response -and $_.Exception.Response.StatusCode){return [int]$_.Exception.Response.StatusCode}
        return 0
    }
}