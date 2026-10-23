import { useEffect, useRef, useState } from 'react';
import type { AppState, Job } from './types';
import { isActive } from './types';
import { ago, basename, bytes, duration } from './format';
import TopBar from './TopBar';
import { isPlaylistLink, isYouTubeUrl } from '../shared/url';

const PHASE_LABEL: Record<Job['phase'], string> = {
  queued: 'queued',
  fetching: 'fetching',
  downloading: 'downloading',
  converting: 'converting',
  done: 'done',
  failed: 'failed',
  cancelled: 'cancelled',
};

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [url, setUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [toolLog, setToolLog] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Clipboard text already offered or converted, so it is not offered twice.
  const seenClip = useRef<string>('');

  useEffect(() => {
    window.api.getState().then(setState);
    const off = window.api.onState(setState);
    const onFocus = async () => {
      const text = (await window.api.readClipboard()).trim();
      if (!isYouTubeUrl(text) || text === seenClip.current) return;
      seenClip.current = text;
      setUrl((u) => (u === '' ? text : u));
    };
    window.addEventListener('focus', onFocus);
    void onFocus();
    return () => {
      off();
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  async function paste() {
    const text = (await window.api.readClipboard()).trim();
    setUrl(text);
    setUrlError(null);
    inputRef.current?.focus();
  }

  async function convert() {
    const clean = url.trim();
    if (!isYouTubeUrl(clean)) {
      setUrlError('Not a YouTube link. Paste a youtube.com, youtu.be or music.youtube.com URL.');
      return;
    }
    setUrlError(null);
    seenClip.current = clean;
    const jobs = await window.api.enqueue(clean);
    setState((s) => (s ? { ...s, jobs } : s));
    setUrl('');
    inputRef.current?.focus();
  }

  async function runTool(fn: () => Promise<{ ok: boolean; log: string }>) {
    setToolLog(null);
    const res = await fn();
    setToolLog(res.log);
  }

  if (!state) {
    return (
      <div className="app">
        <p className="muted">Loading…</p>
      </div>
    );
  }

  const { settings, deps, jobs, toolBusy } = state;
  const toolsOk = deps.ytdlp.found && deps.ffmpeg.found;
  const active = jobs.filter(isActive);
  const finished = jobs.filter((j) => !isActive(j));
  const ordered = [...active].sort((a, b) => a.createdAt - b.createdAt).concat(
    [...finished].sort((a, b) => (b.finishedAt ?? b.createdAt) - (a.finishedAt ?? a.createdAt)),
  );

  const topBar = (
    <TopBar
      deps={deps}
      busy={toolBusy}
      log={toolLog}
      onUpdate={() => runTool(window.api.updateYtdlp)}
      onInstall={() => runTool(window.api.installYtdlp)}
      onRecheck={() => {
        setToolLog(null);
        void window.api.checkDeps();
      }}
    />
  );

  return (
    <>
      {topBar}
      <div className="app">
        <section className="convert">
          <h2>YouTube link</h2>
          <form
            className="url-row"
            onSubmit={(e) => {
              e.preventDefault();
              void convert();
            }}
          >
            <input
              ref={inputRef}
              type="url"
              value={url}
              placeholder="https://www.youtube.com/watch?v=…"
              spellCheck={false}
              autoFocus
              onChange={(e) => {
                setUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
            />
            <button type="button" onClick={paste}>
              Paste
            </button>
            <button type="submit" className="primary" disabled={!toolsOk || url.trim() === ''}>
              Convert to MP3
            </button>
          </form>
          {urlError && <div className="error">{urlError}</div>}
          {!urlError && isPlaylistLink(url) && (
            <div className="hint">
              Playlist link detected. Only this video is downloaded, never the whole playlist.
            </div>
          )}
          {!toolsOk && (
            <div className="hint">
              {!deps.ytdlp.found ? 'yt-dlp' : 'ffmpeg'} is not installed. Open the tools panel in the top
              bar to install it.
            </div>
          )}
        </section>

        <section className="drives">
          <div className="drive on">
            <div className="dot" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="drive-label">Output folder</div>
              <div className="drive-detail">
                <code className="ellipsis" title={settings.outputDir}>
                  {settings.outputDir}
                </code>
              </div>
              <div className="links">
                <button className="link" onClick={() => void window.api.chooseOutputDir()}>
                  Change…
                </button>
                <button className="link" onClick={() => void window.api.openFolder(settings.outputDir)}>
                  Open in Finder
                </button>
              </div>
            </div>
          </div>

          <div className={`drive ${toolsOk ? 'on' : 'off'}`}>
            <div className="dot" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="drive-label">Tools</div>
              <div className="drive-detail">
                yt-dlp {deps.ytdlp.found ? deps.ytdlp.version ?? 'found' : 'missing'} · ffmpeg{' '}
                {deps.ffmpeg.found ? deps.ffmpeg.version ?? 'found' : 'missing'}
              </div>
              <div className="links">
                {deps.ytdlp.found ? (
                  <button
                    className="link"
                    disabled={toolBusy}
                    onClick={() => runTool(window.api.updateYtdlp)}
                  >
                    {toolBusy ? 'Working…' : 'Update yt-dlp'}
                  </button>
                ) : (
                  <button
                    className="link"
                    disabled={toolBusy || !deps.brew}
                    onClick={() => runTool(window.api.installYtdlp)}
                  >
                    {toolBusy ? 'Working…' : 'Install yt-dlp'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {jobs.length > 0 && (
          <section className="queue">
            <div className="section-head">
              <h2>
                Downloads · {jobs.length}
                {active.length > 0 ? ` (${active.length} active)` : ''}
              </h2>
              {finished.length > 0 && (
                <button className="link" onClick={() => void window.api.clearFinished()}>
                  Clear finished
                </button>
              )}
            </div>
            <div className="folders">
              {ordered.map((j) => (
                <JobCard key={j.id} job={j} onUpdateTool={() => runTool(window.api.updateYtdlp)} />
              ))}
            </div>
          </section>
        )}

        <footer>
          <span className="muted">
            Playlist links download the single video only. Existing MP3s are never overwritten.
          </span>
        </footer>
      </div>
    </>
  );
}

function JobCard({ job, onUpdateTool }: { job: Job; onUpdateTool: () => void }) {
  const active = isActive(job);
  const pct = job.totalBytes > 0 ? Math.min(100, (job.downloadedBytes / job.totalBytes) * 100) : 0;
  const converting = job.phase === 'converting';
  const showBar = job.phase === 'downloading' || converting;
  const looks403 = /403|Forbidden|Sign in|not a bot|Unable to extract|HTTP Error/i.test(job.error ?? '');
  const elapsed =
    job.startedAt != null ? ((job.finishedAt ?? Date.now()) - job.startedAt) / 1000 : 0;

  return (
    <div className={`folder job ${job.phase}`}>
      <div className="folder-head">
        <div className="job-title">
          <strong>{job.title ?? (active ? 'Fetching title…' : basename(job.url))}</strong>
          <div className="muted small">
            <code className="ellipsis" title={job.url}>
              {job.url}
            </code>{' '}
            · {ago(job.createdAt)}
          </div>
        </div>
        <div className="job-side">
          <span className={`tag phase ${job.phase}`}>{PHASE_LABEL[job.phase]}</span>
          {active ? (
            <button className="small-btn danger" onClick={() => void window.api.cancelJob(job.id)}>
              Cancel
            </button>
          ) : (
            <button
              className="close"
              aria-label="Remove from list"
              title="Remove from list (keeps the file)"
              onClick={() => void window.api.removeJob(job.id)}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {showBar && (
        <>
          <div className="progress-bar">
            <div
              className={`progress-fill ${converting ? 'indeterminate' : ''}`}
              style={{ width: converting ? '100%' : `${pct}%` }}
            />
          </div>
          <div className="progress-stats">
            <span>{converting ? 'Converting to MP3…' : `${pct.toFixed(1)}%`}</span>
            <span>
              {bytes(job.downloadedBytes)} / {bytes(job.totalBytes)}
            </span>
            <span>{converting ? '' : `${bytes(job.bytesPerSecond)}/s`}</span>
            <span>Elapsed {duration(elapsed)}</span>
            <span>ETA {converting ? '—' : duration(job.etaSec)}</span>
          </div>
        </>
      )}

      {job.phase === 'done' && (
        <div className="paths">
          <div>
            <span className="tag">mp3</span>
            <code className="ellipsis" title={job.filePath ?? ''}>
              {job.filePath ? basename(job.filePath) : 'saved'}
            </code>
            {job.fileBytes != null && <span className="muted">{bytes(job.fileBytes)}</span>}
            {job.filePath && (
              <button className="link inline" onClick={() => void window.api.revealFile(job.filePath!)}>
                Reveal in Finder
              </button>
            )}
          </div>
        </div>
      )}

      {job.phase === 'failed' && (
        <div className="error small">
          {job.error ?? 'Download failed.'}
          {looks403 && (
            <>
              {' '}
              <button className="link inline" onClick={onUpdateTool}>
                Update yt-dlp and retry
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
