# watch-team.ps1 - Single-window real-time team log viewer.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\watch-team.ps1
# Tails logs/team.jsonl and prints each event with per-agent color.
# NOTE: ASCII-only source to stay safe under PowerShell 5.1 default file encoding.

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$jsonlLog = Join-Path $repoRoot "logs\team.jsonl"

# Ensure the log file exists so Get-Content -Wait has something to tail
if (-not (Test-Path $jsonlLog)) {
    New-Item -ItemType Directory -Path (Split-Path $jsonlLog) -Force | Out-Null
    New-Item -ItemType File -Path $jsonlLog -Force | Out-Null
}

# Per-agent color map
$agentColor = @{
    "orchestrator" = "Cyan"
    "frontend"     = "Green"
    "backend"      = "Yellow"
    "designer"     = "Magenta"
    "tester"       = "Blue"
    "security"     = "Red"
    "system"       = "DarkGray"
}

Write-Host ""
Write-Host "==== sol-hub team activity monitor ====" -ForegroundColor White
Write-Host ("log file: {0}" -f $jsonlLog) -ForegroundColor DarkGray
Write-Host "Ctrl+C to quit" -ForegroundColor DarkGray
Write-Host ""

# Show last 20 lines then stream new ones
Get-Content $jsonlLog -Wait -Tail 20 | ForEach-Object {
    $line = $_
    if (-not $line) { return }

    try {
        $rec   = $line | ConvertFrom-Json -ErrorAction Stop
        $ts    = $rec.ts
        $event = $rec.event
        $agent = $rec.agent
        $sum   = $rec.summary

        $color = $agentColor[$agent]
        if (-not $color) { $color = "White" }

        # Show only HH:mm:ss part of the timestamp
        $short = "?"
        if ($ts -match "T(\d{2}:\d{2}:\d{2})") { $short = $Matches[1] }

        $agentPad = ($agent.PadRight(12)).Substring(0,12)
        $evtPad   = (("[{0}]" -f $event).PadRight(16))

        Write-Host ("{0}  {1}  {2}  " -f $short, $agentPad, $evtPad) -NoNewline -ForegroundColor $color
        Write-Host $sum
    } catch {
        # Fallback: print the raw line if JSON parsing fails
        Write-Host $line -ForegroundColor DarkGray
    }
}
