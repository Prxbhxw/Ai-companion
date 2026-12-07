param([switch]$Check)

$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class CompanionCursor {
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern IntPtr LoadCursorFromFile(string path);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool SetSystemCursor(IntPtr cursor, uint id);
    [DllImport("user32.dll")]
    public static extern bool DestroyCursor(IntPtr cursor);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    public static extern bool SystemParametersInfo(uint action, uint value, IntPtr data, uint flags);
}
'@

$characters = @('kitten', 'rabbit', 'fox', 'dragon')
function Load-CharacterCursor([string]$Character) {
    $file = Join-Path $PSScriptRoot "assets\characters\$Character-cursor.cur"
    return [CompanionCursor]::LoadCursorFromFile($file)
}
if ($Check) {
    foreach ($character in $characters) {
        $cursor = Load-CharacterCursor $character
        if ($cursor -eq [IntPtr]::Zero) { throw "Windows could not load the $character cursor." }
        $null = [CompanionCursor]::DestroyCursor($cursor)
    }
    [Console]::WriteLine('All character cursors loaded.')
    return
}

$changed = $false
try {
    while ($null -ne ($character = [Console]::ReadLine())) {
        if ($character -notin $characters) {
            [Console]::WriteLine('ERROR')
            continue
        }
        $cursor = Load-CharacterCursor $character
        if ($cursor -eq [IntPtr]::Zero) {
            [Console]::WriteLine('ERROR')
            continue
        }
        if ([CompanionCursor]::SetSystemCursor($cursor, 32512)) {
            $changed = $true
            [Console]::WriteLine('OK')
        } else {
            [Console]::WriteLine('ERROR')
        }
    }
} finally {
    if ($changed -and -not [CompanionCursor]::SystemParametersInfo(0x0057, 0, [IntPtr]::Zero, 0)) {
        exit 1
    }
}
