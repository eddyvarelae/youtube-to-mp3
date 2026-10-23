export type Manager = 'brew' | 'pipx' | 'standalone';

export type ToolStatus = {
  found: boolean;
  path: string | null;
  version: string | null;
  manager: Manager | null;
};

export type Deps = { ytdlp: ToolStatus; ffmpeg: ToolStatus; brew: string | null; checkedAt: number };

export type Settings = { version: 1; outputDir: string };

export type JobPhase =
  | 'queued'
  | 'fetching'
  | 'downloading'
  | 'converting'
  | 'done'
  | 'failed'
  | 'cancelled';

export type Job = {
  id: string;
  url: string;
  title: string | null;
  phase: JobPhase;
  outputDir: string;
  downloadedBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  etaSec: number;
  filePath: string | null;
  fileBytes: number | null;
  error: string | null;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
};

export type AppState = { settings: Settings; deps: Deps; jobs: Job[]; toolBusy: boolean };

export type ToolAction = { ok: boolean; log: string };

export const ACTIVE_PHASES: JobPhase[] = ['queued', 'fetching', 'downloading', 'converting'];

export function isActive(job: Job): boolean {
  return ACTIVE_PHASES.includes(job.phase);
}

declare global {
  interface Window {
    api: {
      getState: () => Promise<AppState>;
      chooseOutputDir: () => Promise<Settings>;
      enqueue: (url: string) => Promise<Job[]>;
      cancelJob: (id: string) => Promise<Job[]>;
      removeJob: (id: string) => Promise<Job[]>;
      clearFinished: () => Promise<Job[]>;
      revealFile: (absPath: string) => Promise<void>;
      openFolder: (absPath: string) => Promise<void>;
      readClipboard: () => Promise<string>;
      checkDeps: () => Promise<Deps>;
      updateYtdlp: () => Promise<ToolAction>;
      installYtdlp: () => Promise<ToolAction>;
      onState: (cb: (s: AppState) => void) => () => void;
    };
  }
}
