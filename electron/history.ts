import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';
import type { Job } from './jobs';

export type HistoryFile = { version: 1; items: Job[] };

const MAX_ITEMS = 200;

function filePath(): string {
  return path.join(app.getPath('userData'), 'history.json');
}

export async function loadHistory(): Promise<Job[]> {
  const p = filePath();
  if (!fs.existsSync(p)) return [];
  try {
    const data = JSON.parse(await fsp.readFile(p, 'utf8')) as HistoryFile;
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

let chain: Promise<void> = Promise.resolve();

// Writes are serialized so two finishing jobs never interleave a partial file.
export function saveHistory(items: Job[]): Promise<void> {
  chain = chain.then(async () => {
    const data: HistoryFile = { version: 1, items: items.slice(0, MAX_ITEMS) };
    await fsp.mkdir(path.dirname(filePath()), { recursive: true });
    await fsp.writeFile(filePath(), JSON.stringify(data, null, 2));
  });
  return chain;
}
