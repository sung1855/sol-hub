# watch-team-split.ps1 - Open Windows Terminal with 6 split panes tailing each agent log.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\watch-team-split.ps1
# Layout:
#   +----------------+----------------+
#   | orchestrator   | designer       |
#   +----------------+----------------+
#   | frontend       | tester         |
#   +----------------+----------------+
#   | backend        | security       |
#   +----------------+----------------+
# NOTE: ASCII-only source.

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$logsDir  = Join-Path $repoRoot "logs"

if (-not (Test-Path $logsDir)) {
    New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
}

$agents = @("orchestrator","frontend","backend","designer","tester","security")
$colorMap = @{
    "orchestrator" = "Cyan"
    "frontend"     = "Green"
    "backend"      = "Yellow"
    "designer"     = "Magenta"
    "tester"       = "Blue"
    "security"     = "Red"
}

# Pre-create empty log files so Get-Content -Wait can attach
foreach ($a in $agents) {
    $p = Join-Path $logsDir "$a.log"
    if (-not (Test-Path $p)) { New-Item -ItemType File -Path $p -Force | Out-Null }
}

# Build the tail command for one pane (header + colored tail)
function Make-TailCmd([string]$agent) {
    $color = $colorMap[$agent]
    $logPath = Join-Path $logsDir "$agent.log"
    return "Write-Host '== $agent ==' -ForegroundColor $color; Get-Content -LiteralPath '$logPath' -Wait -Tail 30 | ForEach-Object { Write-Host `$_ -ForegroundColor $color }"
}

# Check that Windows Terminal is installed
if (-not (Get-Command wt -ErrorAction SilentlyContinue)) {
    Write-Host "[watch-team-split] Windows Terminal (wt) not found in PATH." -ForegroundColor Red
    Write-Host "Alternative: powershell -File scripts\watch-team.ps1 (single-window combined view)"
    exit 1
}

# Build wt args: 2 columns x 3 rows layout
$wtArgs = @(
    "new-tab", "--title", "orchestrator", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "orchestrator"),
    ";",
    "split-pane", "-H", "--title", "designer", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "designer"),
    ";",
    "move-focus", "left",
    ";",
    "split-pane", "-V", "--title", "frontend", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "frontend"),
    ";",
    "split-pane", "-V", "--title", "backend", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "backend"),
    ";",
    "move-focus", "right",
    ";",
    "split-pane", "-V", "--title", "tester", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "tester"),
    ";",
    "split-pane", "-V", "--title", "security", "-d", $repoRoot,
        "powershell", "-NoProfile", "-NoExit", "-Command", (Make-TailCmd "security")
)

Start-Process wt -ArgumentList $wtArgs
Write-Host "[watch-team-split] Opened Windows Terminal with 6 panes." -ForegroundColor Green
Write-Host "Ctrl+C in a pane stops that tail; closing the window stops all." -ForegroundColor DarkGray
