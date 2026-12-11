$root=Split-Path $PSScriptRoot -Parent
& "$root\.venv\Scripts\python.exe" "$PSScriptRoot\manage.py" stop
exit $LASTEXITCODE
