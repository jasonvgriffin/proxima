import { APP_VERSION } from '../version';

export interface UpdateSettings {
  updateCheck: boolean;
  updatePromptSeen: boolean;
  skippedVersion: string | null;
}

export interface UpdateNotice {
  status: 'available';
  version: string;
  notes: string;
  url: string;
}

export type UpdateCheckResult =
  | UpdateNotice
  | { status: 'disabled' | 'offline' | 'error' | 'rate-limited' | 'current' | 'skipped' | 'prerelease' };

export interface DownloadOffer {
  fileName: string;
  size: number;
  version: string;
  sha256: boolean;
}

export interface UpdateState {
  error: string | null;
  pending: { version: string } | null;
}

export interface ApplyUpdateResult {
  ok: boolean;
  message?: string;
}

export interface DownloadProgress {
  received: number;
  total: number;
  percent: number;
}

export interface DownloadResult {
  ok: boolean;
  version?: string;
  verifiedSha256?: boolean;
  message?: string;
}

export interface PlatformClient {
  kind: 'desktop' | 'browser';
  getVersion(): Promise<string>;
  reportError(message: string): Promise<void>;
  getSettings(): Promise<UpdateSettings>;
  setUpdateCheck(enabled: boolean): Promise<void>;
  answerUpdatePrompt(enable: boolean): Promise<void>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  openReleasePage(url: string): Promise<boolean>;
  prepareDownload(): Promise<DownloadOffer | null>;
  cancelDownload(): Promise<void>;
  downloadUpdate(): Promise<DownloadResult>;
  readUpdateState(): Promise<UpdateState>;
  clearUpdateError(): Promise<void>;
  clearPendingUpdate(): Promise<void>;
  flushSettings(): Promise<void>;
  applyUpdate(): Promise<ApplyUpdateResult>;
  releaseQuit(): Promise<void>;
  skipVersion(version: string): Promise<void>;
  onDownloadProgress(callback: (progress: DownloadProgress) => void): () => void;
  onQuitAndApply(callback: () => void): () => void;
  onFriendlyError(callback: (message: string) => void): () => void;
  writeLog(level: 'info' | 'error', message: string): Promise<void>;
  prepareReport(summary: string): Promise<{ githubUrl: string; mailto: string; savedAt: string }>;
  openReport(url: string): Promise<boolean>;
}

class BrowserPlatform implements PlatformClient {
  kind = 'browser' as const;
  private updateCheck = false;
  private lines: string[] = [];

  async getVersion() {
    return APP_VERSION;
  }

  async reportError(message: string) {
    console.error(message);
  }

  async getSettings(): Promise<UpdateSettings> {
    return { updateCheck: this.updateCheck, updatePromptSeen: true, skippedVersion: null };
  }

  async setUpdateCheck(enabled: boolean) {
    this.updateCheck = enabled;
  }

  async answerUpdatePrompt(enable: boolean) {
    this.updateCheck = enable;
  }

  async checkForUpdates(): Promise<UpdateCheckResult> {
    return { status: 'disabled' };
  }

  async openReleasePage() {
    return false;
  }

  async prepareDownload() {
    return null;
  }

  async cancelDownload() {}

  async downloadUpdate(): Promise<DownloadResult> {
    return { ok: false, message: 'Downloads run in the desktop app.' };
  }

  async readUpdateState(): Promise<UpdateState> {
    return { error: null, pending: null };
  }

  async clearUpdateError() {}

  async clearPendingUpdate() {}

  async flushSettings() {}

  async applyUpdate(): Promise<ApplyUpdateResult> {
    return { ok: false, message: 'Updates restart from the desktop app.' };
  }

  async releaseQuit() {}

  async skipVersion() {}

  onDownloadProgress() {
    return () => {};
  }

  onQuitAndApply() {
    return () => {};
  }

  onFriendlyError() {
    return () => {};
  }

  async writeLog(level: 'info' | 'error', message: string) {
    this.lines.push(`${new Date().toISOString()} ${level} ${message}`);
    if (this.lines.length > 200) this.lines.shift();
  }

  async prepareReport(summary: string) {
    const { githubIssueUrl, mailto: mailtoUrl } = reportUrls(summary);
    const text = [...this.lines, summary].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = 'proxima-report.txt';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(href), 1500);
    return { githubUrl: githubIssueUrl, mailto: mailtoUrl, savedAt: 'proxima-report.txt (downloaded)' };
  }

  async openReport(url: string) {
    if (!url.startsWith('mailto:?') && !url.startsWith('https://github.com/jasonvgriffin/proxima/issues/new')) return false;
    window.open(url, '_blank', 'noopener');
    return true;
  }
}

function reportUrls(summary: string): { githubIssueUrl: string; mailto: string } {
  const version = APP_VERSION;
  const title = `Proxima ${version} report`;
  const body = `Attach the report from this computer. Proxima does not upload it.\n\n${summary}`;
  return {
    githubIssueUrl: `https://github.com/jasonvgriffin/proxima/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`,
    mailto: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`,
  };
}

class DesktopPlatform implements PlatformClient {
  kind = 'desktop' as const;

  constructor(private bridge: NonNullable<Window['proxima']>) {}

  getVersion() {
    return this.bridge.getVersion();
  }

  async reportError(message: string) {
    try {
      await this.bridge.reportError(message);
    } catch {
      // Logging must not raise another error.
    }
  }

  getSettings() {
    return this.bridge.getSettings();
  }

  async setUpdateCheck(enabled: boolean) {
    await this.bridge.setUpdateCheck(enabled);
  }

  async answerUpdatePrompt(enable: boolean) {
    await this.bridge.answerUpdatePrompt(enable);
  }

  checkForUpdates(): Promise<UpdateCheckResult> {
    return this.bridge.checkForUpdates() as Promise<UpdateCheckResult>;
  }

  openReleasePage(url: string) {
    return this.bridge.openReleasePage(url);
  }

  prepareDownload() {
    return this.bridge.prepareDownload();
  }

  async cancelDownload() {
    await this.bridge.cancelDownload();
  }

  downloadUpdate() {
    return this.bridge.downloadUpdate();
  }

  readUpdateState() {
    return this.bridge.readUpdateState();
  }

  async clearUpdateError() {
    await this.bridge.clearUpdateError();
  }

  async clearPendingUpdate() {
    await this.bridge.clearPendingUpdate();
  }

  async flushSettings() {
    await this.bridge.flushSettings();
  }

  applyUpdate() {
    return this.bridge.applyUpdate();
  }

  async releaseQuit() {
    await this.bridge.releaseQuit();
  }

  async skipVersion(version: string) {
    await this.bridge.skipVersion(version);
  }

  onDownloadProgress(callback: (progress: DownloadProgress) => void) {
    return this.bridge.onDownloadProgress(callback);
  }

  onQuitAndApply(callback: () => void) {
    return this.bridge.onQuitAndApply(callback);
  }

  onFriendlyError(callback: (message: string) => void) {
    return this.bridge.onFriendlyError(callback);
  }

  writeLog(level: 'info' | 'error', message: string) {
    return this.bridge.writeLog(level, message);
  }

  prepareReport(summary: string) {
    return this.bridge.prepareReport(summary);
  }

  openReport(url: string) {
    return this.bridge.openReport(url);
  }
}

export function createPlatform(): PlatformClient {
  if (typeof window !== 'undefined' && window.proxima?.isDesktop) return new DesktopPlatform(window.proxima);
  return new BrowserPlatform();
}
