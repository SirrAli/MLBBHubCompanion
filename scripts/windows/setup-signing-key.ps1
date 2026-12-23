# Creates the release signing key on the owner's own PC, checks the password, and walks
# through saving both GitHub secrets. Guide: RELEASING.md.
#
# Safe to run again: an existing key is never replaced, only checked and copied again.
# The password is typed in this window only. It is never shown, saved or logged.
# Works in Windows PowerShell 5.1. Keep this file plain ASCII.

$ErrorActionPreference = 'Stop'

$KeyFile = Join-Path $HOME 'mlbb-release.jks'
$Alias = 'mlbb_release'
$SecretsUrl = 'https://github.com/SirrAli/MLBBHubCompanion/settings/secrets/actions'

function Write-Step([string]$Text) { Write-Host ''; Write-Host $Text -ForegroundColor Cyan }
function Write-Good([string]$Text) { Write-Host $Text -ForegroundColor Green }
function Write-Bad([string]$Text) { Write-Host $Text -ForegroundColor Red }

function Find-Keytool {
    $command = Get-Command keytool.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $patterns = "$env:ProgramFiles\Microsoft\jdk-*\bin\keytool.exe",
                "$env:ProgramFiles\Eclipse Adoptium\*\bin\keytool.exe",
                "$env:ProgramFiles\Java\*\bin\keytool.exe",
                "$env:ProgramFiles\Android\Android Studio\jbr\bin\keytool.exe"
    $found = Get-ChildItem -Path $patterns -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { return $found.FullName }
}

# Runs keytool with the password in this process's environment for that one call only.
function Invoke-Keytool([string]$Password, [string[]]$Arguments) {
    $ErrorActionPreference = 'Continue'  # keytool writes normal messages to stderr
    $env:MLBB_SETUP_PASSWORD = $Password
    try {
        & $script:Keytool @Arguments '-storepass:env' 'MLBB_SETUP_PASSWORD' *> $null
        return ($LASTEXITCODE -eq 0)
    } finally {
        Remove-Item Env:MLBB_SETUP_PASSWORD
    }
}

function Test-KeyPassword([string]$Password) {
    Invoke-Keytool $Password @('-list', '-keystore', $KeyFile, '-alias', $Alias)
}

function Read-Password([string]$Prompt) {
    while ([Console]::CapsLock) {
        Write-Bad 'CAPS LOCK IS ON. Turn it off, then press Enter.'
        [void](Read-Host)
    }
    $secure = Read-Host $Prompt -AsSecureString
    return (New-Object System.Net.NetworkCredential('', $secure)).Password
}

function Read-NewPassword {
    while ($true) {
        $first = Read-Password 'New password'
        if ($first -cnotmatch '^[\x21-\x7E]{10,}$') {
            Write-Bad 'Use 10 or more English letters, numbers or symbols, with no spaces. Is the keyboard in English?'
            continue
        }
        if ($first -cne (Read-Password 'Same password again')) {
            Write-Bad 'The two passwords are different. Try again.'
            continue
        }
        return $first
    }
}

function Read-ExistingPassword {
    while ($true) {
        $password = Read-Password 'Password of this key'
        if ($password -and (Test-KeyPassword $password)) { return $password }
        Write-Bad 'WRONG PASSWORD. Try again.'
    }
}

# Copies text and asks Windows to leave it out of the clipboard history and cloud clipboard.
function Copy-Private([string]$Text) {
    $data = New-Object System.Windows.Forms.DataObject
    $data.SetText($Text)
    $data.SetData('ExcludeClipboardContentFromMonitorProcessing', [IO.MemoryStream]::new([byte[]](1, 0, 0, 0)))
    [System.Windows.Forms.Clipboard]::SetDataObject($data, $true, 10, 100)
}

function Save-Secret([string]$Name, [string]$Value) {
    Start-Process "$SecretsUrl/new"
    Copy-Private $Name
    Write-Host "  a. In the browser, click the Name box and press Ctrl+V. It should say $Name"
    [void](Read-Host '     Then come back here and press Enter')
    Copy-Private $Value
    Write-Host '  b. In the browser, click the big Secret box, press Ctrl+V, then click "Add secret".'
    $answer = Read-Host '     Then come back here and press Enter (or type U if GitHub says the name already exists)'
    if ($answer -eq 'U') {
        Start-Process "$SecretsUrl/$Name"
        Write-Host '  c. In the page that opened, click the Value box, press Ctrl+V, then click "Update secret".'
        [void](Read-Host '     Then come back here and press Enter')
    }
}

function Copy-Backup {
    $drives = Get-CimInstance Win32_LogicalDisk |
        Where-Object { $_.DriveType -in 2, 3 -and $_.FreeSpace -gt 1MB -and $_.DeviceID -ne $env:SystemDrive }
    foreach ($drive in $drives) {
        $folder = "$($drive.DeviceID)\MLBB-Key-Backup"
        $target = Join-Path $folder (Split-Path $KeyFile -Leaf)
        if (Test-Path $target) { Write-Host "A backup is already in $folder"; continue }
        if ((Read-Host "Save a backup copy in $folder ? Type Y for yes, N for no") -ne 'Y') { continue }
        [void](New-Item -ItemType Directory -Force $folder)
        Copy-Item $KeyFile $target
        if ((Get-FileHash $target).Hash -eq (Get-FileHash $KeyFile).Hash) { Write-Good "Backup saved: $target" }
        else { Write-Bad "The copy in $folder does not match. Do not rely on it." }
    }
}

$password = $null
try {
    $Host.UI.RawUI.WindowTitle = 'MLBB Signing Key'
    Add-Type -AssemblyName System.Windows.Forms

    Write-Host "MLBBHub Companion signing key, on computer: $env:COMPUTERNAME"
    if ((Read-Host 'Is this your own personal computer? Type Y to continue') -ne 'Y') {
        Write-Host 'Stopped. Nothing was changed.'
        return
    }

    $script:Keytool = Find-Keytool
    if (-not $script:Keytool) {
        Write-Step 'Installing Java first. This can take a few minutes, please wait...'
        winget install --id Microsoft.OpenJDK.17 --exact --accept-source-agreements --accept-package-agreements
        $script:Keytool = Find-Keytool
        if (-not $script:Keytool) { throw 'Java was not installed.' }
    }

    if (Test-Path $KeyFile) {
        Write-Step 'STEP 1 of 4: The key already exists, so type its password. Nothing shows while you type.'
        $password = Read-ExistingPassword
    } else {
        Write-Step 'STEP 1 of 4: Choose a password for the key. Nothing shows while you type.'
        $password = Read-NewPassword
        Write-Host 'Creating the key...'
        $draft = "$KeyFile.new"
        if (Test-Path $draft) { Remove-Item $draft }
        $created = Invoke-Keytool $password @('-genkeypair', '-keystore', $draft, '-storetype', 'PKCS12',
            '-alias', $Alias, '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10000',
            '-dname', 'CN=MLBBHub Companion')
        if (-not $created) { throw 'keytool could not create the key.' }
        Move-Item $draft $KeyFile
        if (-not (Test-KeyPassword $password)) { throw 'The new key did not open with this password.' }
    }
    Write-Good "CORRECT. The key is $KeyFile"

    Write-Step 'STEP 2 of 4: Save the key file on GitHub (sign in if it asks)'
    Save-Secret 'MLBB_KEYSTORE_BASE64' ([Convert]::ToBase64String([IO.File]::ReadAllBytes($KeyFile)))

    Write-Step 'STEP 3 of 4: Save the password on GitHub'
    Save-Secret 'MLBB_KEYSTORE_PASSWORD' $password

    Write-Step 'STEP 4 of 4: Backup'
    Copy-Backup
    Write-Host 'Write the password down somewhere private. Without it, the key is useless.'

    Write-Good 'DONE. Go back to the chat and say you finished.'
} catch {
    Write-Bad "PROBLEM: $($_.Exception.Message)"
    Write-Host 'Send this message in the chat, but never the password.'
} finally {
    $password = $null
    try { [System.Windows.Forms.Clipboard]::Clear() } catch { }
}
[void](Read-Host 'Press Enter to close')
