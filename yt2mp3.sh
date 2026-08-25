#!/usr/bin/env bash
#
# yt2mp3 - YouTube to MP3 converter
# Usage: ./yt2mp3.sh <youtube-url> [output-dir]
#

set -euo pipefail

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

OUTPUT_DIR="${2:-$(pwd)/downloads}"

usage() {
    echo -e "${CYAN}yt2mp3${NC} - YouTube to MP3 converter"
    echo ""
    echo -e "Usage: ${GREEN}./yt2mp3.sh${NC} <youtube-url> [output-dir]"
    echo -e "       ${GREEN}./yt2mp3.sh${NC} update"
    echo ""
    echo "Options:"
    echo "  youtube-url   YouTube video URL (playlist links download the single video only)"
    echo "  output-dir    Output directory (default: ./downloads)"
    echo "  update        Update yt-dlp and clear its cache (run when downloads 403)"
    echo ""
    echo "Examples:"
    echo "  ./yt2mp3.sh 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'"
    echo "  ./yt2mp3.sh 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' ~/Music"
    echo "  ./yt2mp3.sh update"
}

# Fix YouTube 403s: update yt-dlp to the latest release and clear its cache
update_ytdlp() {
    echo -e "${CYAN}Updating yt-dlp...${NC}"
    if command -v pipx &>/dev/null && pipx list --short 2>/dev/null | grep -q '^yt-dlp '; then
        pipx upgrade yt-dlp
    elif command -v pipx &>/dev/null; then
        pipx install "yt-dlp[default]"
    else
        echo -e "${RED}pipx not found. Install with: brew install pipx${NC}"
        exit 1
    fi
    echo -e "${CYAN}Clearing yt-dlp cache...${NC}"
    yt-dlp --rm-cache-dir
    echo ""
    echo -e "${GREEN}Done. yt-dlp is now $(yt-dlp --version). Try your download again.${NC}"
}

# Check dependencies
check_deps() {
    local missing=()
    command -v yt-dlp &>/dev/null || missing+=("yt-dlp")
    command -v ffmpeg &>/dev/null || missing+=("ffmpeg")

    if [ ${#missing[@]} -gt 0 ]; then
        echo -e "${RED}Error: Missing dependencies: ${missing[*]}${NC}"
        echo "Install with: brew install ${missing[*]}"
        exit 1
    fi
}

# Main
if [ $# -lt 1 ] || [ "$1" = "-h" ] || [ "$1" = "--help" ]; then
    usage
    exit 0
fi

# "fix" kept as an alias for backwards compatibility
if [ "$1" = "update" ] || [ "$1" = "fix" ]; then
    update_ytdlp
    exit 0
fi

check_deps

URL="$1"

# Validate URL
if [[ ! "$URL" =~ ^https?://(www\.)?(youtube\.com|youtu\.be|music\.youtube\.com) ]]; then
    echo -e "${RED}Error: Not a valid YouTube URL${NC}"
    exit 1
fi

# Create output directory
mkdir -p "$OUTPUT_DIR"

echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${CYAN}  yt2mp3 - YouTube to MP3 Converter${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${YELLOW}URL:${NC}    $URL"
echo -e "${YELLOW}Output:${NC} $OUTPUT_DIR"
echo ""

if [[ "$URL" =~ list= ]]; then
    echo -e "${YELLOW}Playlist link detected — downloading the single video only.${NC}"
    echo ""
fi

# Download and convert (always single video, never the full playlist)
yt-dlp \
    --no-playlist \
    --extract-audio \
    --audio-format mp3 \
    --audio-quality 0 \
    --embed-thumbnail \
    --add-metadata \
    --output "$OUTPUT_DIR/%(title)s.%(ext)s" \
    --progress \
    --no-overwrites \
    "$URL"

echo ""
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}  Done! Files saved to: $OUTPUT_DIR${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
ls -lh "$OUTPUT_DIR"/*.mp3 2>/dev/null || echo "No MP3 files found."
