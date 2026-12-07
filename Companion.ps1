param([switch]$SmokeTest)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase

$reader = [System.Xml.XmlReader]::Create((Join-Path $PSScriptRoot 'Companion.xaml'))
try { $window = [Windows.Markup.XamlReader]::Load($reader) }
finally { $reader.Dispose() }

$ui = @{}
foreach ($name in 'Pin','Avatar','AvatarPlaceholder','CompanionName','Status','Navigation','TaskTab','ReminderTab','QuickTask','QuickReminder','QuickList','Send','Message','Messages','ChatScroll','TaskTitle','AddTask','DeleteTask','Tasks','EmptyTasks','ReminderTitle','ReminderTime','AddReminder','DeleteReminder','Reminders','EmptyReminders') {
    $ui[$name] = $window.FindName($name)
    if ($null -eq $ui[$name]) { throw "Missing UI control: $name" }
}

$dataDirectory = Join-Path $env:LOCALAPPDATA 'PersonalDesktopCompanion'
if ($SmokeTest) { $dataDirectory = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()) }
$stateFile = Join-Path $dataDirectory 'state.json'
$state = @{ tasks = @(); reminders = @(); messages = @() }
if (Test-Path -LiteralPath $stateFile) {
    $saved = Get-Content -LiteralPath $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($key in @($state.Keys)) {
        if ($null -ne $saved.$key) { $state[$key] = @($saved.$key) }
    }
}

$profilePath = Join-Path $PSScriptRoot 'character.json'
$character = Get-Content -LiteralPath $profilePath -Raw -Encoding UTF8 | ConvertFrom-Json
$ui.CompanionName.Text = $character.name
if ($character.artwork) {
    $artwork = Join-Path $PSScriptRoot $character.artwork
    if (Test-Path -LiteralPath $artwork -PathType Leaf) {
        $ui.Avatar.Source = [Windows.Media.Imaging.BitmapImage]::new([uri]$artwork)
        $ui.AvatarPlaceholder.Visibility = 'Collapsed'
    }
}

function Save-State {
    [IO.Directory]::CreateDirectory($dataDirectory) | Out-Null
    $temporary = "$stateFile.tmp"
    [IO.File]::WriteAllText($temporary, (ConvertTo-Json -InputObject $state -Depth 6))
    if ([IO.File]::Exists($stateFile)) {
        [IO.File]::Replace($temporary, $stateFile, [NullString]::Value)
    }
    else { [IO.File]::Move($temporary, $stateFile) }
}

function Show-Message($speaker, $body) {
    $line = [Windows.Controls.TextBlock]::new()
    $line.TextWrapping = 'Wrap'
    $line.Foreground = [Windows.Media.Brushes]::White
    $label = [Windows.Documents.Run]::new($speaker)
    $label.FontWeight = 'SemiBold'
    $line.Inlines.Add($label)
    $line.Inlines.Add([Windows.Documents.LineBreak]::new())
    $line.Inlines.Add([Windows.Documents.Run]::new($body))

    $bubble = [Windows.Controls.Border]::new()
    $bubble.CornerRadius = '10'
    $bubble.Padding = '11,8'
    $bubble.Margin = '0,0,24,7'
    $color = '#29263C'
    if ($speaker -eq 'You') {
        $bubble.HorizontalAlignment = 'Right'
        $bubble.Margin = '24,0,0,7'
        $color = '#41315B'
    }
    $bubble.Background = [Windows.Media.BrushConverter]::new().ConvertFromString($color)
    $bubble.Child = $line
    $ui.Messages.Children.Add($bubble) | Out-Null
    $ui.ChatScroll.ScrollToEnd()
}

function Refresh-Lists {
    $ui.Tasks.Items.Clear()
    foreach ($task in $state.tasks) {
        $check = [Windows.Controls.CheckBox]::new()
        $check.Content = $task.title
        $check.Foreground = [Windows.Media.Brushes]::White
        $check.IsChecked = $task.done
        $check.Tag = $task
        $check.Padding = '4'
        $check.Add_Click({
            param($sender, $eventArgs)
            $sender.Tag.done = [bool]$sender.IsChecked
            Save-State
        })
        $ui.Tasks.Items.Add($check) | Out-Null
    }
    $ui.Reminders.Items.Clear()
    foreach ($reminder in ($state.reminders | Sort-Object due)) {
        $item = [Windows.Controls.ListBoxItem]::new()
        $item.Tag = $reminder
        $suffix = if ($reminder.delivered) { ' [shown]' } else { '' }
        $item.Content = "$($reminder.due)  $($reminder.title)$suffix"
        $ui.Reminders.Items.Add($item) | Out-Null
    }
    $ui.EmptyTasks.Visibility = if ($state.tasks.Count) { 'Collapsed' } else { 'Visible' }
    $ui.EmptyReminders.Visibility = if ($state.reminders.Count) { 'Collapsed' } else { 'Visible' }
}

function Add-Task([string]$title) {
    if ([string]::IsNullOrWhiteSpace($title)) { return 'Enter a task title.' }
    $state.tasks += [pscustomobject]@{ id = [guid]::NewGuid().ToString(); title = $title.Trim(); done = $false }
    Save-State
    Refresh-Lists
    return "Added task: $($title.Trim())"
}

function Add-Reminder([string]$title, [string]$time) {
    if ([string]::IsNullOrWhiteSpace($title)) { return 'Enter a reminder title.' }
    $parsed = [datetime]::MinValue
    if (-not [datetime]::TryParseExact($time.Trim(), 'yyyy-MM-dd HH:mm', [cultureinfo]::InvariantCulture, 'None', [ref]$parsed)) {
        return 'Use YYYY-MM-DD HH:mm for the reminder time.'
    }
    if ($parsed -le [datetime]::Now) { return 'Choose a time in the future.' }
    $state.reminders += [pscustomobject]@{ id = [guid]::NewGuid().ToString(); title = $title.Trim(); due = $time.Trim(); delivered = $false }
    Save-State
    Refresh-Lists
    return "Reminder set for $($time.Trim()): $($title.Trim())"
}

function Get-Reply([string]$message) {
    switch -Regex ($message) {
        '^add task\s+(.+)$' { return (Add-Task $Matches[1]) }
        '^remind me\s+(.+)\s+at\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2})$' { return (Add-Reminder $Matches[1] $Matches[2]) }
        '^list tasks$' {
            $pending = @($state.tasks | Where-Object { -not $_.done } | ForEach-Object { "- $($_.title)" })
            if ($pending.Count) { return ($pending -join "`n") }
            return 'You have no open tasks.'
        }
        default { return $character.help }
    }
}

function Submit-Chat([string]$command) {
    $body = if ($command) { $command } else { $ui.Message.Text.Trim() }
    if (!$body) { return }
    $reply = Get-Reply $body
    $state.messages += [pscustomobject]@{ speaker = 'You'; body = $body }
    $state.messages += [pscustomobject]@{ speaker = 'Companion'; body = $reply }
    Save-State
    Show-Message 'You' $body
    Show-Message $character.name $reply
    if (!$command) { $ui.Message.Clear() }
}

function Submit-Task {
    $ui.Status.Text = Add-Task $ui.TaskTitle.Text
    if ($ui.Status.Text.StartsWith('Added task:')) { $ui.TaskTitle.Clear() }
}

function Submit-Reminder {
    $ui.Status.Text = Add-Reminder $ui.ReminderTitle.Text $ui.ReminderTime.Text
    if ($ui.Status.Text.StartsWith('Reminder set')) { $ui.ReminderTitle.Clear() }
}

function Get-DueReminders([datetime]$now) {
    $minute = $now.ToString('yyyy-MM-dd HH:mm', [cultureinfo]::InvariantCulture)
    $state.reminders | Where-Object { !$_.delivered -and $_.due -le $minute }
}

function Show-DueReminders {
    $due = @(Get-DueReminders ([datetime]::Now))
    if (!$due.Count) { return }
    $timer.Stop()
    try {
        $alert = ($due | ForEach-Object { $_.title }) -join "`n"
        [Windows.MessageBox]::Show($window, $alert, 'Reminders', 'OK', 'Information') | Out-Null
        foreach ($reminder in $due) { $reminder.delivered = $true }
        Save-State
        Refresh-Lists
    } finally {
        if ($window.IsVisible) { $timer.Start() }
    }
}

Refresh-Lists
$ui.ReminderTime.Text = [datetime]::Now.AddHours(1).ToString('yyyy-MM-dd HH:mm', [cultureinfo]::InvariantCulture)
Show-Message $character.name $character.greeting
foreach ($entry in $state.messages) {
    $speaker = if ($entry.speaker -eq 'You') { 'You' } else { $character.name }
    Show-Message $speaker $entry.body
}

$ui.Pin.Add_Click({ $window.Topmost = [bool]$ui.Pin.IsChecked })
$ui.Navigation.Add_SelectionChanged({
    if ($_.Source -eq $ui.Navigation) { $ui.Status.Text = '' }
})
$ui.QuickTask.Add_Click({
    $ui.Navigation.SelectedItem = $ui.TaskTab
    $ui.TaskTitle.Focus() | Out-Null
})
$ui.QuickReminder.Add_Click({
    $ui.Navigation.SelectedItem = $ui.ReminderTab
    $ui.ReminderTitle.Focus() | Out-Null
})
$ui.QuickList.Add_Click({ Submit-Chat 'list tasks' })
$ui.Send.Add_Click({ Submit-Chat })
$ui.Message.Add_KeyDown({ if ($_.Key -eq 'Enter') { Submit-Chat; $_.Handled = $true } })
$ui.AddTask.Add_Click({ Submit-Task })
$ui.TaskTitle.Add_KeyDown({ if ($_.Key -eq 'Enter') { Submit-Task; $_.Handled = $true } })
$ui.AddReminder.Add_Click({ Submit-Reminder })
$ui.ReminderTime.Add_KeyDown({ if ($_.Key -eq 'Enter') { Submit-Reminder; $_.Handled = $true } })
$ui.DeleteTask.Add_Click({
    $selected = $ui.Tasks.SelectedItem
    if ($null -eq $selected) { $ui.Status.Text = 'Select a task to delete.'; return }
    $state.tasks = @($state.tasks | Where-Object id -ne $selected.Tag.id)
    Save-State
    Refresh-Lists
    $ui.Status.Text = 'Task deleted.'
})
$ui.DeleteReminder.Add_Click({
    $selected = $ui.Reminders.SelectedItem
    if ($null -eq $selected) { $ui.Status.Text = 'Select a reminder to delete.'; return }
    $state.reminders = @($state.reminders | Where-Object id -ne $selected.Tag.id)
    Save-State
    Refresh-Lists
    $ui.Status.Text = 'Reminder deleted.'
})

if ($SmokeTest) {
    try {
        $ui.Message.Text = 'add task Verify the companion'
        Submit-Chat
        if ($ui.Tasks.Items.Count -ne 1 -or (Get-Reply 'list tasks') -notmatch 'Verify the companion') { throw 'Task was not listed.' }
        $due = [datetime]::Now.AddHours(1)
        $null = Get-Reply ('remind me Stretch at ' + $due.ToString('yyyy-MM-dd HH:mm', [cultureinfo]::InvariantCulture))
        if ($ui.Reminders.Items.Count -ne 1 -or @(Get-DueReminders ([datetime]::Now)).Count -ne 0 -or @(Get-DueReminders $due).Count -ne 1) { throw 'Reminder scheduling failed.' }
        $snapshot = Get-Content -LiteralPath $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($snapshot.tasks.Count -ne 1 -or $snapshot.reminders.Count -ne 1 -or $snapshot.messages.Count -ne 2) { throw 'State was not persisted.' }
        if (!$window.Topmost) { throw 'Always-on-top default was disabled.' }
        $ui.Pin.IsChecked = $false
        $ui.Pin.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        if ($window.Topmost) { throw 'Always-on-top toggle did not respond.' }
        $taskCheck = $ui.Tasks.Items[0]
        $taskCheck.IsChecked = $true
        $taskCheck.RaiseEvent([Windows.RoutedEventArgs]::new([Windows.Controls.Primitives.ButtonBase]::ClickEvent))
        if ((Get-Reply 'list tasks') -ne 'You have no open tasks.') { throw 'Task completion did not respond.' }
        $click = [Windows.Controls.Primitives.ButtonBase]::ClickEvent
        $ui.QuickTask.RaiseEvent([Windows.RoutedEventArgs]::new($click))
        if ($ui.Navigation.SelectedItem -ne $ui.TaskTab) { throw 'Task shortcut did not navigate.' }
        $ui.QuickReminder.RaiseEvent([Windows.RoutedEventArgs]::new($click))
        if ($ui.Navigation.SelectedItem -ne $ui.ReminderTab) { throw 'Reminder shortcut did not navigate.' }
        $ui.Navigation.SelectedIndex = 0
        $ui.Message.Text = 'Unsent draft'
        $ui.QuickList.RaiseEvent([Windows.RoutedEventArgs]::new($click))
        if ($ui.Message.Text -ne 'Unsent draft' -or $state.messages[-1].body -ne 'You have no open tasks.') { throw 'List shortcut did not preserve the chat draft.' }
        'Smoke test passed.'
    } finally {
        if ([IO.File]::Exists($stateFile)) { [IO.File]::Delete($stateFile) }
        if ([IO.File]::Exists("$stateFile.tmp")) { [IO.File]::Delete("$stateFile.tmp") }
        if ([IO.Directory]::Exists($dataDirectory)) { [IO.Directory]::Delete($dataDirectory) }
    }
    return
}

$timer = [Windows.Threading.DispatcherTimer]::new()
$timer.Interval = [timespan]::FromSeconds(2)
$timer.Add_Tick({ Show-DueReminders })
$window.Add_Closed({ $timer.Stop() })
$area = [Windows.SystemParameters]::WorkArea
$window.Height = [Math]::Min($window.Height, $area.Height)
$window.Left = [Math]::Max($area.Left, $area.Right - $window.Width - 16)
$window.Top = [Math]::Max($area.Top, $area.Bottom - $window.Height - 16)
$timer.Start()
$null = $window.ShowDialog()
