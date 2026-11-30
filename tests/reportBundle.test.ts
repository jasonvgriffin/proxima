import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { buildReport, isAllowedReportUrl } = require('../shared/reportBundle.cjs') as {
  buildReport: (opts: {
    version: string;
    summary: string;
    logDir: string;
    crashDir: string;
    outFile: string;
  }) => { zipPath: string; githubUrl: string; mailto: string };
  isAllowedReportUrl: (url: string) => boolean;
};

describe('local report bundle', () => {
  it('zips the log and a crash dump and only opens GitHub or email', () => {
    const root = mkdtempSync(join(tmpdir(), 'proxima-report-'));
    const logDir = join(root, 'logs');
    const crashDir = join(root, 'crashes');
    execFileSync('mkdir', ['-p', logDir, crashDir]);
    writeFileSync(join(logDir, 'proxima.log'), 'v0.5.0 seed=7\n');
    writeFileSync(join(crashDir, 'crash.dmp'), 'dump');
    const outFile = join(root, 'report.zip');
    const report = buildReport({
      version: '0.5.0',
      summary: 'seed=7',
      logDir,
      crashDir,
      outFile,
    });
    expect(report.zipPath).toBe(outFile);
    expect(report.githubUrl.startsWith('https://github.com/jasonvgriffin/proxima/issues/new?')).toBe(true);
    expect(report.mailto.startsWith('mailto:?')).toBe(true);
    expect(isAllowedReportUrl(report.githubUrl)).toBe(true);
    expect(isAllowedReportUrl(report.mailto)).toBe(true);
    expect(isAllowedReportUrl('https://sentry.io/proxima')).toBe(false);
    expect(isAllowedReportUrl('https://github.com/other/proxima/issues/new')).toBe(false);
    const listing = execFileSync('unzip', ['-l', outFile], { encoding: 'utf8' });
    expect(listing).toContain('logs/proxima.log');
    expect(listing).toContain('crashes/crash.dmp');
    expect(listing).toContain('summary.txt');
    const main = readFileSync('electron/main.cjs', 'utf8');
    expect(main).toContain('uploadToServer: false');
    expect(main).toContain('crashDumps');
    expect(main.toLowerCase()).not.toContain('sentry');
    expect(main.toLowerCase()).not.toContain('bugsplat');
  });
});
