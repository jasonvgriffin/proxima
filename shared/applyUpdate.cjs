const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { isInsideDir } = require('./security.cjs');

const VERSION_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

function updatesDirectory(tempDir) {
  return path.join(tempDir, 'Proxima', 'updates');
}

function pendingUpdatePath(userData) {
  return path.join(userData, 'pending-update.json');
}

function updateErrorPath(userData) {
  return path.join(userData, 'update-error.json');
}

function readJson(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(text);
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

function sanitizePending(value) {
  if (!value || typeof value !== 'object') return null;
  if (value.confirmed !== true) return null;
  if (value.mode !== 'installed' && value.mode !== 'portable') return null;
  if (typeof value.version !== 'string' || !VERSION_RE.test(value.version)) return null;
  if (typeof value.file !== 'string' || !path.isAbsolute(value.file)) return null;
  if (typeof value.sha256 !== 'string' || !SHA256_RE.test(value.sha256)) return null;
  if (typeof value.size !== 'number' || !Number.isFinite(value.size) || value.size <= 0) return null;
  return {
    confirmed: true,
    applyOnQuit: value.applyOnQuit !== false,
    version: value.version,
    file: value.file,
    fileName: typeof value.fileName === 'string' && value.fileName ? value.fileName : path.basename(value.file),
    sha256: value.sha256.toLowerCase(),
    size: value.size,
    mode: value.mode,
  };
}

function readPendingUpdate(userData) {
  const file = pendingUpdatePath(userData);
  try {
    if (!fs.existsSync(file)) return null;
    return sanitizePending(readJson(file));
  } catch {
    return null;
  }
}

function writePendingUpdate(userData, record) {
  const pending = sanitizePending(record);
  if (!pending) throw new Error('Refusing to store an unconfirmed update.');
  writeJson(pendingUpdatePath(userData), pending);
  return pending;
}

function clearPendingUpdate(userData) {
  fs.rmSync(pendingUpdatePath(userData), { force: true });
}

/**
 * Compare two Proxima versions. Returns -1, 0, 1, or null when either side
 * is not a version. A prerelease is older than the same numbers with no
 * prerelease. This file is loaded by the upgrade job before npm ci, so it
 * cannot require the semver package.
 */
function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  return comparePrerelease(a.pre, b.pre);
}

function parseVersion(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i.exec(String(value).trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].split('.') : null,
  };
}

function comparePrerelease(left, right) {
  if (!left && !right) return 0;
  if (!left) return 1;
  if (!right) return -1;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] == null) return -1;
    if (right[index] == null) return 1;
    const leftNumber = /^\d+$/.test(left[index]);
    const rightNumber = /^\d+$/.test(right[index]);
    if (leftNumber && rightNumber) {
      const diff = Number(left[index]) - Number(right[index]);
      if (diff !== 0) return diff < 0 ? -1 : 1;
    } else if (leftNumber !== rightNumber) {
      return leftNumber ? -1 : 1;
    } else if (left[index] !== right[index]) {
      return left[index] < right[index] ? -1 : 1;
    }
  }
  return 0;
}

/** True when the staged installer is the running version, or older than it. */
function stagedVersionSuperseded(pendingVersion, currentVersion) {
  const compared = compareVersions(pendingVersion, currentVersion);
  return compared != null && compared <= 0;
}

/**
 * Return a pending update that is still newer than the running build.
 * A staged version that is already installed, or older, is dropped: the
 * pending record goes, and the installer file goes when it lives in the
 * updates folder.
 */
function acceptPendingUpdate(userData, currentVersion, updatesRoot) {
  const pending = readPendingUpdate(userData);
  if (!pending) return null;
  if (!stagedVersionSuperseded(pending.version, currentVersion)) return pending;
  clearPendingUpdate(userData);
  if (pending.file && updatesRoot && isInsideDir(pending.file, updatesRoot)) {
    fs.rmSync(pending.file, { force: true });
  }
  return null;
}

function readUpdateError(userData) {
  const file = updateErrorPath(userData);
  try {
    if (!fs.existsSync(file)) return null;
    const parsed = readJson(file);
    if (!parsed || typeof parsed.message !== 'string') return null;
    const message = parsed.message.trim();
    return message || null;
  } catch {
    return null;
  }
}

function clearUpdateError(userData) {
  fs.rmSync(updateErrorPath(userData), { force: true });
}

function fileMatches(file, expectedSize, expectedSha256) {
  if (!file || !fs.existsSync(file)) return false;
  const stat = fs.statSync(file);
  if (!stat.isFile()) return false;
  if (expectedSize && stat.size !== expectedSize) return false;
  if (!expectedSha256) return stat.size > 0;
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  return digest.toLowerCase() === String(expectedSha256).toLowerCase();
}

function assertSafePath(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${label}.`);
  if (!path.isAbsolute(value)) throw new Error(`${label} must be an absolute path.`);
  if (/[\r\n\0]/.test(value)) throw new Error(`${label} contains a line break.`);
  return value;
}

function normalizePlan(plan) {
  const pid = Number(plan && plan.pid);
  if (!Number.isInteger(pid) || pid <= 0) throw new Error('Update helper needs a process id.');
  const mode = plan && plan.mode;
  if (mode !== 'installed' && mode !== 'portable') throw new Error('Update helper mode must be installed or portable.');
  const version = plan && plan.version;
  if (typeof version !== 'string' || !VERSION_RE.test(version)) throw new Error('Update helper needs a version.');
  const normalized = {
    pid,
    mode,
    version,
    installerPath: assertSafePath(plan.installerPath, 'installer'),
    targetExe: assertSafePath(plan.targetExe, 'target'),
    errorFile: assertSafePath(plan.errorFile, 'error file'),
    pendingFile: assertSafePath(plan.pendingFile, 'pending file'),
    helperPath: assertSafePath(plan.helperPath, 'helper'),
  };
  const json = JSON.stringify(normalized);
  if (json.includes('\n') || json.includes("'@")) throw new Error('Update plan cannot be embedded.');
  return { normalized, json };
}

function buildApplyHelper(plan) {
  const { json } = normalizePlan(plan);
  const lines = [
    '# Proxima apply-update helper. Spawned detached, then the app quits.',
    '# Installed updates run the NSIS setup with /S and /currentuser only.',
    '# Do not pass --delete-app-data. Do not pass --force-run.',
    '# Assisted silent installs start the app only when --force-run is set,',
    '# and that finish-page path also passes --updated into the new process.',
    '# This helper starts the exe itself after a zero exit so a failed setup',
    '# can open the previous exe. The setup still passes --updated to the',
    '# previous uninstaller on its own, which keeps the isUpdated guards',
    '# around saves, settings, and HKCU\\Software\\Proxima.',
    "$ErrorActionPreference = 'Stop'",
    'function Write-UpdateLog([string]$Message) {',
    '  $dir = Split-Path -Parent $PSCommandPath',
    "  $log = Join-Path $dir 'apply-update.log'",
    "  $line = (Get-Date).ToString('o') + ' ' + $Message + [Environment]::NewLine",
    '  [System.IO.File]::AppendAllText($log, $line)',
    '}',
    '',
    'function Write-UpdateError([string]$Message) {',
    '  $dir = Split-Path -Parent $plan.errorFile',
    '  if ($dir) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }',
    "  $json = @{ message = $Message; version = [string]$plan.version } | ConvertTo-Json -Compress",
    '  [System.IO.File]::WriteAllText($plan.errorFile, $json)',
    '}',
    '',
    'function Remove-PlanFile([string]$PathName) {',
    '  if ($PathName -and (Test-Path -LiteralPath $PathName)) {',
    '    Remove-Item -LiteralPath $PathName -Force -ErrorAction SilentlyContinue',
    '  }',
    '}',
    '',
    'function Clear-Helper([bool]$Committed) {',
    '  Set-Location -LiteralPath $env:TEMP',
    '  if ($Committed) {',
    '    Remove-PlanFile $plan.installerPath',
    '    Remove-PlanFile $plan.pendingFile',
    "    Remove-PlanFile (Join-Path (Split-Path -Parent $PSCommandPath) 'apply-update.log')",
    "    Remove-PlanFile (Join-Path (Split-Path -Parent $PSCommandPath) 'apply-update-launch.ps1')",
    '  }',
    '  $folder = Split-Path -Parent $PSCommandPath',
    '  Remove-PlanFile $PSCommandPath',
    '  if ($Committed -and $folder -and (Test-Path -LiteralPath $folder)) {',
    '    $left = @(Get-ChildItem -LiteralPath $folder -Force -ErrorAction SilentlyContinue)',
    '    if ($left.Count -eq 0) {',
    '      Remove-Item -LiteralPath $folder -Force -ErrorAction SilentlyContinue',
    '      $parent = Split-Path -Parent $folder',
    '      if ($parent -and (Test-Path -LiteralPath $parent)) {',
    '        $parentLeft = @(Get-ChildItem -LiteralPath $parent -Force -ErrorAction SilentlyContinue)',
    '        if ($parentLeft.Count -eq 0) { Remove-Item -LiteralPath $parent -Force -ErrorAction SilentlyContinue }',
    '      }',
    '    }',
    '  }',
    '}',
    '',
    'function Close-UpdateConsole {',
    '  try {',
    "    if (-not ('ProximaUpdate.NativeConsole' -as [type])) {",
    "      Add-Type -Namespace ProximaUpdate -Name NativeConsole -UsingNamespace System.Runtime.InteropServices -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern bool FreeConsole(); [DllImport(\"kernel32.dll\")] public static extern IntPtr GetConsoleWindow(); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);'",
    '    }',
    '    $console = [ProximaUpdate.NativeConsole]::GetConsoleWindow()',
    '    if ($console -ne [IntPtr]::Zero) { [void][ProximaUpdate.NativeConsole]::ShowWindow($console, 0) }',
    '    [void][ProximaUpdate.NativeConsole]::FreeConsole()',
    '  } catch {',
    '    try { Write-UpdateLog ("console-hide " + $_.Exception.Message) } catch {}',
    '  }',
    '}',
    '',
    'function Get-TargetPids([string]$Exe) {',
    '  $ids = New-Object System.Collections.Generic.List[int]',
    '  $imageName = [System.IO.Path]::GetFileName($Exe)',
    '  if (-not $imageName) { return @() }',
    "  $filter = \"Name = '\" + $imageName.Replace(\"'\", \"''\") + \"'\"",
    '  try {',
    '    $rows = @(Get-CimInstance Win32_Process -Filter $filter -ErrorAction Stop)',
    '  } catch {',
    '    return @()',
    '  }',
    '  foreach ($row in $rows) {',
    '    $image = [string]$row.ExecutablePath',
    '    if ($image -and [string]::Equals($image, $Exe, [System.StringComparison]::OrdinalIgnoreCase)) {',
    '      $ids.Add([int]$row.ProcessId)',
    '    }',
    '  }',
    '  return @($ids)',
    '}',
    '',
    'function Wait-TargetClear([string]$Exe, [int]$TimeoutSec) {',
    '  $deadline = (Get-Date).AddSeconds($TimeoutSec)',
    '  while ((Get-Date) -lt $deadline) {',
    '    $ids = @(Get-TargetPids $Exe)',
    '    if ($ids.Count -eq 0) { return $true }',
    '    Write-UpdateLog ("waiting for lingering pid " + ($ids -join ","))',
    '    Start-Sleep -Milliseconds 400',
    '  }',
    '  return $false',
    '}',
    '',
    'function Stop-LingeringTarget([string]$Exe) {',
    '  $ids = @(Get-TargetPids $Exe)',
    '  foreach ($procId in $ids) {',
    '    Write-UpdateLog "closing lingering pid $procId"',
    '    try {',
    '      $proc = Get-Process -Id $procId -ErrorAction Stop',
    '      [void]$proc.CloseMainWindow()',
    '    } catch {}',
    '  }',
    '  Start-Sleep -Milliseconds 700',
    '  $ids = @(Get-TargetPids $Exe)',
    '  foreach ($procId in $ids) {',
    '    Write-UpdateLog "stopping lingering pid $procId"',
    '    try { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue } catch {}',
    '  }',
    '}',
    '',
    'function Test-PidAlive([int]$ProcessId) {',
    '  try {',
    '    return $null -ne (Get-Process -Id $ProcessId -ErrorAction Stop)',
    '  } catch {',
    '    return $false',
    '  }',
    '}',
    '',
    'function Wait-PidExit([int]$ProcessId, [int]$TimeoutSec) {',
    '  $deadline = (Get-Date).AddSeconds($TimeoutSec)',
    '  $nextLog = Get-Date',
    '  while ((Get-Date) -lt $deadline) {',
    '    if (-not (Test-PidAlive $ProcessId)) { return $true }',
    '    if ((Get-Date) -ge $nextLog) {',
    '      Write-UpdateLog "waiting for pid $ProcessId"',
    '      $nextLog = (Get-Date).AddSeconds(10)',
    '    }',
    '    Start-Sleep -Milliseconds 400',
    '  }',
    '  return $false',
    '}',
    '',
    'function Test-FileUnlocked([string]$PathName) {',
    '  if (-not (Test-Path -LiteralPath $PathName)) { return $true }',
    '  try {',
    "    $stream = [System.IO.File]::Open($PathName, 'Open', 'ReadWrite', 'None')",
    '    $stream.Close()',
    '    return $true',
    '  } catch {',
    '    return $false',
    '  }',
    '}',
    '',
    'function Wait-FileUnlocked([string]$PathName, [int]$TimeoutSec) {',
    '  $deadline = (Get-Date).AddSeconds($TimeoutSec)',
    '  while ((Get-Date) -lt $deadline) {',
    '    if (Test-FileUnlocked $PathName) { return $true }',
    '    Start-Sleep -Milliseconds 400',
    '  }',
    '  return $false',
    '}',
    '',
    'function Test-ExeRunning([string]$Exe) {',
    '  $name = [System.IO.Path]::GetFileNameWithoutExtension($Exe)',
    '  try {',
    '    $procs = @(Get-Process -Name $name -ErrorAction Stop)',
    '  } catch {',
    '    return $false',
    '  }',
    '  if ($procs.Count -eq 0) { return $false }',
    '  foreach ($proc in $procs) {',
    '    try {',
    '      if ($proc.Path -and [string]::Equals($proc.Path, $Exe, [System.StringComparison]::OrdinalIgnoreCase)) { return $true }',
    '    } catch {}',
    '  }',
    '  # Path can be blank briefly. The old process has already exited, so this name is the relaunch.',
    '  return $true',
    '}',
    '',
    'function Wait-ExeRunning([string]$Exe, [int]$TimeoutSec) {',
    '  $deadline = (Get-Date).AddSeconds($TimeoutSec)',
    '  while ((Get-Date) -lt $deadline) {',
    '    if (Test-ExeRunning $Exe) { return $true }',
    '    Start-Sleep -Milliseconds 400',
    '  }',
    '  return $false',
    '}',
    '',
    'function Start-Target([string]$Exe) {',
    '  if (-not (Test-Path -LiteralPath $Exe)) { throw "Proxima.exe is missing." }',
    '  Start-Process -FilePath $Exe | Out-Null',
    '}',
    '',
    'function Move-WithRetry([string]$From, [string]$To) {',
    '  for ($attempt = 1; $attempt -le 20; $attempt++) {',
    '    try {',
    '      Move-Item -LiteralPath $From -Destination $To -Force',
    '      return',
    '    } catch {',
    '      if ($attempt -ge 20) { throw }',
    '      Start-Sleep -Milliseconds 500',
    '    }',
    '  }',
    '}',
    '',
    'trap {',
    '  Write-UpdateLog ("terminated: " + $_.Exception.Message)',
    '  try { Write-UpdateError ([string]$_.Exception.Message) } catch {',
    '    Write-UpdateLog ("could not write update error: " + $_.Exception.Message)',
    '  }',
    '  exit 1',
    '}',
    'Close-UpdateConsole',
    "Write-UpdateLog 'helper-start'",
    "$plan = @'",
    json,
    "'@ | ConvertFrom-Json",
    'Write-UpdateLog "loaded plan pid=$($plan.pid) mode=$($plan.mode) version=$($plan.version)"',
    '',
    'if (-not (Wait-PidExit ([int]$plan.pid) 180)) {',
    '  Write-UpdateLog "pid $($plan.pid) did not exit"',
    '  Write-UpdateError "Proxima did not close, so the update to $($plan.version) did not start."',
    '  try { Start-Target $plan.targetExe } catch {}',
    '  Clear-Helper $false',
    '  exit 1',
    '}',
    '',
    '# The single-instance lock drops once the main process is gone. A renderer,',
    '# GPU, or utility child can still have Proxima.exe mapped after that.',
    '# Wait for those, then close and stop whatever is still holding the file,',
    '# and only then try the installer.',
    'Write-UpdateLog "pid $($plan.pid) has exited"',
    'Start-Sleep -Seconds 1',
    'if (-not (Wait-TargetClear $plan.targetExe 12)) {',
    '  Write-UpdateLog "lingering electron children still hold $($plan.targetExe)"',
    '  Stop-LingeringTarget $plan.targetExe',
    '  [void](Wait-TargetClear $plan.targetExe 8)',
    '}',
    'if (-not (Wait-FileUnlocked $plan.targetExe 15)) {',
    '  Write-UpdateLog "target still locked, retrying after stopping holders"',
    '  Stop-LingeringTarget $plan.targetExe',
    '  [void](Wait-TargetClear $plan.targetExe 8)',
    '}',
    'if (-not (Wait-FileUnlocked $plan.targetExe 20)) {',
    '  Write-UpdateLog "target stayed locked: $($plan.targetExe)"',
    '  Write-UpdateError "The app file stayed in use, so the update to $($plan.version) did not start."',
    '  try { Start-Target $plan.targetExe } catch {}',
    '  Clear-Helper $false',
    '  exit 1',
    '}',
    '',
    'Write-UpdateLog "target unlocked"',
    'if ($plan.mode -eq \'portable\') {',
    '  Write-UpdateLog "portable-start"',
    '  $backup = "$($plan.targetExe).old"',
    '  $staged = "$($plan.targetExe).new"',
    '  try {',
    '    Copy-Item -LiteralPath $plan.installerPath -Destination $staged -Force',
    '    Move-WithRetry $plan.targetExe $backup',
    '    try {',
    '      Move-WithRetry $staged $plan.targetExe',
    '    } catch {',
    '      if ((Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $plan.targetExe)) {',
    '        Move-Item -LiteralPath $backup -Destination $plan.targetExe -Force',
    '      }',
    '      throw',
    '    }',
    '    Start-Target $plan.targetExe',
    '    if (-not (Wait-ExeRunning $plan.targetExe 20)) { throw "The new portable build did not stay open." }',
    '    Remove-PlanFile $backup',
    '    Remove-PlanFile $plan.errorFile',
    '    Clear-Helper $true',
    '    exit 0',
    '  } catch {',
    '    if ((Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $plan.targetExe)) {',
    '      Move-Item -LiteralPath $backup -Destination $plan.targetExe -Force -ErrorAction SilentlyContinue',
    '    }',
    '    Remove-PlanFile $staged',
    '    Write-UpdateError $_.Exception.Message',
    '    try { Start-Target $plan.targetExe } catch {}',
    '    Clear-Helper $false',
    '    exit 1',
    '  }',
    '}',
    '',
    '$exitCode = 1',
    'for ($attempt = 1; $attempt -le 3; $attempt++) {',
    '  if (-not (Wait-FileUnlocked $plan.targetExe 20)) { Start-Sleep -Seconds 1 }',
    '  Write-UpdateLog "installer-start attempt=$attempt $($plan.installerPath)"',
    "  $proc = Start-Process -FilePath $plan.installerPath -ArgumentList '/S','/currentuser' -WindowStyle Hidden -Wait -PassThru",
    '  $exitCode = $proc.ExitCode',
    '  Write-UpdateLog "installer-exit attempt=$attempt code=$exitCode"',
    '  if ($exitCode -eq 0) { break }',
    '  Start-Sleep -Seconds 2',
    '}',
    'if ($null -eq $exitCode) { $exitCode = 1 }',
    'if ($exitCode -ne 0) {',
    '  Write-UpdateError "The installer exited with code $exitCode, so Proxima opened the previous version."',
    '  try { Start-Target $plan.targetExe } catch {}',
    '  Clear-Helper $false',
    '  exit $exitCode',
    '}',
    '',
    'try { Start-Target $plan.targetExe } catch {',
    '  Write-UpdateError $_.Exception.Message',
    '  Clear-Helper $true',
    '  exit 1',
    '}',
    'if (-not (Wait-ExeRunning $plan.targetExe 20)) {',
    '  Write-UpdateError "The new version did not stay open."',
    '  Clear-Helper $true',
    '  exit 1',
    '}',
    'Remove-PlanFile $plan.errorFile',
    'Clear-Helper $true',
    'exit 0',
  ];
  return `${lines.join('\r\n')}\r\n`;
}

function writeHelper(plan) {
  const script = buildApplyHelper(plan);
  fs.mkdirSync(path.dirname(plan.helperPath), { recursive: true });
  fs.writeFileSync(plan.helperPath, `\uFEFF${script}`, 'utf8');
  return plan.helperPath;
}

function updateLogPath(helperPath) {
  return path.join(path.dirname(helperPath), 'apply-update.log');
}

function launchScriptPath(helperPath) {
  return path.join(path.dirname(helperPath), 'apply-update-launch.ps1');
}

/** Drop the \\?\ prefix GetFinalPathNameByHandle adds. PowerShell -File does not open that form. */
function stripDevicePath(filePath) {
  if (filePath.startsWith('\\\\?\\UNC\\')) return `\\\\${filePath.slice(8)}`;
  if (filePath.startsWith('\\\\?\\')) return filePath.slice(4);
  return filePath;
}

/**
 * Windows CI sets TEMP to an 8.3 path such as C:\\Users\\RUNNER~1\\AppData\\Local\\Temp.
 * powershell.exe -File refuses that path when 8.3 names are disabled. The long path is the same folder.
 */
function windowsLongPath(filePath) {
  if (process.platform !== 'win32') return filePath;
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  try {
    fs.mkdirSync(dir, { recursive: true });
    return path.join(stripDevicePath(fs.realpathSync.native(dir)), base);
  } catch {
    return filePath;
  }
}

function powershellPath() {
  const root = process.env.SystemRoot || process.env.SYSTEMROOT;
  if (!root) return 'powershell.exe';
  return path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

function appendUpdateLog(logPath, message) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\r\n`);
}

function helperCommand(scriptPath) {
  return {
    file: powershellPath(),
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
  };
}

function buildLaunchScript(scriptPath, logPath) {
  return [
    "$ErrorActionPreference = 'Stop'",
    '$helper = @\'',
    scriptPath,
    '\'@',
    '$log = @\'',
    logPath,
    '\'@',
    'function Write-LaunchLog([string]$Message) {',
    "  $line = (Get-Date).ToString('o') + ' ' + $Message + [Environment]::NewLine",
    '  [System.IO.File]::AppendAllText($log, $line)',
    '}',
    'try {',
    "  if (-not ('ProximaUpdate.NativeConsole' -as [type])) {",
    "    Add-Type -Namespace ProximaUpdate -Name NativeConsole -UsingNamespace System.Runtime.InteropServices -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern bool FreeConsole(); [DllImport(\"kernel32.dll\")] public static extern IntPtr GetConsoleWindow(); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);'",
    '  }',
    '  $console = [ProximaUpdate.NativeConsole]::GetConsoleWindow()',
    '  if ($console -ne [IntPtr]::Zero) { [void][ProximaUpdate.NativeConsole]::ShowWindow($console, 0) }',
    '  [void][ProximaUpdate.NativeConsole]::FreeConsole()',
    '} catch {}',
    "Write-LaunchLog 'launcher-start'",
    '$tokens = $null',
    '$parseErrors = $null',
    '[void][System.Management.Automation.Language.Parser]::ParseFile($helper, [ref]$tokens, [ref]$parseErrors)',
    'if ($parseErrors -and $parseErrors.Count -gt 0) {',
    "  Write-LaunchLog ('parse-error ' + (($parseErrors | ForEach-Object { $_.ToString() }) -join ' | '))",
    '  exit 1',
    '}',
    "$powershellExe = Join-Path $env:SystemRoot 'System32\\WindowsPowerShell\\v1.0\\powershell.exe'",
    "$command = '\"' + $powershellExe + '\" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"' + $helper + '\"'",
    "Write-LaunchLog ('wmi-command ' + $command)",
    '$created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $command }',
    "if (-not $created) { Write-LaunchLog 'wmi-create-no-result'; exit 1 }",
    "Write-LaunchLog ('wmi-create-return ' + $created.ReturnValue + ' pid ' + $created.ProcessId)",
    'exit ([int]$created.ReturnValue)',
    '',
  ].join('\r\n');
}

function spawnHelper(scriptPath, spawnImpl = spawnSync) {
  if (typeof scriptPath !== 'string' || /["']/.test(scriptPath)) {
    throw new Error('Helper path cannot contain a quote.');
  }
  const resolvedScript = windowsLongPath(scriptPath);
  const logPath = updateLogPath(resolvedScript);
  const launchPath = launchScriptPath(resolvedScript);
  fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
  fs.writeFileSync(launchPath, `\uFEFF${buildLaunchScript(resolvedScript, logPath)}`, 'utf8');
  appendUpdateLog(logPath, `node launching helper for ${resolvedScript}`);
  let result;
  try {
    result = spawnImpl(powershellPath(), [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-WindowStyle',
      'Hidden',
      '-File',
      launchPath,
    ], { timeout: 30000, encoding: 'utf8', windowsHide: true });
  } catch (error) {
    appendUpdateLog(logPath, `node launch failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
  const status = result && typeof result.status === 'number' ? result.status : 1;
  const stdout = result && result.stdout ? String(result.stdout).trim() : '';
  const stderr = result && result.stderr ? String(result.stderr).trim() : '';
  const errorText = result && result.error ? String(result.error.message || result.error) : '';
  if (stdout) appendUpdateLog(logPath, `launcher stdout ${stdout}`);
  if (stderr) appendUpdateLog(logPath, `launcher stderr ${stderr}`);
  if (errorText) appendUpdateLog(logPath, `launcher error ${errorText}`);
  appendUpdateLog(logPath, `launcher status ${status}`);
  if (status === 0) fs.rmSync(launchPath, { force: true });
  if (status !== 0) {
    throw new Error(`Could not start the update helper (exit ${status}). ${stderr || errorText || stdout}`.trim());
  }
  return result;
}

function canApplyUpdate(pending) {
  return Boolean(pending && pending.confirmed === true && pending.applyOnQuit !== false && pending.file && pending.sha256);
}

module.exports = {
  VERSION_RE,
  updatesDirectory,
  pendingUpdatePath,
  updateErrorPath,
  sanitizePending,
  readPendingUpdate,
  writePendingUpdate,
  clearPendingUpdate,
  stagedVersionSuperseded,
  acceptPendingUpdate,
  readUpdateError,
  clearUpdateError,
  fileMatches,
  normalizePlan,
  buildApplyHelper,
  writeHelper,
  updateLogPath,
  launchScriptPath,
  stripDevicePath,
  windowsLongPath,
  buildLaunchScript,
  helperCommand,
  spawnHelper,
  canApplyUpdate,
};
