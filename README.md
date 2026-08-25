# yt2mp3

A tiny macOS shell script that downloads a YouTube video as a high-quality MP3, with embedded thumbnail and metadata. Playlist links always download just the single video — never the full playlist.

## Requirements

- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [ffmpeg](https://ffmpeg.org/)
- [pipx](https://pipx.pypa.io/) (used by the `update` command to keep yt-dlp current)

```sh
brew install pipx ffmpeg
pipx install "yt-dlp[default]"
```

## Usage

```sh
./yt2mp3.sh <youtube-url> [output-dir]
```

- `youtube-url` — a YouTube video URL (youtube.com, youtu.be, or music.youtube.com). If the URL contains a playlist, only the single video is downloaded.
- `output-dir` — where to save the MP3 (default: `./downloads`)

Examples:

```sh
./yt2mp3.sh 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
./yt2mp3.sh 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' ~/Music
```

## Install as a global `youtube` command

Symlink the included wrapper so you can run it from anywhere:

```sh
ln -s "$(pwd)/youtube" /usr/local/bin/youtube
```

Then:

```sh
youtube 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
```

## When downloads start failing (403 errors)

YouTube changes things regularly and old yt-dlp versions stop working. Run:

```sh
youtube update
```

This upgrades yt-dlp to the latest release and clears its cache. Then retry your download.
