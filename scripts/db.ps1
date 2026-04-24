# db.ps1 - Local Postgres helper for Windows native PostgreSQL install (ADR-0007).
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\scripts\db.ps1 <command>
# Commands:
#   status   - show PostgreSQL Windows service status
#   createdb - create "sol_hub" database if missing
#   psql     - open psql shell to sol_hub (prompts for postgres password)
#   migrate  - pnpm prisma migrate dev
#   seed     - pnpm prisma db seed
#   reset    - pnpm prisma migrate reset --force (DESTRUCTIVE, asks confirmation)

$ErrorActionPreference = "Stop"
$cmd = $args[0]

# Try to find PostgreSQL service (names vary by major version)
function Get-PgService {
    Get-Service -Name 'postgresql-x64-*' -ErrorAction SilentlyContinue | Select-Object -First 1
}

# Try to find psql/createdb in PATH first, fall back to Program Files
function Get-PgBin([string]$exe) {
    $c = Get-Command $exe -ErrorAction SilentlyContinue
    if ($c) { return $c.Source }
    $fallback = Get-ChildItem "C:\Program Files\PostgreSQL\*\bin\$exe.exe" -ErrorAction SilentlyContinue |
                Sort-Object FullName -Descending | Select-Object -First 1
    if ($fallback) { return $fallback.FullName }
    return $null
}

switch ($cmd) {
    "status" {
        $svc = Get-PgService
        if ($svc) {
            Write-Host ("Service: {0}  Status: {1}" -f $svc.Name, $svc.Status) -ForegroundColor Cyan
        } else {
            Write-Host "PostgreSQL service not found. Install via: winget install PostgreSQL.PostgreSQL.17" -ForegroundColor Yellow
        }
    }
    "createdb" {
        $bin = Get-PgBin "createdb"
        if (-not $bin) { Write-Host "createdb not found. Ensure PostgreSQL is installed." -ForegroundColor Red; exit 1 }
        Write-Host "Creating database 'sol_hub' (postgres password will be prompted)..."
        & $bin -U postgres -h localhost -p 5432 sol_hub
    }
    "psql" {
        $bin = Get-PgBin "psql"
        if (-not $bin) { Write-Host "psql not found. Ensure PostgreSQL is installed." -ForegroundColor Red; exit 1 }
        & $bin -U postgres -h localhost -p 5432 -d sol_hub
    }
    "migrate" { pnpm prisma migrate dev }
    "seed"    { pnpm prisma db seed }
    "reset"   {
        Write-Host "This will DROP and recreate the database. Type 'yes' to continue: " -NoNewline -ForegroundColor Yellow
        $ans = Read-Host
        if ($ans -eq "yes") {
            pnpm prisma migrate reset --force
        } else {
            Write-Host "Cancelled."
        }
    }
    default {
        Write-Host "usage: powershell -File scripts\db.ps1 {status|createdb|psql|migrate|seed|reset}"
        exit 2
    }
}
