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

export const ACTIVE_PHASES: JobPhase[] = ['queued', 'fetching', 'downloading', 'converting'];

export function isActive(job: Job): boolean {
  return ACTIVE_PHASES.includes(job.phase);
}
