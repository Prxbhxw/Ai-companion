param([switch]$Reminder, [switch]$ListVoices, [string]$VoiceName)

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
if ($ListVoices) {
    Add-Type -AssemblyName System.Speech
    $catalog = [System.Speech.Synthesis.SpeechSynthesizer]::new()
    try {
        $names = @($catalog.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
            [pscustomobject]@{ name = $_.VoiceInfo.Name; language = $_.VoiceInfo.Culture.DisplayName }
        })
        ConvertTo-Json -InputObject $names -Compress
    } finally {
        $catalog.Dispose()
    }
    return
}
$text = [Console]::In.ReadToEnd()
if ($Reminder) {
    $alarm = [System.Media.SoundPlayer]::new((Join-Path $PSScriptRoot 'assets\reminder-chime.wav'))
    try {
        $alarm.PlaySync()
    } catch {
        Write-Warning 'The reminder chime could not play.'
    } finally {
        $alarm.Dispose()
    }
}
Add-Type -AssemblyName System.Speech
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    if ($VoiceName -and @($voice.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Name -eq $VoiceName }).Count) {
        $voice.SelectVoice($VoiceName)
    }
    $voice.Speak($text)
} finally {
    $voice.Dispose()
}
