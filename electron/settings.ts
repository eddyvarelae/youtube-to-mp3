import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { app } from 'electron';

export type Settings = { version: 1; outputDir: string };

function filePath(): string {
  return path.join(app.getPath('userData'), 'settings.json');
}

function defaults(): Settings {
  return { version: 1, outputDir: app.getPath('downloads') };
}

export async function loadSettings(): Promise<Settings> {
  const p = filePath();
  if (!fs.existsSync(p)) {
    const data = defaults();
    await fsp.mkdir(path.dirname(p), { recursive: true });
    await fsp.writeFile(p, JSON.stringify(data, null, 2));
    return data;
  }
  try {
    const raw = JSON.parse(await fsp.readFile(p, 'utf8')) as Partial<Settings>;
    return { ...defaults(), ...raw, version: 1 };
  } catch {
    return defaults();
  }
}

export async function saveSettings(patch: Partial<Omit<Settings, 'version'>>): Promise<Settings> {
  const data: Settings = { ...(await loadSettings()), ...patch, version: 1 };
  await fsp.writeFile(filePath(), JSON.stringify(data, null, 2));
  return data;
}
