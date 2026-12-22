import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { safeFetch } from './proxy';
import type { RemoteTrackResult } from './audiusClient';

const execFileAsync = promisify(execFile);

const STREAM_CACHE_TTL_MS = 3 * 60 * 60 * 1000; // 3-hour stream cache
const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute search cache
const REQUEST_TIMEOUT_MS = 8000;
const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

// Ordered by real-world reliability; dead instances tried last
const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.in.projectsegfau.lt',
  'https://pipedapi.leptons.xyz',
];

const TRENDING_QUERIES: Record<string, string> = {
  All: 'popular hit songs 2025 official audio',
  Hindi: 'popular hindi romantic songs anuv jain arijit singh',
  Pop: 'english pop hit songs official audio',
  'Hip-Hop': 'popular hip hop rap songs official audio',
  'Lo-Fi': 'lofi chill vocal songs',
  Electronic: 'electronic dance pop songs official audio',
  Indie: 'indie acoustic songs official audio',
  Punjabi: 'latest punjabi hit songs official audio',
};

interface CachedStream {
  rawUrl: string;
  expiresAt: number;
  resolver: 'yt-dlp' | 'piped';
}

interface CachedSearch {
  tracks: RemoteTrackResult[];
  resolver: 'yt-dlp' | 'piped';
  expiresAt: number;
}

interface YtDlpSearchItem {
  id?: string;
  title?: string;
  uploader?: string;
  channel?: string;
  duration?: number;
}

interface PipedSearchItem {
  type?: string;
  url?: string;
  title?: string;
  uploaderName?: string;
  duration?: number;
  thumbnail?: string;
  isShort?: boolean;
}

interface PipedStreamResponse {
  audioStreams?: Array<{
    url?: string;
    bitrate?: number;
    mimeType?: string;
    codec?: string;
  }>;
}

function highResYouTubeThumb(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export class YouTubeClient {
  private streamCache = new Map<string, CachedStream>();
  private searchCache = new Map<string, CachedSearch>();
  private ytDlpAvailable: boolean | null = null;

  private pruneCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.streamCache.entries()) {
      if (entry.expiresAt <= now) {
        this.streamCache.delete(key);
      }
    }
    for (const [key, entry] of this.searchCache.entries()) {
      if (entry.expiresAt <= now) {
        this.searchCache.delete(key);
      }
    }
  }

  private async isYtDlpInstalled(): Promise<boolean> {
    if (this.ytDlpAvailable !== null) return this.ytDlpAvailable;
    try {
      await execFileAsync('yt-dlp', ['--version'], {
        timeout: 3000,
        shell: false,
      });
      this.ytDlpAvailable = true;
    } catch {
      this.ytDlpAvailable = false;
    }
    return this.ytDlpAvailable;
  }

  private sanitizeQuery(query: string): string {
    return query.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 140);
  }

  extractVideoId(raw: string): string | null {
    const stripped = raw.replace(/^youtube:/, '').trim();
    if (VIDEO_ID_REGEX.test(stripped)) return stripped;
    const match = stripped.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
    if (match) return match[1];
    return null;
  }

  async getTrending(category = 'All', limit = 20): Promise<{ tracks: RemoteTrackResult[]; resolver: 'yt-dlp' | 'piped' }> {
    const query = TRENDING_QUERIES[category] || TRENDING_QUERIES.All;
    const result = await this.search(query, Math.min(30, limit + 6));
    // Prefer single songs (< 11 minutes) so kinetic lyrics match accurately
    const singles = result.tracks.filter((t) => t.duration === 0 || (t.duration >= 60 && t.duration <= 660));
    const finalTracks = (singles.length >= 6 ? singles : result.tracks).slice(0, limit);
    return { tracks: finalTracks, resolver: result.resolver };
  }

  async search(query: string, limit = 15): Promise<{ tracks: RemoteTrackResult[]; resolver: 'yt-dlp' | 'piped' }> {
    const cleanQuery = this.sanitizeQuery(query);
    if (!cleanQuery) return { tracks: [], resolver: 'piped' };

    const safeLimit = Math.max(1, Math.min(30, Math.floor(limit)));
    const cacheKey = `${cleanQuery.toLowerCase()}::${safeLimit}`;
    this.pruneCache();
    const cached = this.searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { tracks: cached.tracks, resolver: cached.resolver };
    }

    // Primary: argv-only yt-dlp (zero shell interpolation)
    if (await this.isYtDlpInstalled()) {
      try {
        const { stdout } = await execFileAsync(
          'yt-dlp',
          [
            '--no-warnings',
            '--flat-playlist',
            '--dump-json',
            '--no-playlist',
            '--',
            `ytsearch${safeLimit}:${cleanQuery}`,
          ],
          {
            timeout: 12000,
            maxBuffer: 4 * 1024 * 1024,
            shell: false,
          }
        );

        const lines = stdout
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);

        const tracks: RemoteTrackResult[] = [];
        for (const line of lines) {
          try {
            const item = JSON.parse(line) as YtDlpSearchItem;
            if (!item.id || !VIDEO_ID_REGEX.test(item.id) || !item.title) continue;
            tracks.push({
              id: `youtube:${item.id}`,
              source: 'youtube',
              title: item.title.trim(),
              artist: (item.uploader || item.channel || 'YouTube').trim(),
              album: 'YouTube Music',
              duration: typeof item.duration === 'number' && Number.isFinite(item.duration) ? item.duration : 0,
              artworkUrl: highResYouTubeThumb(item.id),
              streamUrl: `/api/youtube/stream/${item.id}`,
            });
          } catch {
            // Skip malformed JSON line
          }
        }

        if (tracks.length > 0) {
          this.searchCache.set(cacheKey, {
            tracks,
            resolver: 'yt-dlp',
            expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
          });
          return { tracks, resolver: 'yt-dlp' };
        }
      } catch {
        // Fall through to public Piped API
      }
    }

    // Fallback: public Piped API (music_songs first, then videos)
    const pipedTracks = await this.searchViaPiped(cleanQuery, safeLimit, 'music_songs');
    if (pipedTracks.length > 0) {
      this.searchCache.set(cacheKey, {
        tracks: pipedTracks,
        resolver: 'piped',
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
      });
      return { tracks: pipedTracks, resolver: 'piped' };
    }

    const fallbackVideos = await this.searchViaPiped(cleanQuery, safeLimit, 'videos');
    if (fallbackVideos.length > 0) {
      this.searchCache.set(cacheKey, {
        tracks: fallbackVideos,
        resolver: 'piped',
        expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
      });
    }
    return { tracks: fallbackVideos, resolver: 'piped' };
  }

  private async searchViaPiped(
    query: string,
    limit: number,
    filter: 'music_songs' | 'videos'
  ): Promise<RemoteTrackResult[]> {
    const encoded = encodeURIComponent(query);

    for (const instance of PIPED_INSTANCES) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await safeFetch(`${instance}/search?q=${encoded}&filter=${filter}`, {
          headers: { Accept: 'application/json', 'User-Agent': 'GlassnotePlayer/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) continue;
        const json = (await res.json()) as { items?: PipedSearchItem[] };
        const items = Array.isArray(json.items) ? json.items : [];

        const tracks: RemoteTrackResult[] = [];
        const seen = new Set<string>();
        for (const item of items) {
          if (item.type && item.type !== 'stream') continue;
          if (item.isShort) continue;
          const videoId = item.url ? this.extractVideoId(item.url) : null;
          if (!videoId || seen.has(videoId) || !item.title) continue;
          seen.add(videoId);

          tracks.push({
            id: `youtube:${videoId}`,
            source: 'youtube',
            title: item.title.trim(),
            artist: (item.uploaderName || 'YouTube').trim(),
            album: 'YouTube Music',
            duration: typeof item.duration === 'number' && item.duration > 0 ? item.duration : 0,
            artworkUrl: highResYouTubeThumb(videoId),
            streamUrl: `/api/youtube/stream/${videoId}`,
          });

          if (tracks.length >= limit) break;
        }

        if (tracks.length > 0) return tracks;
      } catch {
        clearTimeout(timeout);
      }
    }

    return [];
  }

  async resolveAudioStream(rawId: string): Promise<{ rawUrl: string; resolver: 'yt-dlp' | 'piped'; cached: boolean }> {
    const videoId = this.extractVideoId(rawId);
    if (!videoId) {
      throw new Error('Invalid YouTube video ID.');
    }

    this.pruneCache();
    const cached = this.streamCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      return { rawUrl: cached.rawUrl, resolver: cached.resolver, cached: true };
    }

    // Primary: argv-only yt-dlp audio-only stream resolution
    if (await this.isYtDlpInstalled()) {
      try {
        const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const { stdout } = await execFileAsync(
          'yt-dlp',
          [
            '--no-warnings',
            '--no-playlist',
            '-f',
            'bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio',
            '-g',
            '--',
            watchUrl,
          ],
          {
            timeout: 15000,
            maxBuffer: 1024 * 1024,
            shell: false,
          }
        );

        const resolvedUrl = stdout.split('\n').map((s) => s.trim()).find((s) => s.startsWith('https://'));
        if (resolvedUrl) {
          this.streamCache.set(videoId, {
            rawUrl: resolvedUrl,
            expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
            resolver: 'yt-dlp',
          });
          return { rawUrl: resolvedUrl, resolver: 'yt-dlp', cached: false };
        }
      } catch {
        // Fall back to Piped API
      }
    }

    // Fallback: public Piped API audio stream selection
    const pipedUrl = await this.resolveViaPiped(videoId);
    if (pipedUrl) {
      this.streamCache.set(videoId, {
        rawUrl: pipedUrl,
        expiresAt: Date.now() + STREAM_CACHE_TTL_MS,
        resolver: 'piped',
      });
      return { rawUrl: pipedUrl, resolver: 'piped', cached: false };
    }

    throw new Error('Direct stream extraction unavailable on this server.');
  }

  private async resolveViaPiped(videoId: string): Promise<string | null> {
    for (const instance of PIPED_INSTANCES) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const res = await safeFetch(`${instance}/streams/${encodeURIComponent(videoId)}`, {
          headers: { Accept: 'application/json', 'User-Agent': 'GlassnotePlayer/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) continue;
        const json = (await res.json()) as PipedStreamResponse;
        const audioStreams = (json.audioStreams || []).filter(
          (s): s is { url: string; bitrate?: number; mimeType?: string } =>
            typeof s.url === 'string' && s.url.startsWith('https://')
        );

        if (audioStreams.length === 0) continue;

        audioStreams.sort((a, b) => {
          const aM4a = a.mimeType?.includes('mp4') ? 1 : 0;
          const bM4a = b.mimeType?.includes('mp4') ? 1 : 0;
          if (aM4a !== bM4a) return bM4a - aM4a;
          return (b.bitrate || 0) - (a.bitrate || 0);
        });

        return audioStreams[0].url;
      } catch {
        clearTimeout(timeout);
      }
    }
    return null;
  }

  async checkYtDlp(): Promise<boolean> {
    return this.isYtDlpInstalled();
  }

  getStatus(): { engine: 'yt-dlp' | 'youtube-embed-fallback'; cacheEntries: number } {
    this.pruneCache();
    return {
      engine: this.ytDlpAvailable ? 'yt-dlp' : 'youtube-embed-fallback',
      cacheEntries: this.streamCache.size,
    };
  }
}

export const youtubeClient = new YouTubeClient();
