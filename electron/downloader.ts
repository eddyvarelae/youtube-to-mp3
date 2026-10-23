import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import { envWithPath } from './deps';

export type DownloadEvent =
  | { type: 'title'; title: string }
  | { type: 'progress'; downloadedBytes: number; totalBytes: number; bytesPerSecond: number; etaSec: number }
  | { type: 'converting' }
  | { type: 'file'; filePath: string };

export type DownloadResult = { code: number | null; signal: NodeJS.Signals | null; error: string | null };

export type DownloadHandle = { promise: Promise<DownloadResult>; cancel: () => void };

const TAG = 'yt2mp3:';

function num(s: string | undefined): number {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

// Same flags as yt2mp3.sh, plus machine-readable progress and the final file path on stdout.
export function buildArgs(url: string, outputDir: string, ffmpegPath: string): string[] {
  return [
    '--no-playlist',
    '--extract-audio',
    '--audio-format', 'mp3',
    '--audio-quality', '0',
    '--embed-thumbnail',
    '--add-metadata',
    '--no-overwrites',
    '--ffmpeg-location', path.dirname(ffmpegPath),
    '--output', path.join(outputDir, '%(title)s.%(ext)s'),
    '--no-simulate',
    '--no-quiet',
    '--newline',
    '--progress',
    '--print', `before_dl:${TAG}title\t%(title)s`,
    '--print', `after_move:${TAG}file\t%(filepath)s`,
    '--progress-template',
    `download:${TAG}progress\t%(progress.status)s\t%(progress.downloaded_bytes)s\t%(progress.total_bytes)s\t%(progress.total_bytes_estimate)s\t%(progress.speed)s\t%(progress.eta)s`,
    '--',
    url,
  ];
}

export function startDownload(opts: {
  ytdlpPath: string;
  ffmpegPath: string;
  url: string;
  outputDir: string;
  onEvent: (e: DownloadEvent) => void;
}): DownloadHandle {
  const child: ChildProcess = spawn(opts.ytdlpPath, buildArgs(opts.url, opts.outputDir, opts.ffmpegPath), {
    env: envWithPath(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdoutBuf = '';
  let stderrBuf = '';
  const errors: string[] = [];
  let cancelled = false;

  function handleLine(line: string) {
    if (line.startsWith(TAG)) {
      const [kind, ...rest] = line.slice(TAG.length).split('\t');
      if (kind === 'title') opts.onEvent({ type: 'title', title: rest.join('\t').trim() });
      else if (kind === 'file') opts.onEvent({ type: 'file', filePath: rest.join('\t').trim() });
      else if (kind === 'progress') {
        const [status, downloaded, total, estimate, speed, eta] = rest;
        if (status !== 'downloading') return;
        opts.onEvent({
          type: 'progress',
          downloadedBytes: num(downloaded),
          totalBytes: num(total) || num(estimate),
          bytesPerSecond: num(speed),
          etaSec: num(eta),
        });
      }
      return;
    }
    // Post-processor banners mark the switch from downloading to converting.
    if (/^\[(ExtractAudio|Metadata|EmbedThumbnail|ThumbnailsConvertor)\]/.test(line)) {
      opts.onEvent({ type: 'converting' });
    }
  }

  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => {
    stdoutBuf += chunk;
    let i: number;
    while ((i = stdoutBuf.indexOf('\n')) >= 0) {
      handleLine(stdoutBuf.slice(0, i).replace(/\r$/, ''));
      stdoutBuf = stdoutBuf.slice(i + 1);
    }
  });

  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => {
    stderrBuf += chunk;
    let i: number;
    while ((i = stderrBuf.indexOf('\n')) >= 0) {
      const line = stderrBuf.slice(0, i).trim();
      stderrBuf = stderrBuf.slice(i + 1);
      if (/^ERROR:/.test(line)) errors.push(line.replace(/^ERROR:\s*/, ''));
    }
  });

  const promise = new Promise<DownloadResult>((resolve) => {
    child.on('error', (err) => resolve({ code: null, signal: null, error: err.message }));
    child.on('close', (code, signal) => {
      if (stdoutBuf.trim()) handleLine(stdoutBuf.trim());
      if (/^ERROR:/.test(stderrBuf.trim())) errors.push(stderrBuf.trim().replace(/^ERROR:\s*/, ''));
      const error =
        cancelled ? null : code === 0 ? null : errors[errors.length - 1] ?? `yt-dlp exited with code ${code ?? signal}`;
      resolve({ code, signal, error });
    });
  });

  function cancel() {
    cancelled = true;
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 3000).unref();
  }

  return { promise, cancel };
}
