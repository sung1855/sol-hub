# log-event.ps1 - Claude Code hook handler: record team events.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/hooks/log-event.ps1 <EventName>
# Reads hook JSON payload from stdin, appends to logs/team.jsonl and logs/<agent>.log.
# Always exits 0 so hook failures never block the team.
# NOTE: ASCII-only to stay compatible with PowerShell 5.1 default file encoding on Korean Windows.

$ErrorActionPreference = "SilentlyContinue"

try {
    # Repo root = two levels above this script (scripts/hooks -> sol-hub)
    $repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
    $logsDir  = Join-Path $repoRoot "logs"
    if (-not (Test-Path $logsDir)) {
        New-Item -ItemType Directory -Path $logsDir -Force | Out-Null
    }

    # Event name is the first argument
    $eventName = if ($args.Count -ge 1 -and $args[0]) { $args[0] } else { "Unknown" }

    # Read hook JSON payload from stdin
    $stdin = [Console]::In.ReadToEnd()

    $timestamp = Get-Date -Format "yyyy-MM-ddTHH:mm:ss.fffK"

    # Try to extract agent/task fields from the payload
    $agent   = "system"
    $summary = ""
    $payload = $null
    if ($stdin -and $stdin.Trim().StartsWith("{")) {
        try { $payload = $stdin | ConvertFrom-Json -ErrorAction Stop } catch { $payload = $null }
    }

    if ($payload) {
        foreach ($field in "teammate_name","agent_name","agent","teammate","name") {
            if ($payload.$field) { $agent = [string]$payload.$field; break }
        }

        # Event-specific summary (regex patterns in single quotes to avoid $-interpolation)
        switch -Regex ($eventName) {
            '^Task' {
                if ($payload.task_title) { $summary = $payload.task_title }
                elseif ($payload.title)  { $summary = $payload.title }
                elseif ($payload.task)   { $summary = ($payload.task | Out-String).Trim() }
            }
            '^PostToolUse$' {
                $tool = $payload.tool_name
                $inputPreview = ''
                if ($payload.tool_input) {
                    $inputPreview = ($payload.tool_input | ConvertTo-Json -Compress -Depth 3)
                    if ($inputPreview.Length -gt 140) { $inputPreview = $inputPreview.Substring(0,140) + '...' }
                }
                $summary = ('{0} {1}' -f $tool, $inputPreview)
            }
            '^Notification$' {
                if ($payload.message) { $summary = $payload.message }
            }
            '^TeammateIdle$' {
                $summary = 'idle'
            }
            default {
                if ($payload.message) { $summary = $payload.message }
            }
        }
    }

    if (-not $summary) {
        $preview = $stdin.Trim()
        if ($preview.Length -gt 160) { $preview = $preview.Substring(0,160) + '...' }
        $summary = $preview
    }

    # Append structured record to team.jsonl
    $record = [ordered]@{
        ts      = $timestamp
        event   = $eventName
        agent   = $agent
        summary = $summary
        raw     = $stdin
    }
    $jsonl = ($record | ConvertTo-Json -Depth 6 -Compress)
    Add-Content -Path (Join-Path $logsDir "team.jsonl") -Value $jsonl -Encoding utf8

    # Append readable summary to per-agent log
    $safeAgent = ($agent -replace '[^a-zA-Z0-9_\-]','_')
    if (-not $safeAgent) { $safeAgent = "system" }
    $readable = "[$timestamp] [$eventName] $summary"
    Add-Content -Path (Join-Path $logsDir ("{0}.log" -f $safeAgent)) -Value $readable -Encoding utf8

} catch {
    # Swallow errors so hook failure never blocks team work
}

exit 0
