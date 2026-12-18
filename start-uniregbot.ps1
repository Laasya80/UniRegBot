$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$apiDir = Join-Path $root "apps\api"
$webDir = Join-Path $root "apps\web"

Write-Host "Starting UniRegBot FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
$apiProc = Start-Process -FilePath (Join-Path $apiDir ".venv\Scripts\python.exe") `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
  -WorkingDirectory $apiDir -PassThru

Write-Host "Starting UniRegBot Next.js portal on http://localhost:3000 ..." -ForegroundColor Cyan
$webProc = Start-Process -FilePath "npm.cmd" `
  -ArgumentList "run", "dev" `
  -WorkingDirectory $webDir -PassThru

Write-Host "Both servers launched. Press Ctrl+C or close windows to stop." -ForegroundColor Green
Write-Host "Backend PID: $($apiProc.Id) | Frontend PID: $($webProc.Id)"
