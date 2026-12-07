$ErrorActionPreference = 'Stop'
$processes = @(Get-Process | Where-Object { $_.ProcessName -match '^ollama' })
$ids = @($processes | ForEach-Object { $_.Id })
$workingSet = ($processes | Measure-Object -Property WorkingSet64 -Sum).Sum
$gpu = $null
$cpu = $null
try {
    $engines = Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine
    $samples = foreach ($engine in $engines) {
        if ($engine.Name -match '^pid_(\d+)_(.+)' -and $ids -contains [int]$Matches[1]) {
            [pscustomobject]@{ Engine = $Matches[2]; Usage = [double]$engine.UtilizationPercentage }
        }
    }
    $peak = ($samples | Group-Object -Property Engine | ForEach-Object {
        ($_.Group | Measure-Object -Property Usage -Sum).Sum
    } | Measure-Object -Maximum).Maximum
    $gpu = [Math]::Min(100, [Math]::Round([double]$peak, 1))
} catch {}
try {
    $usage = (Get-CimInstance -ClassName Win32_PerfFormattedData_PerfProc_Process |
        Where-Object { $ids -contains [int]$_.IDProcess } |
        Measure-Object -Property PercentProcessorTime -Sum).Sum
    $cpu = [Math]::Min(100, [Math]::Round([double]$usage / [Environment]::ProcessorCount, 1))
} catch {}
[pscustomobject]@{ gpu = $gpu; cpu = $cpu; ram = [double]$workingSet; processes = $ids.Count } | ConvertTo-Json -Compress
