param(
    [int]$Port = 8000
)
$env:OPENBLAS_NUM_THREADS = "2"
$env:OMP_NUM_THREADS = "2"
Set-Location $PSScriptRoot\..
& ".\.venv\Scripts\python.exe" -m uvicorn apps.api.ohmflux.main:app --host 127.0.0.1 --port $Port
