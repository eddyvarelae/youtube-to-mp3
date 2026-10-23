import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type Manager = 'brew' | 'pipx' | 'standalone';
export type ToolStatus = {
  found: boolean;
  path: string | null;
  version: string | null;
  manager: Manager | null;
};
export type Deps = { ytdlp: ToolStatus; ffmpeg: ToolStatus; brew: string | null; checkedAt: number };
export type ToolAction = { ok: boolean; log: string };

// A packaged .app launches with a minimal PATH, so look where Homebrew and pipx put binaries.
const HOME = os.homedir();
export const BIN_DIRS = [
  '/opt/homebrew/bin',
  '/usr/local/bin',
  path.join(HOME, '.local', 'bin'),
  '/opt/homebrew/opt/yt-dlp/bin',
];

export function toolPath(): string {
  const seen = new Set<string>();
  return [...BIN_DIRS, ...(process.env.PATH ?? '').split(':')]
    .filter((d) => d && !seen.has(d) && seen.add(d))
    .join(':');
}

export function envWithPath(): NodeJS.ProcessEnv {
  return { ...process.env, PATH: toolPath() };
}

function isExecutable(p: string): boolean {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

export function findTool(name: string): string | null {
  for (const dir of toolPath().split(':')) {
    const p = path.join(dir, name);
    if (isExecutable(p)) return p;
  }
  return null;
}

function managerOf(p: string): Manager {
  let real = p;
  try {
    real = fs.realpathSync(p);
  } catch {
    /* keep the symlink path */
  }
  if (real.includes('/Cellar/') || real.includes('/homebrew/')) return 'brew';
  if (real.includes('/pipx/')) return 'pipx';
  return 'standalone';
}

async function versionOf(
  p: string,
  args: string[],
  pick: (out: string) => string | null,
): Promise<string | null> {
  try {
    const { stdout } = await run(p, args, { env: envWithPath(), timeout: 15000 });
    return pick(stdout);
  } catch {
    return null;
  }
}

export async function checkDeps(): Promise<Deps> {
  const ytdlp = findTool('yt-dlp');
  const ffmpeg = findTool('ffmpeg');
  const [yv, fv] = await Promise.all([
    ytdlp ? versionOf(ytdlp, ['--version'], (o) => o.trim().split('\n')[0] || null) : null,
    ffmpeg ? versionOf(ffmpeg, ['-version'], (o) => o.match(/ffmpeg version (\S+)/)?.[1] ?? null) : null,
  ]);
  return {
    ytdlp: { found: !!ytdlp, path: ytdlp, version: yv, manager: ytdlp ? managerOf(ytdlp) : null },
    ffmpeg: { found: !!ffmpeg, path: ffmpeg, version: fv, manager: ffmpeg ? managerOf(ffmpeg) : null },
    brew: findTool('brew'),
    checkedAt: Date.now(),
  };
}

async function runSteps(steps: Array<[string, string[]]>): Promise<ToolAction> {
  let log = '';
  for (const [cmd, args] of steps) {
    log += `$ ${path.basename(cmd)} ${args.join(' ')}\n`;
    try {
      const { stdout, stderr } = await run(cmd, args, {
        env: envWithPath(),
        timeout: 15 * 60 * 1000,
        maxBuffer: 16 * 1024 * 1024,
      });
      log += `${stdout}${stderr}`;
    } catch (e: any) {
      log += `${e?.stdout ?? ''}${e?.stderr ?? ''}\n${e?.message ?? e}`;
      return { ok: false, log: log.trim() };
    }
  }
  return { ok: true, log: log.trim() };
}

// Same recipe as `yt2mp3.sh update`: upgrade yt-dlp with whatever installed it, then clear its cache.
export async function updateYtdlp(deps: Deps): Promise<ToolAction> {
  const y = deps.ytdlp;
  if (!y.found || !y.path) return installYtdlp(deps);
  const steps: Array<[string, string[]]> = [];
  if (y.manager === 'brew' && deps.brew) {
    steps.push([deps.brew, ['upgrade', 'yt-dlp']]);
  } else if (y.manager === 'pipx') {
    const pipx = findTool('pipx');
    if (!pipx) return { ok: false, log: 'yt-dlp was installed with pipx, but pipx is not on PATH.' };
    steps.push([pipx, ['upgrade', 'yt-dlp']]);
  } else {
    steps.push([y.path, ['-U']]);
  }
  steps.push([y.path, ['--rm-cache-dir']]);
  return runSteps(steps);
}

export async function installYtdlp(deps: Deps): Promise<ToolAction> {
  if (!deps.brew) {
    return {
      ok: false,
      log: 'Homebrew was not found. Install it from https://brew.sh, then run: brew install yt-dlp',
    };
  }
  return runSteps([[deps.brew, ['install', 'yt-dlp']]]);
}
