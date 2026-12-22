import { safeFetch } from './proxy';

export interface RemoteTrackResult {
  id: string;
  source: 'audius' | 'youtube';
  title: string;
  artist: string;
  album: string;
  genre?: string;
  duration: number;
  artworkUrl?: string;
  streamUrl: string;
  rawStreamUrl?: string;
  playCount?: number;
}

interface AudiusApiTrack {
  id?: string;
  title?: string;
  duration?: number;
  genre?: string;
  play_count?: number;
  user?: {
    name?: string;
    handle?: string;
  };
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
}

const APP_NAME = 'glassnote_nebula';
const DISCOVERY_ROOT = 'https://api.audius.co';
const HOST_CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;

const FALLBACK_HOSTS = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
  'https://audius-discovery-1.cultur3stake.com',
  'https://audius-metadata-1.figment.io',
];

export class AudiusClient {
  private hosts: string[] = [];
  private hostsFetchedAt = 0;

  private async getDiscoveryHosts(): Promise<string[]> {
    const now = Date.now();
    if (this.hosts.length > 0 && now - this.hostsFetchedAt < HOST_CACHE_TTL_MS) {
      return this.hosts;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await safeFetch(DISCOVERY_ROOT, {
        headers: { Accept: 'application/json', 'User-Agent': 'GlassnotePlayer/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const json = (await res.json()) as { data?: string[] };
        const valid = (json.data || [])
          .filter((h): h is string => typeof h === 'string' && h.startsWith('https://'))
          .map((h) => h.replace(/\/+$/, ''))
          .slice(0, 8);
        if (valid.length > 0) {
          this.hosts = valid;
          this.hostsFetchedAt = now;
          return this.hosts;
        }
      }
    } catch {
      // Fall back to known discovery hosts
    }

    this.hosts = [...FALLBACK_HOSTS];
    this.hostsFetchedAt = now;
    return this.hosts;
  }

  private async requestJson<T>(pathWithQuery: string): Promise<{ data: T; host: string }> {
    const hosts = await this.getDiscoveryHosts();
    let lastError: unknown = new Error('No Audius discovery hosts available.');

    for (const host of hosts) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const url = `${host}${pathWithQuery}`;
        const res = await safeFetch(url, {
          headers: { Accept: 'application/json', 'User-Agent': 'GlassnotePlayer/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) {
          lastError = new Error(`Audius host ${host} returned ${res.status}`);
          continue;
        }

        const payload = (await res.json()) as { data: T };
        // Promote responsive host to the front for subsequent requests
        if (this.hosts[0] !== host) {
          this.hosts = [host, ...this.hosts.filter((h) => h !== host)];
        }
        return { data: payload.data, host };
      } catch (err) {
        clearTimeout(timeout);
        lastError = err;
      }
    }

    throw lastError instanceof Error ? lastError : new Error('All Audius discovery hosts failed.');
  }

  private normalizeTrack(track: AudiusApiTrack, host: string): RemoteTrackResult | null {
    if (!track.id || !track.title) return null;
    const rawStreamUrl = `${host}/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=${APP_NAME}`;
    const artworkUrl =
      track.artwork?.['480x480'] ||
      track.artwork?.['1000x1000'] ||
      track.artwork?.['150x150'] ||
      undefined;

    return {
      id: `audius:${track.id}`,
      source: 'audius',
      title: track.title.trim(),
      artist: (track.user?.name || track.user?.handle || 'Unknown Artist').trim(),
      album: track.genre ? `${track.genre} · Audius` : 'Audius Discovery',
      genre: track.genre || undefined,
      duration: typeof track.duration === 'number' && Number.isFinite(track.duration) ? track.duration : 0,
      artworkUrl,
      rawStreamUrl,
      streamUrl: `/api/proxy?url=${encodeURIComponent(rawStreamUrl)}`,
      playCount: typeof track.play_count === 'number' ? track.play_count : undefined,
    };
  }

  async getTrending(genre?: string, limit = 20): Promise<{ tracks: RemoteTrackResult[]; host: string }> {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const params = new URLSearchParams({
      app_name: APP_NAME,
      limit: String(safeLimit),
      time: 'week',
    });
    if (genre && genre !== 'All') {
      params.set('genre', genre);
    }

    const { data, host } = await this.requestJson<AudiusApiTrack[]>(
      `/v1/tracks/trending?${params.toString()}`
    );

    const tracks = (Array.isArray(data) ? data : [])
      .map((item) => this.normalizeTrack(item, host))
      .filter((t): t is RemoteTrackResult => t !== null);

    return { tracks, host };
  }

  async searchTracks(query: string, limit = 20): Promise<{ tracks: RemoteTrackResult[]; host: string }> {
    const trimmed = query.trim();
    if (!trimmed) return { tracks: [], host: '' };

    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
    const params = new URLSearchParams({
      query: trimmed,
      app_name: APP_NAME,
      limit: String(safeLimit),
    });

    const { data, host } = await this.requestJson<AudiusApiTrack[]>(
      `/v1/tracks/search?${params.toString()}`
    );

    const tracks = (Array.isArray(data) ? data : [])
      .map((item) => this.normalizeTrack(item, host))
      .filter((t): t is RemoteTrackResult => t !== null);

    return { tracks, host };
  }

  async getTrackStreamUrl(trackId: string): Promise<string> {
    const cleanId = trackId.replace(/^audius:/, '').trim();
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(cleanId)) {
      throw new Error('Invalid Audius track identifier.');
    }

    const hosts = await this.getDiscoveryHosts();
    for (const host of hosts) {
      const candidate = `${host}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${APP_NAME}`;
      try {
        const res = await safeFetch(candidate, { method: 'HEAD' });
        if (res.ok || res.status === 206) {
          return `/api/proxy?url=${encodeURIComponent(candidate)}`;
        }
      } catch {
        // Try next discovery host
      }
    }

    const fallback = `${hosts[0]}/v1/tracks/${encodeURIComponent(cleanId)}/stream?app_name=${APP_NAME}`;
    return `/api/proxy?url=${encodeURIComponent(fallback)}`;
  }
}

export const audiusClient = new AudiusClient();
