$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
Get-Command node, npm.cmd | Out-Null
$major = [int]((node --version).TrimStart("v").Split(".")[0])
if ($major -lt 20) { throw "Install Node.js 20.19+ or 22 LTS." }
if (-not (Test-Path ".\.venv\Scripts\python.exe")) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        try { py -3.12 -m venv .venv 2>$null } catch {}
    }
    if (-not (Test-Path ".\.venv\Scripts\python.exe")) {
        Get-Command python | Out-Null
        $pyVer = [version](python -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
        if ($pyVer -lt [version]"3.12") { throw "Python 3.12+ is required (found $pyVer)." }
        $global:LASTEXITCODE = 0
        python -m venv .venv
    }
}
if (-not (Test-Path ".\.venv\Scripts\python.exe")) { throw "Failed to create Python virtual environment." }
& ".\.venv\Scripts\python.exe" -m pip install -r backend/requirements.lock
if ($LASTEXITCODE) { throw "Python dependency installation failed." }
foreach ($dir in @("blockchain", "frontend")) {
    Push-Location $dir
    try { npm.cmd ci; if ($LASTEXITCODE) { throw "npm ci failed in $dir" } } finally { Pop-Location }
}
Push-Location blockchain
try { npm.cmd run compile; if ($LASTEXITCODE) { throw "Contract compilation failed" } } finally { Pop-Location }
Write-Host "Setup complete. Run .\scripts\start.ps1."

1