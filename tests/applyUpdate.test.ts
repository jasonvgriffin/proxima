import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { downloadWarning, readyToUpdateCopy, renderDownloadConsent, renderUpdateReady } from '../src/ui/updateUi';

const require = createRequire(import.meta.url);
const {
  acceptPendingUpdate,
  buildApplyHelper,
  canApplyUpdate,
  clearPendingUpdate,
  fileMatches,
  readPendingUpdate,
  sanitizePending,
  spawnHelper,
  stagedVersionSuperseded,
  stripDevicePath,
  windowsLongPath,
  updateLogPath,
  writeHelper,
  writePendingUpdate,
} = require('../shared/applyUpdate.cjs') as {
  acceptPendingUpdate: (
    dir: string,
    currentVersion: string,
    updatesRoot: string,
  ) => { version: string; file: string } | null;
  buildApplyHelper: (plan: Record<string, unknown>) => string;
  canApplyUpdate: (pending: { confirmed?: boolean; applyOnQuit?: boolean; file?: string; sha256?: string } | null) => boolean;
  clearPendingUpdate: (dir: string) => void;
  fileMatches: (file: string, size: number, sha256: string) => boolean;
  readPendingUpdate: (dir: string) => { confirmed: boolean; version: string; applyOnQuit: boolean } | null;
  sanitizePending: (value: unknown) => { confirmed: boolean } | null;
  stagedVersionSuperseded: (pendingVersion: string, currentVersion: string) => boolean;
  spawnHelper: (script: string, spawnImpl: (file: string, args: string[], opts: { timeout?: number; encoding?: string; windowsHide?: boolean }) => { status?: number | null; stdout?: string; stderr?: string }) => { status?: number | null };
  stripDevicePath: (filePath: string) => string;
  windowsLongPath: (filePath: string) => string;
  updateLogPath: (script: string) => string;
  writeHelper: (plan: Record<string, unknown>) => string;
  writePendingUpdate: (dir: string, record: Record<string, unknown>) => { version: string };
};

function plan(mode: 'installed' | 'portable', version = '0.4.1') {
  const root = mkdtempSync(join(tmpdir(), 'proxima-update-'));
  return {
    pid: 4242,
    mode,
    version,
    installerPath: join(root, mode === 'portable' ? 'Proxima-Portable-0.4.1.exe' : 'Proxima-Setup-0.4.1.exe'),
    targetExe: join(root, 'Proxima.exe'),
    errorFile: join(root, 'update-error.json'),
    pendingFile: join(root, 'pending-update.json'),
    helperPath: join(root, 'updates', 'apply-update.ps1'),
  };
}

function argumentLine(script: string) {
  return script.split(/\r?\n/).find((line) => line.includes('-ArgumentList'));
}

describe('apply-update helper', () => {
  it('waits for the process, installs silently in place, and relaunches', () => {
    const script = buildApplyHelper(plan('installed'));
    expect(script).toContain('Wait-PidExit');
    expect(script).toContain('Test-PidAlive');
    expect(script).toContain('helper-start');
    expect(script).toContain('installer-start');
    expect(script).toContain('apply-update.log');
    expect(script).toContain('terminated:');
    expect(script).toContain('Wait-FileUnlocked');
    expect(script).toContain('Move-WithRetry');
    expect(script).toContain('single-instance lock');
    const launch = argumentLine(script);
    expect(launch).toContain("'/S'");
    expect(launch).toContain("'/currentuser'");
    expect(launch).not.toContain('delete-app-data');
    expect(launch).not.toContain('force-run');
    expect(launch).not.toContain('updated');
    expect(script).toContain('Do not pass --delete-app-data');
    expect(script).toContain('isUpdated');
    expect(script).toContain('The installer exited with code');
    expect(script).toContain('opened the previous version');
    expect(script).toContain('.old');
  });

  it('keeps a portable backup until the new exe is running', () => {
    const script = buildApplyHelper(plan('portable', '0.4.1-ci.5'));
    expect(script).toContain('portable');
    expect(script).toContain('.old');
    expect(script).toContain('The new portable build did not stay open.');
    const embedded = script.match(/@'\r?\n([\s\S]*?)\r?\n'@/)?.[1];
    expect(embedded).toBeTruthy();
    expect(JSON.parse(embedded as string).mode).toBe('portable');
    expect(JSON.parse(embedded as string).version).toBe('0.4.1-ci.5');
  });

  it('embeds hostile version text as data', () => {
    const version = "0.4.1'; Remove-Item C:\\Windows";
    expect(() => buildApplyHelper(plan('installed', version))).toThrow(/version/i);
    const tricky = '0.4.1-ci.9';
    const script = buildApplyHelper({ ...plan('installed', tricky), version: tricky });
    const embedded = JSON.parse(script.match(/@'\r?\n([\s\S]*?)\r?\n'@/)?.[1] ?? '{}') as { version: string };
    expect(embedded.version).toBe(tricky);
    expect(script).not.toContain('Remove-Item C:');
  });

  it('rejects a helper plan that is not ready to run', () => {
    expect(() => buildApplyHelper({ ...plan('installed'), pid: 0 })).toThrow(/process id/);
    expect(() => buildApplyHelper({ ...plan('installed'), mode: 'dev' })).toThrow(/mode/);
    expect(() => buildApplyHelper({ ...plan('installed'), installerPath: 'Proxima-Setup-0.4.1.exe' })).toThrow(/absolute/);
  });

  it('writes a UTF-8 helper and starts it outside this process', () => {
    const next = plan('installed');
    const file = writeHelper(next);
    const bytes = readFileSync(file);
    expect(bytes[0]).toBe(0xef);
    expect(bytes[1]).toBe(0xbb);
    expect(bytes[2]).toBe(0xbf);
    expect(readFileSync(file, 'utf8')).toContain('Wait-PidExit');
    const calls: { file: string; args: string[]; opts: { timeout?: number; encoding?: string; windowsHide?: boolean } }[] = [];
    let launchText = '';
    spawnHelper(file, (command, args, opts) => {
      calls.push({ file: command, args, opts });
      launchText = readFileSync(args.at(-1) as string, 'utf8');
      return { status: 0, stdout: '', stderr: '' };
    });
    expect(calls[0].file.replace(/\\/g, '/')).toMatch(/powershell\.exe$/);
    expect(calls[0].args).toContain('-WindowStyle');
    expect(calls[0].args).toContain('Hidden');
    expect(calls[0].args).toContain('-File');
    expect(calls[0].args).not.toContain('-WindowStyle Hidden');
    expect(calls[0].opts.timeout).toBe(30000);
    expect(calls[0].opts.encoding).toBe('utf8');
    expect(calls[0].opts.windowsHide).toBe(true);
    expect(launchText).toContain('Win32_Process');
    expect(launchText).toContain('Invoke-CimMethod');
    expect(launchText).toContain('-WindowStyle Hidden');
    expect(launchText).toContain('FreeConsole');
    expect(launchText).toContain('GetConsoleWindow');
    expect(launchText).toContain(windowsLongPath(file));
    expect(launchText).not.toContain('delete-app-data');
    expect(existsSync(calls[0].args.at(-1) as string)).toBe(false);
    const log = readFileSync(updateLogPath(file), 'utf8');
    expect(log).toContain('node launching helper');
    expect(log).toContain('launcher status 0');
    const launchFile = calls[0].args.at(-1) as string;
    expect(launchFile).toBe(windowsLongPath(launchFile));
    expect(launchFile.replace(/\\/g, '/')).toMatch(/apply-update-launch\.ps1$/);
  });

  it('strips the Windows device prefix so powershell.exe -File can open the helper', () => {
    expect(stripDevicePath('\\\\?\\C:\\Users\\runneradmin\\AppData\\Local\\Temp\\apply-update-launch.ps1')).toBe(
      'C:\\Users\\runneradmin\\AppData\\Local\\Temp\\apply-update-launch.ps1',
    );
    expect(stripDevicePath('\\\\?\\UNC\\server\\share\\apply-update-launch.ps1')).toBe('\\\\server\\share\\apply-update-launch.ps1');
    expect(stripDevicePath('C:\\Temp\\apply-update-launch.ps1')).toBe('C:\\Temp\\apply-update-launch.ps1');
  });
});

describe('apply helper releases the exe and hides its console', () => {
  it('waits out renderer and GPU children, then stops anything still holding the exe', () => {
    const script = buildApplyHelper(plan('installed', '0.6.0'));
    expect(script).toContain('FreeConsole');
    expect(script).toContain('GetConsoleWindow');
    expect(script).toContain('ShowWindow');
    expect(script).toContain('Get-TargetPids');
    expect(script).toContain('ExecutablePath');
    expect(script).toContain('renderer');
    expect(script).toContain('GPU');
    expect(script).toContain('Stop-LingeringTarget');
    expect(script).toContain('Stop-Process');
    expect(script).toContain('CloseMainWindow');
    const unlocks = script.split('Wait-FileUnlocked').length - 1;
    expect(unlocks).toBeGreaterThanOrEqual(2);
    const stopAt = script.indexOf('Stop-LingeringTarget');
    const failAt = script.indexOf('The app file stayed in use');
    expect(stopAt).toBeGreaterThan(-1);
    expect(failAt).toBeGreaterThan(stopAt);
  });
});

describe('a staged update already installed is discarded', () => {
  const sha = 'ab'.repeat(32);

  function stage(dir: string, file: string, version: string) {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, 'exe');
    writePendingUpdate(dir, {
      confirmed: true,
      applyOnQuit: true,
      mode: 'installed',
      version,
      file,
      sha256: sha,
      size: 3,
    });
  }

  it('treats the same version and any older version as already installed', () => {
    expect(stagedVersionSuperseded('0.5.0', '0.5.0')).toBe(true);
    expect(stagedVersionSuperseded('v0.4.1', '0.5.0')).toBe(true);
    expect(stagedVersionSuperseded('0.6.0', '0.5.0')).toBe(false);
    expect(stagedVersionSuperseded('0.6.0-ci.4', '0.5.0')).toBe(false);
    expect(stagedVersionSuperseded('not-a-version', '0.5.0')).toBe(false);
    expect(stagedVersionSuperseded('0.6.0-ci.1', '0.6.0')).toBe(true);
  });

  it('compares versions without the semver package, because the upgrade job has no node_modules', () => {
    const source = readFileSync(new URL('../shared/applyUpdate.cjs', import.meta.url), 'utf8');
    expect(source).not.toMatch(/require\(['"]semver['"]\)/);
  });

  it('clears the pending record and deletes the staged installer when that version is already running', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxima-stale-'));
    const updates = join(dir, 'updates');
    const file = join(updates, 'Proxima-Setup-0.5.0.exe');
    stage(dir, file, '0.5.0');
    expect(acceptPendingUpdate(dir, '0.5.0', updates)).toBeNull();
    expect(readPendingUpdate(dir)).toBeNull();
    expect(existsSync(file)).toBe(false);
  });

  it('discards a staged installer older than the running build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxima-older-'));
    const updates = join(dir, 'updates');
    const file = join(updates, 'Proxima-Setup-0.4.1.exe');
    stage(dir, file, '0.4.1');
    expect(acceptPendingUpdate(dir, '0.6.0', updates)).toBeNull();
    expect(existsSync(file)).toBe(false);
    expect(readPendingUpdate(dir)).toBeNull();
  });

  it('keeps a staged installer newer than the running build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxima-newer-'));
    const updates = join(dir, 'updates');
    const file = join(updates, 'Proxima-Setup-0.6.0.exe');
    stage(dir, file, '0.6.0');
    expect(acceptPendingUpdate(dir, '0.5.0', updates)?.version).toBe('0.6.0');
    expect(existsSync(file)).toBe(true);
    expect(readPendingUpdate(dir)?.version).toBe('0.6.0');
  });

  it('does not delete a file outside the updates folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxima-outside-'));
    const updates = join(dir, 'updates');
    const file = join(dir, 'Proxima-Setup-0.5.0.exe');
    stage(dir, file, '0.5.0');
    expect(acceptPendingUpdate(dir, '0.5.0', updates)).toBeNull();
    expect(existsSync(file)).toBe(true);
    expect(readPendingUpdate(dir)).toBeNull();
  });
});

describe('confirmed download is required before restart', () => {
  it('drops a pending update that was not confirmed', () => {
    expect(sanitizePending({ confirmed: false, mode: 'installed', version: '0.4.1', file: '/tmp/a.exe', sha256: 'ab'.repeat(32), size: 4 })).toBeNull();
    expect(canApplyUpdate(null)).toBe(false);
    expect(canApplyUpdate({ confirmed: true, file: '/tmp/a.exe' })).toBe(false);
  });

  it('stores a confirmed update and can clear it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'proxima-pending-'));
    const sha = 'cd'.repeat(32);
    const file = join(dir, 'Proxima-Setup-0.4.1.exe');
    writeFileSync(file, 'exe');
    const pending = writePendingUpdate(dir, {
      confirmed: true,
      applyOnQuit: true,
      mode: 'installed',
      version: '0.4.1',
      file,
      sha256: sha,
      size: 3,
    });
    expect(pending.version).toBe('0.4.1');
    expect(readPendingUpdate(dir)?.applyOnQuit).toBe(true);
    expect(canApplyUpdate(readPendingUpdate(dir))).toBe(true);
    expect(fileMatches(file, 3, sha)).toBe(false);
    clearPendingUpdate(dir);
    expect(readPendingUpdate(dir)).toBeNull();
    expect(() => writePendingUpdate(dir, { confirmed: false })).toThrow(/unconfirmed/);
  });
});

describe('update dialog copy', () => {
  it('warns before the download that the game will close and restart', () => {
    const warning = downloadWarning('0.4.1');
    expect(warning).toBe('Proxima will download version 0.4.1, save your game, then close and restart to finish the update.');
    const html = renderDownloadConsent({ version: '0.4.1', fileName: 'Proxima-Setup-0.4.1.exe', size: 2048 });
    expect(html).toContain(warning);
    expect(html).toContain('data-testid="download-warning"');
    expect(html).toContain('Proxima-Setup-0.4.1.exe');
    expect(html).not.toContain('did not run');
    expect(html).not.toContain('Downloads');
    expect(html).toContain('data-action="update-download-confirm"');
  });

  it('offers restart now or later once the file is ready', () => {
    const copy = readyToUpdateCopy('0.4.1');
    expect(copy).toBe('Ready to update — Proxima will save, close and restart into v0.4.1.');
    const html = renderUpdateReady('0.4.1');
    expect(html).toContain(copy);
    expect(html).toContain('Restart now');
    expect(html).toContain('Later');
    expect(html).toContain('data-action="update-restart"');
    expect(html).toContain('data-action="update-later"');
  });
});
