$root=Split-Path $PSScriptRoot -Parent
& "$root\.venv\Scripts\python.exe" "$PSScriptRoot\manage.py" reset
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& "$PSScriptRoot\start.ps1"
