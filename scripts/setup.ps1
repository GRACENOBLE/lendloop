# setup.ps1 -- first-run setup for new contributors (Windows / PowerShell)
# Usage: .\scripts\setup.ps1
# Run once after cloning the repo.

$ErrorActionPreference = "Continue"
$ScriptDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Definition)
$Errors = 0

# Banner
Write-Host ""
Write-Host "============================================================" -ForegroundColor Blue
Write-Host "         LendLoop -- First-Run Setup                        " -ForegroundColor Blue
Write-Host "============================================================" -ForegroundColor Blue
Write-Host ""

# Helpers
function Pass   { param($msg) Write-Host "  [OK] $msg" -ForegroundColor Green }
function Fail   { param($msg) Write-Host "  [!!] $msg" -ForegroundColor Red; $script:Errors++ }
function Info   { param($msg) Write-Host "  --> $msg" -ForegroundColor Yellow }
function Header { param($msg) Write-Host ""; Write-Host "$msg" -ForegroundColor White }

# 1. Prerequisite checks
Header "Checking prerequisites..."

# node >= 22
try {
    $nodeRaw = & node --version 2>&1
    if ($nodeRaw -match 'v(\d+)') {
        $nodeMajor = [int]$Matches[1]
        if ($nodeMajor -ge 22) {
            Pass "node v$nodeMajor (>= 22)"
        } else {
            Fail "node v$nodeMajor found -- need >= 22. Install from https://nodejs.org/"
        }
    } else {
        Fail "Could not parse node version. Install from https://nodejs.org/"
    }
} catch {
    Fail "node not found. Install from https://nodejs.org/"
}

# pnpm (any version)
try {
    $pnpmVersion = & pnpm --version 2>&1
    Pass "pnpm $pnpmVersion"
} catch {
    Fail "pnpm not found. Install with: npm install -g pnpm"
}

# Abort on failures
if ($Errors -gt 0) {
    Write-Host ""
    Write-Host "$Errors prerequisite(s) failed. Fix the issues above and re-run .\scripts\setup.ps1." -ForegroundColor Red
    Write-Host ""
    exit 1
}

# 2. Install web dependencies
Header "Installing web dependencies (pnpm install)..."
Set-Location "$ScriptDir\web"
& pnpm install
Set-Location $ScriptDir
Pass "web dependencies installed"

# 3. Copy env files (if not already present)
Header "Copying environment files..."

$webEnvLocal = "$ScriptDir\web\.env.local"
$webExample  = "$ScriptDir\web\.env.example"
if (Test-Path $webEnvLocal) {
    Info "web\.env.local already exists -- skipping"
} else {
    Copy-Item $webExample $webEnvLocal
    Pass "web\.env.example -> web\.env.local"
}

# 4. Ready summary
Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "   You're all set! Run these commands to start developing:  " -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Quickstart (all services in separate windows):" -ForegroundColor White
Write-Host "    .\scripts\dev.ps1" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Or start each service individually:" -ForegroundColor White
Write-Host "    cd web; pnpm dev:convex       # Convex (first run asks you to log in or pick a project)" -ForegroundColor Blue
Write-Host "    cd web; pnpm dev              # Next.js web -> http://localhost:3000" -ForegroundColor Yellow
Write-Host ""
Write-Host "  Edit your env files before starting:" -ForegroundColor White
Write-Host "    web\.env.local  -- add Firebase client config, AUTH_SECRET, etc."
Write-Host ""
