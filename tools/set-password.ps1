# Sets the dashboard password on GitHub. You see what you type, and type it twice, so typos are caught.
# Run:  powershell -ExecutionPolicy Bypass -File "C:\Slime content\slime-dashboard\tools\set-password.ps1"
# After changing it, the history/ files made with the old password must be deleted (see README).
$repo = 'nonfcxddddd/slime-rebirth-dashboard'
$p = (Read-Host 'New dashboard password (you will see it as you type)').Trim()
if ($p.Length -lt 12) { Write-Host 'Too short: use at least 12 characters. Nothing was changed.' -ForegroundColor Yellow; exit 1 }
$again = (Read-Host 'Type it once more to confirm').Trim()
if ($again -ne $p) { Write-Host 'The two entries do not match. Nothing was changed.' -ForegroundColor Yellow; exit 1 }
gh secret set DASHBOARD_PASSWORD --repo $repo --body $p
if ($LASTEXITCODE -ne 0) { Write-Host 'GitHub did not accept it. Run: gh auth login' -ForegroundColor Red; exit 1 }
Write-Host ''
Write-Host "Saved. Your dashboard password is:  $p" -ForegroundColor Green
Write-Host 'Write it down somewhere safe now (a note on your phone or a password manager).'
