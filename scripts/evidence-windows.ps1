[CmdletBinding()]
param(
    [string] $Cast = 'cast',
    [string] $Pnpm = 'pnpm',
    [switch] $Live,
    [switch] $Resume
)

$ErrorActionPreference = 'Stop'
if ([bool]$Live -eq [bool]$Resume) { throw 'Choose -Live for a new test run or -Resume for an existing one.' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!(Test-Path -LiteralPath (Join-Path $repo 'deployments\aevum.json'))) { throw 'No verified deployment manifest.' }
$hasJournal = Test-Path -LiteralPath (Join-Path $repo 'deployments\.aevum-evidence-in-progress.json')
if ((Test-Path -LiteralPath (Join-Path $repo 'deployments\aevum-evidence.json')) -or $hasJournal -ne [bool]$Resume) {
    throw 'The evidence files do not match the requested mode. Inspect the journal first.'
}
$mode = if ($Resume) { '--resume' } else { '--live' }

$keystores = Join-Path $HOME '.foundry\keystores'
$protectedDir = Join-Path $HOME '.foundry\rent-vault-local'
$names = [ordered]@{
    deployer = 'rent-vault-deployer'
    relayer = 'rent-vault-relayer'
    landlord = 'rent-vault-evidence-landlord'
    tenant = 'rent-vault-evidence-tenant'
}

function Initialize-EvidenceWallet([string] $Name, [string] $KeyPath, [string] $ProtectedPath) {
    $keyExists = Test-Path -LiteralPath $KeyPath
    $unlockExists = Test-Path -LiteralPath $ProtectedPath
    if ($keyExists -and $unlockExists) { return }
    if ($keyExists -or $unlockExists) { throw "$Name is partially configured; nothing will be overwritten." }

    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $old = $env:CAST_PASSWORD
    try {
        $rng.GetBytes($bytes)
        $plain = [Convert]::ToBase64String($bytes)
        $secret = ConvertTo-SecureString -String $plain -AsPlainText -Force
        try { $protected = ConvertFrom-SecureString -SecureString $secret } finally { $secret.Dispose() }
        $env:CAST_PASSWORD = $plain
        # The directory is explicit: Cast writes an encrypted keystore, not a raw key.
        $null = @(& $Cast wallet new $keystores $Name --color never 2>&1)
        if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $KeyPath)) { throw "Could not create encrypted evidence wallet $Name." }
        [IO.File]::WriteAllText($ProtectedPath, $protected, [Text.Encoding]::ASCII)
    } finally {
        $env:CAST_PASSWORD = $old
        $plain = $null
        [Array]::Clear($bytes, 0, $bytes.Length)
        $rng.Dispose()
    }
}

$sessionDir = Join-Path $env:LOCALAPPDATA ('Temp\opencode\rent-vault-evidence-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $sessionDir | Out-Null
$oldConfig = $env:RENT_VAULT_EVIDENCE_CONFIG
try {
    $wallets = [ordered]@{}
    foreach ($role in $names.Keys) {
        $name = $names[$role]
        $key = Join-Path $keystores $name
        $protected = Join-Path $protectedDir "$name.password.dpapi"
        if ($Live -and ($role -eq 'landlord' -or $role -eq 'tenant')) { Initialize-EvidenceWallet $name $key $protected }
        if (!(Test-Path -LiteralPath $key) -or !(Test-Path -LiteralPath $protected)) { throw "Missing encrypted local wallet $name." }
        $passwordFile = Join-Path $sessionDir "$role.password"
        $secure = ConvertTo-SecureString -String (Get-Content -LiteralPath $protected -Raw)
        try {
            [IO.File]::WriteAllText($passwordFile, [System.Net.NetworkCredential]::new('', $secure).Password, [Text.Encoding]::ASCII)
        } finally { $secure.Dispose() }
        $address = @(& $Cast wallet address --keystore $key --password-file $passwordFile 2>&1) -join "`n"
        if ($LASTEXITCODE -ne 0 -or $address -notmatch '^0x[0-9a-f]{40}$') { throw "Could not verify the public address for $role." }
        $wallets[$role] = @{ address = $address; keystore = $key; passwordFile = $passwordFile }
    }

    $config = Join-Path $sessionDir 'config.json'
    [IO.File]::WriteAllText($config, (ConvertTo-Json -InputObject @{ cast = $Cast; wallets = $wallets } -Depth 5))
    $env:RENT_VAULT_EVIDENCE_CONFIG = $config
    Push-Location $repo
    try { & $Pnpm --filter '@rent-vault/scripts' run evidence $mode } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'The live run stopped. Check its journal and receipts before retrying.' }
} finally {
    $env:RENT_VAULT_EVIDENCE_CONFIG = $oldConfig
    foreach ($file in Get-ChildItem -LiteralPath $sessionDir -File) { Remove-Item -LiteralPath $file.FullName -Force }
    Remove-Item -LiteralPath $sessionDir
}
