import { useEffect, useRef, useState } from 'react';
import type { Deps } from './types';
import { ago } from './format';

type Props = {
  deps: Deps;
  busy: boolean;
  log: string | null;
  onUpdate: () => void;
  onInstall: () => void;
  onRecheck: () => void;
};

export default function TopBar({ deps, busy, log, onUpdate, onInstall, onRecheck }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const ok = deps.ytdlp.found && deps.ffmpeg.found;
  const missing = (deps.ytdlp.found ? 0 : 1) + (deps.ffmpeg.found ? 0 : 1);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  return (
    <div className="topbar">
      <div className="topbar-inner">
        <div className="brand" title="Paste a link · get an MP3 with cover art and metadata">
          YouTube to MP3
        </div>
        <div className="bell-wrap" ref={wrapRef}>
          <button
            className={`bell ${open ? 'open' : ''}`}
            aria-label={`Tools (${missing} missing)`}
            aria-expanded={open}
            title="yt-dlp and ffmpeg"
            onClick={() => setOpen((o) => !o)}
          >
            <ToolsIcon />
            {missing > 0 && <span className="badge fail">{missing}</span>}
            {busy && <span className="badge busy">…</span>}
          </button>
          {open && (
            <div className="notif-panel" role="dialog" aria-label="Tools">
              <div className="notif-head">Tools · checked {ago(deps.checkedAt)}</div>

              <ToolRow
                name="yt-dlp"
                tool={deps.ytdlp}
                hint="Downloads the audio. YouTube changes often, so update it when downloads start failing."
                install="brew install yt-dlp"
                action={
                  deps.ytdlp.found ? (
                    <button className="small-btn primary" disabled={busy} onClick={onUpdate}>
                      {busy ? 'Working…' : 'Update'}
                    </button>
                  ) : (
                    <button className="small-btn primary" disabled={busy || !deps.brew} onClick={onInstall}>
                      {busy ? 'Working…' : 'Install'}
                    </button>
                  )
                }
              />
              <ToolRow
                name="ffmpeg"
                tool={deps.ffmpeg}
                hint="Converts the audio to MP3 and embeds the cover art."
                install="brew install ffmpeg"
                action={null}
              />

              <div className="notif-row notif-foot">
                <span className="muted small">
                  {ok ? 'Everything is in place.' : deps.brew ? 'Install the missing tool with Homebrew.' : 'Homebrew not found: install it from brew.sh first.'}
                </span>
                <button className="small-btn" disabled={busy} onClick={onRecheck}>
                  Re-check
                </button>
              </div>

              {log && <pre className="log">{log}</pre>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolRow({
  name,
  tool,
  hint,
  install,
  action,
}: {
  name: string;
  tool: Deps['ytdlp'];
  hint: string;
  install: string;
  action: React.ReactNode;
}) {
  return (
    <div className="notif-row">
      <div className="notif-body">
        <div className="notif-name">
          <strong>{name}</strong>
          <span className={`pill ${tool.found ? 'on' : 'off'}`}>
            {tool.found ? tool.version ?? 'found' : 'not found'}
          </span>
          {tool.manager && <span className="pill off">{tool.manager}</span>}
        </div>
        <div className="muted small">
          {tool.found ? <code>{tool.path}</code> : <code>{install}</code>}
        </div>
        <div className="muted small">{hint}</div>
      </div>
      {action && <div className="notif-actions">{action}</div>}
    </div>
  );
}

function ToolsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.5 5.5a4 4 0 0 0-5.2 5.1L4 15.9V20h4.1l5.3-5.3a4 4 0 0 0 5.1-5.2l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
