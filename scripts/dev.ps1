# dev.ps1 — start all services in separate PowerShell windows (Windows equivalent of dev.sh)
# Usage: .\scripts\dev.ps1
# Close each terminal window manually when done.

$ScriptDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Definition)

Write-Host "[convex]   Starting Convex dev deployment..." -ForegroundColor Blue
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$ScriptDir\web'; pnpm dev:convex" `
    -WindowStyle Normal

Write-Host "[web]      Starting Next.js dev server on :3000..." -ForegroundColor Yellow
Start-Process powershell -ArgumentList "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", "Set-Location '$ScriptDir\web'; pnpm dev" `
    -WindowStyle Normal

Write-Host ""
Write-Host "Services are starting in separate windows:" -ForegroundColor Cyan
Write-Host "  - Convex       (blue window)" -ForegroundColor Blue
Write-Host "  - Next.js web  (yellow window) → http://localhost:3000" -ForegroundColor Yellow
Write-Host ""
Write-Host "Close each window individually when you are done." -ForegroundColor Cyan
