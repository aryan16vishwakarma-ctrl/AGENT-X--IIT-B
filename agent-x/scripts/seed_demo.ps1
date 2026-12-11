param([int]$BackendPort=8000,[int]$ChainPort=8545)
$root=Split-Path $PSScriptRoot -Parent
& "$root\.venv\Scripts\python.exe" "$PSScriptRoot\manage.py" seed --backend $BackendPort --chain $ChainPort
exit $LASTEXITCODE
