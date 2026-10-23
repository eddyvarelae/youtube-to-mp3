# YouTube to MP3

A macOS desktop app that turns a YouTube link into a high-quality MP3 with
embedded cover art and metadata. Built with Electron + React + TypeScript,
in the same style as [Media Transfer](https://github.com/eddyvarelae/media-transfer).

**Version 1.0.0**

![app icon](build/icon.png)

The original shell script (`yt2mp3.sh`, with the `youtube` shortcut) is still
here and still works on its own; see [Command line](#command-line) below.
The app and the script use the exact same yt-dlp recipe.

---

## What it does

- Paste a YouTube link (youtube.com, youtu.be or music.youtube.com) and click
  **Convert to MP3**. If the clipboard already holds a YouTube link when the
  window comes to the front, the field is filled in for you.
- Downloads the best audio and converts it to MP3 at the highest quality,
  with the video thumbnail embedded as cover art and title/artist metadata.
- **Playlist links download the single video only**, never the whole playlist.
- Live progress per download: percent, bytes, speed, elapsed, ETA, then a
  converting phase, then **Reveal in Finder**.
- Queue as many links as you want; they run one at a time. Cancel any of them.
- Finished downloads stay in the list across relaunches (remove one with ×,
  or **Clear finished**). Removing a card never deletes the file.
- **Existing MP3s are never overwritten.**
- **Tools panel** in the top bar: shows which `yt-dlp` and `ffmpeg` the app
  found and their versions, with **Update** (YouTube changes often and old
  yt-dlp versions stop working) and **Install** when one is missing.

---

## Requirements

The app does not bundle the downloader. Install the two tools once:

```sh
brew install yt-dlp ffmpeg
```

(`pipx install "yt-dlp[default]"` works too; the app finds either.)

---

## Install

### Option A — Download the prebuilt DMG

1. Grab the latest DMG from the [Releases](../../releases) page (or the
   `release/` folder of this repo if you built it yourself).
2. Open the DMG and drag **YouTube to MP3.app** into `Applications`.
3. First launch: right-click the app → **Open** → **Open**. (The build is
   unsigned; macOS needs you to approve it once.)

### Option B — Build it yourself

Requires Node.js 20+.

```bash
git clone https://github.com/eddyvarelae/youtube-to-mp3.git
cd youtube-to-mp3
npm install
npm run package       # produces release/YouTube to MP3-*-arm64.dmg
```

Or run it directly without packaging:

```bash
npm run build:renderer && npm start
```

> **npm 11 / Node 26:** `npm install` skips install scripts, so Electron's
> binary may not be downloaded. See `CLAUDE.md` for the one-line workaround.

---

## How to use it

1. **Pick the output folder** (defaults to `~/Downloads`) with **Change…**
   under *Output folder*. The app remembers it.
2. **Paste a link** and press Enter or **Convert to MP3**. A yellow note
   appears if the link carries a playlist id: only that video is downloaded.
3. **Watch the card** go from *fetching* to *downloading* to *converting*
   to *done*. **Cancel** stops it; **Reveal in Finder** opens the MP3.
4. **When downloads start failing** (403, "Sign in to confirm", "Unable to
   extract"), open the tools panel (wrench icon) and click **Update**. That
   upgrades yt-dlp with whatever installed it (Homebrew, pipx or itself) and
   clears its cache, the same as `youtube update` on the command line.

---

## Where things live

| What | Where |
|---|---|
| MP3s | the output folder you chose (default `~/Downloads`) |
| Settings | `~/Library/Application Support/YouTube to MP3/settings.json` |
| Download history | `~/Library/Application Support/YouTube to MP3/history.json` |

---

## Command line

```sh
./yt2mp3.sh <youtube-url> [output-dir]
```

- `youtube-url` — a YouTube video URL. If the URL contains a playlist, only
  the single video is downloaded.
- `output-dir` — where to save the MP3 (default: `./downloads`)

Install the `youtube` shortcut so you can run it from anywhere:

```sh
ln -s "$(pwd)/youtube" /usr/local/bin/youtube
youtube 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' ~/Music
youtube update        # upgrade yt-dlp and clear its cache when downloads 403
```

The script's `update` command uses pipx; the app's **Update** button works
with Homebrew, pipx or a standalone yt-dlp.

---

## Development

```bash
npm run dev                                                      # Vite dev server
VITE_DEV_SERVER_URL=http://localhost:5174 npm run dev:electron   # Electron with HMR + DevTools
npm run check                                                    # tsc + both builds
npm run icon                                                     # re-render build/icon.* from build/icon-src.html
```

Project layout:

```
electron/   main process: window, IPC, queue (main.ts), yt-dlp runner (downloader.ts),
            tool detection and updates (deps.ts), settings.json / history.json
src/        React renderer: App.tsx, TopBar.tsx (tools panel), styles.css
shared/     URL validation used by both sides
scripts/    make-icon.cjs (icon renderer), cdp.mjs (drive the running app over DevTools protocol)
```

## License

MIT
