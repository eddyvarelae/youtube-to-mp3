// Same rule as yt2mp3.sh: youtube.com, youtu.be or music.youtube.com, http or https.
const YOUTUBE_URL = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|music\.youtube\.com)(\/|$)/i;

export function isYouTubeUrl(s: string): boolean {
  return YOUTUBE_URL.test(s.trim());
}

// A watch link that also carries a playlist id. The app downloads the single video only.
export function isPlaylistLink(s: string): boolean {
  return /[?&]list=/.test(s);
}
