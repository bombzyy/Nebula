import { LyricLine, LyricsMeta, SearchSourceFilter, Track } from '../types';

interface RemoteTrackDTO {
  id: string;
  source: 'audius' | 'youtube';
  title: string;
  artist: string;
  album: string;
  genre?: string;
  duration: number;
  artworkUrl?: string;
  streamUrl: string;
  playCount?: number;
}

function toTrack(dto: RemoteTrackDTO, likedIds: Set<string>): Track {
  return {
    id: dto.id,
    source: dto.source,
    title: dto.title,
    artist: dto.artist,
    album: dto.album,
    genre: dto.genre,
    url: dto.streamUrl,
    artworkUrl: dto.artworkUrl,
    duration: dto.duration || 0,
    playCount: dto.playCount,
    isLiked: likedIds.has(dto.id),
  };
}

export async function fetchAudiusTrending(
  genre: string,
  likedIds: Set<string>,
  limit = 24
): Promise<{ tracks: Track[]; host?: string }> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (genre && genre !== 'All') {
    params.set('genre', genre);
  }
  const res = await fetch(`/api/audius/trending?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Could not load trending tracks from Audius.');
  }
  const data = (await res.json()) as { tracks?: RemoteTrackDTO[]; host?: string };
  return {
    tracks: (data.tracks || []).map((t) => toTrack(t, likedIds)),
    host: data.host,
  };
}

export async function searchMusic(
  query: string,
  source: SearchSourceFilter,
  likedIds: Set<string>
): Promise<{
  tracks: Track[];
  audiusCount: number;
  youtubeCount: number;
  youtubeResolver: 'yt-dlp' | 'piped';
}> {
  const params = new URLSearchParams({ q: query.trim(), source });
  const res = await fetch(`/api/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Search request failed.');
  }
  const data = (await res.json()) as {
    tracks?: RemoteTrackDTO[];
    audiusCount?: number;
    youtubeCount?: number;
    youtubeResolver?: 'yt-dlp' | 'piped';
  };
  return {
    tracks: (data.tracks || []).map((t) => toTrack(t, likedIds)),
    audiusCount: data.audiusCount || 0,
    youtubeCount: data.youtubeCount || 0,
    youtubeResolver: data.youtubeResolver || 'piped',
  };
}

export async function fetchSyncedLyrics(
  title: string,
  artist: string,
  duration: number
): Promise<{ lines: LyricLine[]; meta: LyricsMeta }> {
  // Primary: Multi-tier LRCLIB LyricsClient (YAML word-sync, enhanced LRC, syllable interpolation)
  try {
    const res = await fetch('/api/lyrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, artist, duration }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        lines?: LyricLine[];
        source?: LyricsMeta['source'];
        hasDuetLanes?: boolean;
        cleanedTitle?: string;
        cleanedArtist?: string;
        cached?: boolean;
      };
      if (data.lines && data.lines.length > 0) {
        return {
          lines: data.lines,
          meta: {
            source: data.source || 'lrclib-lrc',
            hasDuetLanes: Boolean(data.hasDuetLanes),
            cleanedTitle: data.cleanedTitle || title,
            cleanedArtist: data.cleanedArtist || artist,
            cached: Boolean(data.cached),
          },
        };
      }
    }
  } catch {
    // Fall through to secondary lyrics route
  }

  // Fallback: existing server-side Gemini synced lyrics route
  try {
    const fallbackRes = await fetch('/api/gemini/lyrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, artist, duration }),
    });
    if (fallbackRes.ok) {
      const data = (await fallbackRes.json()) as {
        lines?: LyricLine[];
        lyrics?: LyricLine[];
        hasDuetLanes?: boolean;
        cleanedTitle?: string;
        cleanedArtist?: string;
      };
      const lines = data.lines && data.lines.length > 0 ? data.lines : data.lyrics || [];
      if (lines.length > 0) {
        return {
          lines,
          meta: {
            source: 'ai-fallback',
            hasDuetLanes: Boolean(data.hasDuetLanes),
            cleanedTitle: data.cleanedTitle || title,
            cleanedArtist: data.cleanedArtist || artist,
          },
        };
      }
    }
  } catch {
    // Handled below
  }

  return {
    lines: [],
    meta: {
      source: 'none',
      hasDuetLanes: false,
      cleanedTitle: title,
      cleanedArtist: artist,
    },
  };
}

export async function fetchYouTubeTrending(
  category: string,
  likedIds: Set<string>,
  limit = 20
): Promise<{ tracks: Track[]; resolver: 'yt-dlp' | 'piped' }> {
  const params = new URLSearchParams({ category, limit: String(limit) });
  const res = await fetch(`/api/youtube/trending?${params.toString()}`);
  if (!res.ok) {
    throw new Error('Could not load YouTube songs.');
  }
  const data = (await res.json()) as { tracks?: RemoteTrackDTO[]; resolver?: 'yt-dlp' | 'piped' };
  return {
    tracks: (data.tracks || []).map((t) => toTrack(t, likedIds)),
    resolver: data.resolver || 'piped',
  };
}

export function extractYouTubeVideoId(trackIdOrUrl: string): string | null {
  const cleaned = trackIdOrUrl.replace(/^youtube:/, '').trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(cleaned)) return cleaned;
  const match = cleaned.match(/\/api\/youtube\/stream\/([a-zA-Z0-9_-]{11})/);
  if (match) return match[1];
  const vMatch = cleaned.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  return vMatch ? vMatch[1] : null;
}

export interface EngineStatus {
  youtube: { engine: 'yt-dlp' | 'youtube-embed-fallback' | 'piped-fallback'; cacheEntries: number };
  audius: { mode: string };
  lyrics: { mode: string };
  proxy: { scheme: string; ipFilter: string; rangeSanitization: boolean };
}

export async function fetchEngineStatus(): Promise<EngineStatus | null> {
  try {
    const res = await fetch('/api/engine/status');
    if (!res.ok) return null;
    return (await res.json()) as EngineStatus;
  } catch {
    return null;
  }
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPlayCount(count?: number): string {
  if (!count || count <= 0) return '';
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M plays`;
  if (count >= 1_000) return `${Math.round(count / 1_000)}K plays`;
  return `${count} plays`;
}
