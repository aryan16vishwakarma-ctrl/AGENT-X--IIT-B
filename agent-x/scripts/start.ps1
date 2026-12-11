param([int]$FrontendPort=5173,[int]$BackendPort=8000,[int]$ChainPort=8545)
$root=Split-Path $PSScriptRoot -Parent
& "$root\.venv\Scripts\python.exe" "$PSScriptRoot\manage.py" start --frontend $FrontendPort --backend $BackendPort --chain $ChainPort
exit $LASTEXITCODE
