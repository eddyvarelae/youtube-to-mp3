# CLAUDE.md - YouTube to MP3 conventions

macOS Electron 29 + React 18 + TypeScript app that turns a YouTube link into an MP3 with embedded cover art and metadata. Same stack, layout and stylesheet as `media-transfer` (`src/styles.css` is that app's file plus an additions block at the bottom). Main process: `electron/` (bundled by esbuild to `dist-electron/`). Renderer: `src/` (Vite, built to `dist/`). `shared/url.ts` holds the YouTube URL rule used by both. The CLI (`yt2mp3.sh`, `youtube`) still works on its own and stays in sync with the app's flags.

## Never

- **Never change the yt-dlp flags** in `electron/downloader.ts` `buildArgs` without changing `yt2mp3.sh` the same way. They are one recipe: single video only (`--no-playlist`), best MP3 (`--audio-quality 0`), cover art and metadata embedded, `--no-overwrites`.
- **Never delete or overwrite files in the output folder.** The app only adds MP3s. Removing a card from the list keeps the file.
- **Never touch the packaged app's data** in `~/Library/Application Support/YouTube to MP3/` (`settings.json`, `history.json`). A schema change migrates in place.
- `build/icon.*` and the app identity (name, logo, palette) are Eddy's calls. The icon is rendered from `build/icon-src.html` by `npm run icon`.

## Run modes

| Mode | Command | Notes |
|---|---|---|
| Production-like (what Eddy runs) | `npm run build:renderer && npm start` | Renderer from `file://dist/index.html`. |
| Dev with HMR | `npm run dev` + `VITE_DEV_SERVER_URL=http://localhost:5174 npm run dev:electron` | Opens detached DevTools. |
| Package ("deploy") | `npm run package` | `release/YouTube to MP3-<version>-arm64.dmg`, unsigned. |
| Checks | `npm run check` | `tsc --noEmit` + both builds. No test framework. |
| Icon | `npm run icon` | Re-renders `build/icon.png`, `icon.iconset/`, `icon.icns`. |

**Install gotcha (npm 11 / Node 26):** `npm install` skips dependency install scripts, so Electron's binary is never downloaded. Workaround (the zip is cached from media-transfer): `ditto -x -k ~/Library/Caches/electron/<hash>/electron-v29.4.6-darwin-arm64.zip node_modules/electron/dist && printf 'Electron.app/Contents/MacOS/Electron' > node_modules/electron/path.txt`.

## External tools

`yt-dlp` and `ffmpeg` are not bundled. `electron/deps.ts` looks for them in `/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin` and the process PATH (a packaged .app starts with a minimal PATH), and passes `--ffmpeg-location` so yt-dlp never has to find ffmpeg itself. "Update yt-dlp" mirrors `yt2mp3.sh update`: `brew upgrade yt-dlp` / `pipx upgrade yt-dlp` / `yt-dlp -U` depending on what installed it, then `yt-dlp --rm-cache-dir`. "Install" is `brew install yt-dlp`.

## Persisted files

`app.getPath('userData')` resolves from the package `name` in dev and from `productName` when packaged:

| File | Dev (`electron .`) | Packaged app |
|---|---|---|
| `settings.json` `{ version: 1, outputDir }` (default `~/Downloads`) | `~/Library/Application Support/youtube-to-mp3/` | `~/Library/Application Support/YouTube to MP3/` |
| `history.json` `{ version: 1, items: Job[] }`, finished jobs only, newest first, max 200 | same dir | same dir |

For an isolated run: `electron . --user-data-dir=<scratch dir>`.

## IPC (`electron/main.ts` <-> `electron/preload.ts` `window.api` <-> `src/types.ts`; keep all three in sync)

| Channel | Kind | Payload / return |
|---|---|---|
| `state:get` | invoke | `{ settings, deps, jobs, toolBusy }` |
| `state:update` | main -> renderer, after every change, progress throttled to ~10/s | same shape |
| `settings:chooseOutputDir` | invoke | native folder dialog; returns `Settings` |
| `jobs:enqueue(url)` | invoke | validates the URL, adds a `queued` job, returns `Job[]` |
| `jobs:cancel(id)` / `jobs:remove(id)` / `jobs:clearFinished` | invoke | `Job[]`; remove and clear only touch finished jobs |
| `shell:reveal(path)` / `shell:openFolder(path)` | invoke | Finder |
| `clipboard:read` | invoke | clipboard text; the renderer prefills the field on window focus when it holds a YouTube link |
| `deps:check` / `deps:update` / `deps:install` | invoke | `Deps` / `{ ok, log }`; one tool action at a time (`toolBusy`) |

## Download pipeline

One job runs at a time (`runQueue` in `electron/main.ts`). `electron/downloader.ts` spawns yt-dlp and reads stdout line by line: `yt2mp3:title`, `yt2mp3:progress` (from `--progress-template`, tab-separated: status, downloaded, total, estimate, speed, eta) and `yt2mp3:file` (`after_move:%(filepath)s`, the final `.mp3`). A `[ExtractAudio]`, `[Metadata]`, `[ThumbnailsConvertor]` or `[EmbedThumbnail]` banner switches the phase to `converting`. The last `ERROR:` line on stderr becomes the job's error. Cancel sends SIGTERM, then SIGKILL after 3 s; yt-dlp may leave a `.part` file behind.

Phases: `queued -> fetching -> downloading -> converting -> done | failed | cancelled`.

## Driving the running app

Launch with `--remote-debugging-port=9230` and use `scripts/cdp.mjs` (`CDP_PORT=9230 node scripts/cdp.mjs eval "<js>" | shot <out.png>`). Screenshots only paint while the window is frontmost. A 19 s public test video: `https://www.youtube.com/watch?v=jNQXAC9IVRw`.
