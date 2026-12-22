import { safeFetch } from './proxy';

export interface LyricWord {
  text: string;
  start: number;
  end: number;
}

export interface SyncedLyricLine {
  time: number;
  endTime: number;
  text: string;
  words: LyricWord[];
  speaker?: string;
  lane: number;
  isInterpolated: boolean;
}

export interface LyricsResult {
  lines: SyncedLyricLine[];
  source: 'lrclib-yaml' | 'lrclib-enhanced' | 'lrclib-lrc' | 'lrclib-plain' | 'none';
  hasDuetLanes: boolean;
  cleanedTitle: string;
  cleanedArtist: string;
  cached: boolean;
}

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string;
  syncedLyrics?: string;
}

const LRCLIB_BASE = 'https://lrclib.net/api';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;

/**
 * Strips YouTube title noise (Official Video, 4K, Audio, VEVO, - Topic, etc.)
 * and separates "Artist - Title" when the raw title embeds both.
 */
export function cleanTrackMetadata(rawTitle: string, rawArtist: string): { title: string; artist: string } {
  let title = (rawTitle || '').trim();
  let artist = (rawArtist || '').trim();

  // Strip common YouTube channel suffixes
  artist = artist
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*vevo$/i, '')
    .replace(/\s*\(official.*?\)\s*/gi, '')
    .replace(/\s*official$/i, '')
    .trim();

  // Remove bracketed/parenthetical noise tags
  const noisePattern =
    /\s*[\(\[](?:official\s*(?:music\s*)?(?:video|audio|lyric\s*video|visualizer|hd|4k)|lyric\s*video|lyrics?|audio|music\s*video|visualizer|full\s*song|hd|hq|4k|remaster(?:ed)?(?:\s*\d{4})?|prod\.?\s*by\s*[^\)\]]+|mv|m\/v|live\s*performance|explicit|clean)[\)\]]/gi;
  title = title.replace(noisePattern, '');

  // Remove trailing pipe noise (e.g. "Song Name | Official Audio")
  title = title.replace(/\s*\|\s*(official|lyrics?|audio|video|hd|4k).*$/i, '');

  // Extract featured artist noise for cleaner LRCLIB matching
  title = title.replace(/\s*[\(\[]?(?:feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]?/gi, '');

  // Split "Artist - Title" if artist is generic or empty
  const isGenericArtist =
    !artist ||
    /^(unknown artist|youtube|various artists|audius discovery)$/i.test(artist);

  if (isGenericArtist && title.includes(' - ')) {
    const parts = title.split(' - ');
    if (parts.length >= 2) {
      artist = parts[0].trim();
      title = parts.slice(1).join(' - ').trim();
    }
  } else if (artist && title.toLowerCase().startsWith(`${artist.toLowerCase()} - `)) {
    title = title.slice(artist.length + 3).trim();
  }

  title = title.replace(/\s{2,}/g, ' ').trim();
  artist = artist.replace(/\s{2,}/g, ' ').trim();

  return {
    title: title || rawTitle.trim(),
    artist: artist || rawArtist.trim(),
  };
}

/**
 * Estimates syllable count for English/Latin words to produce natural
 * syllable-weighted kinetic word pacing.
 */
function estimateSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleaned) return 1;
  if (cleaned.length <= 3) return 1;

  const trimmed = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/**
 * Interpolates word-level timestamps across a lyric line weighted by syllable count
 * and punctuation pauses.
 */
export function interpolateWords(text: string, startTime: number, endTime: number): LyricWord[] {
  const rawTokens = text.trim().split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) return [];

  const duration = Math.max(0.4, endTime - startTime);
  const weights = rawTokens.map((token) => {
    const syllables = estimateSyllables(token);
    const pauseBonus = /[,;:.!?—]$/.test(token) ? 0.45 : 0;
    return syllables + 0.35 + pauseBonus;
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || rawTokens.length;
  let cursor = startTime;

  return rawTokens.map((token, idx) => {
    const slice = (weights[idx] / totalWeight) * duration;
    const wordStart = cursor;
    const wordEnd = idx === rawTokens.length - 1 ? startTime + duration : cursor + slice;
    cursor = wordEnd;
    return {
      text: token,
      start: Number(wordStart.toFixed(3)),
      end: Number(Math.max(wordStart + 0.08, wordEnd).toFixed(3)),
    };
  });
}

/**
 * Assigns non-overlapping spatial duet lanes when lyric lines overlap in time
 * or carry distinct speaker labels.
 */
export function assignOverlapLanes(lines: Array<Omit<SyncedLyricLine, 'lane'>>): {
  lines: SyncedLyricLine[];
  hasDuetLanes: boolean;
} {
  const sorted = [...lines].sort((a, b) => a.time - b.time || a.endTime - b.endTime);
  const speakerToLane = new Map<string, number>();
  const laneEndTimes: number[] = [];
  let maxLane = 0;

  const assigned: SyncedLyricLine[] = sorted.map((line) => {
    let lane = 0;

    if (line.speaker) {
      const normalized = line.speaker.toLowerCase();
      if (!speakerToLane.has(normalized)) {
        speakerToLane.set(normalized, speakerToLane.size % 3);
      }
      lane = speakerToLane.get(normalized)!;
    } else {
      // Find first free lane whose previous line finished before this line starts
      const freeIndex = laneEndTimes.findIndex((endT) => endT <= line.time + 0.05);
      if (freeIndex !== -1) {
        lane = freeIndex;
      } else {
        lane = Math.min(2, laneEndTimes.length);
      }
    }

    laneEndTimes[lane] = Math.max(laneEndTimes[lane] || 0, line.endTime);
    if (lane > maxLane) maxLane = lane;

    return {
      ...line,
      lane,
    };
  });

  return {
    lines: assigned,
    hasDuetLanes: maxLane > 0,
  };
}

/**
 * Safe minimal parser for Lyricsfile YAML word-synced lyric payloads.
 * Avoids arbitrary YAML deserialization while supporting lines, words, start/end, and speaker/voice tags.
 */
function parseLyricsfileYaml(raw: string): Array<Omit<SyncedLyricLine, 'lane'>> | null {
  if (!/^\s*(?:lyrics|lines)\s*:/m.test(raw) && !raw.includes('words:')) {
    return null;
  }

  const lines: Array<Omit<SyncedLyricLine, 'lane'>> = [];
  const rawRows = raw.split(/\r?\n/);

  let currentLine: {
    time: number;
    endTime: number;
    text: string;
    speaker?: string;
    words: LyricWord[];
  } | null = null;
  let inWords = false;
  let currentWord: { text?: string; start?: number; end?: number } | null = null;

  const flushWord = () => {
    if (currentLine && currentWord && currentWord.text) {
      const start = typeof currentWord.start === 'number' ? currentWord.start : currentLine.time;
      const end = typeof currentWord.end === 'number' ? currentWord.end : start + 0.3;
      currentLine.words.push({
        text: currentWord.text,
        start,
        end: Math.max(start + 0.06, end),
      });
    }
    currentWord = null;
  };

  const flushLine = () => {
    flushWord();
    if (!currentLine) return;
    const text =
      currentLine.text.trim() ||
      currentLine.words.map((w) => w.text).join(' ').trim();
    if (text) {
      const start =
        currentLine.time > 0
          ? currentLine.time
          : currentLine.words[0]?.start ?? 0;
      const end =
        currentLine.endTime > start
          ? currentLine.endTime
          : currentLine.words[currentLine.words.length - 1]?.end ?? start + 3.2;

      const words =
        currentLine.words.length > 0
          ? currentLine.words
          : interpolateWords(text, start, end);

      lines.push({
        time: start,
        endTime: end,
        text,
        speaker: currentLine.speaker,
        words,
        isInterpolated: currentLine.words.length === 0,
      });
    }
    currentLine = null;
    inWords = false;
  };

  const parseTimestamp = (value: string): number | null => {
    const clean = value.replace(/["']/g, '').trim();
    const numeric = Number(clean);
    if (Number.isFinite(numeric)) {
      return numeric > 1000 ? numeric / 1000 : numeric;
    }
    const mmss = clean.match(/^(\d+):(\d+(?:\.\d+)?)$/);
    if (mmss) {
      return Number(mmss[1]) * 60 + Number(mmss[2]);
    }
    return null;
  };

  for (const row of rawRows) {
    const trimmed = row.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed === '---') continue;

    // Detect start of a line entry
    if (/^-\s*(?:text|start|time|speaker|voice)\s*:/.test(trimmed)) {
      const indent = row.search(/\S/);
      if (inWords && indent >= 6) {
        flushWord();
        currentWord = {};
      } else {
        flushLine();
        currentLine = { time: 0, endTime: 0, text: '', words: [] };
      }
      const afterDash = trimmed.slice(1).trim();
      const kv = afterDash.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
      if (kv) {
        const [, k, vRaw] = kv;
        const v = vRaw.replace(/^["']|["']$/g, '').trim();
        if (currentWord) {
          if (k === 'text' || k === 'word') currentWord.text = v;
          if (k === 'start' || k === 'time') currentWord.start = parseTimestamp(v) ?? undefined;
          if (k === 'end') currentWord.end = parseTimestamp(v) ?? undefined;
        } else if (currentLine) {
          if (k === 'text') currentLine.text = v;
          if (k === 'speaker' || k === 'voice') currentLine.speaker = v;
          if (k === 'start' || k === 'time') currentLine.time = parseTimestamp(v) ?? 0;
          if (k === 'end') currentLine.endTime = parseTimestamp(v) ?? 0;
        }
      }
      continue;
    }

    if (!currentLine) continue;

    if (/^words\s*:/.test(trimmed)) {
      inWords = true;
      continue;
    }

    if (inWords && trimmed.startsWith('-')) {
      flushWord();
      currentWord = {};
      const afterDash = trimmed.slice(1).trim();
      const kv = afterDash.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
      if (kv) {
        const [, k, vRaw] = kv;
        const v = vRaw.replace(/^["']|["']$/g, '').trim();
        if (k === 'text' || k === 'word') currentWord.text = v;
        if (k === 'start' || k === 'time') currentWord.start = parseTimestamp(v) ?? undefined;
        if (k === 'end') currentWord.end = parseTimestamp(v) ?? undefined;
      }
      continue;
    }

    const kv = trimmed.match(/^([a-zA-Z_]+)\s*:\s*(.*)$/);
    if (kv) {
      const [, k, vRaw] = kv;
      const v = vRaw.replace(/^["']|["']$/g, '').trim();
      if (currentWord && inWords) {
        if (k === 'text' || k === 'word') currentWord.text = v;
        if (k === 'start' || k === 'time') currentWord.start = parseTimestamp(v) ?? undefined;
        if (k === 'end') currentWord.end = parseTimestamp(v) ?? undefined;
      } else {
        if (k === 'text') currentLine.text = v;
        if (k === 'speaker' || k === 'voice') currentLine.speaker = v;
        if (k === 'start' || k === 'time') currentLine.time = parseTimestamp(v) ?? 0;
        if (k === 'end') currentLine.endTime = parseTimestamp(v) ?? 0;
      }
    }
  }

  flushLine();
  return lines.length > 0 ? lines : null;
}

/**
 * Parses standard LRC and enhanced word-synced LRC (`<mm:ss.xx>word`),
 * also extracting optional duet prefixes (`v1:` / `v2:` / `[Lead]:`).
 */
function parseLrc(raw: string, trackDuration: number): {
  lines: Array<Omit<SyncedLyricLine, 'lane'>>;
  enhanced: boolean;
} {
  const entries: Array<{
    time: number;
    rawText: string;
    speaker?: string;
    inlineWords?: LyricWord[];
  }> = [];

  let foundEnhanced = false;
  const lineTagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const wordTagRegex = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;

  for (const rawLine of raw.split(/\r?\n/)) {
    const timestamps: number[] = [];
    lineTagRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = lineTagRegex.exec(rawLine)) !== null) {
      const mins = Number(m[1]);
      const secs = Number(m[2]);
      const fracStr = m[3] || '0';
      const frac = Number(fracStr) / Math.pow(10, fracStr.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length === 0) continue;

    let body = rawLine.replace(lineTagRegex, '').trim();
    if (!body) continue;

    // Extract optional speaker tag like "v1: ..." or "v2: ..."
    let speaker: string | undefined;
    const speakerMatch = body.match(/^(v\d+|[A-Za-z][A-Za-z0-9 ]{0,12}):\s+(.+)$/);
    if (speakerMatch && !body.includes('<')) {
      speaker = speakerMatch[1].trim();
      body = speakerMatch[2].trim();
    }

    // Check for enhanced word-level timestamps <mm:ss.xx>word
    let inlineWords: LyricWord[] | undefined;
    if (wordTagRegex.test(body)) {
      foundEnhanced = true;
      wordTagRegex.lastIndex = 0;
      const parsedWords: Array<{ start: number; text: string }> = [];
      let wm: RegExpExecArray | null;
      while ((wm = wordTagRegex.exec(body)) !== null) {
        const wMin = Number(wm[1]);
        const wSec = Number(wm[2]);
        const wFracStr = wm[3] || '0';
        const wFrac = Number(wFracStr) / Math.pow(10, wFracStr.length);
        const wordText = wm[4].trim();
        if (wordText) {
          parsedWords.push({ start: wMin * 60 + wSec + wFrac, text: wordText });
        }
      }
      if (parsedWords.length > 0) {
        inlineWords = parsedWords.map((w, idx) => {
          const nextStart = parsedWords[idx + 1]?.start ?? w.start + 0.55;
          return {
            text: w.text,
            start: Number(w.start.toFixed(3)),
            end: Number(Math.max(w.start + 0.08, nextStart).toFixed(3)),
          };
        });
        body = inlineWords.map((w) => w.text).join(' ');
      }
    }

    for (const time of timestamps) {
      entries.push({ time, rawText: body, speaker, inlineWords });
    }
  }

  entries.sort((a, b) => a.time - b.time);

  const lines: Array<Omit<SyncedLyricLine, 'lane'>> = entries.map((entry, idx) => {
    const nextTime = entries[idx + 1]?.time;
    const fallbackEnd =
      trackDuration > entry.time ? Math.min(trackDuration, entry.time + 5) : entry.time + 3.8;
    const endTime = nextTime && nextTime > entry.time ? Math.min(nextTime, entry.time + 7.5) : fallbackEnd;

    const hasInline = Boolean(entry.inlineWords && entry.inlineWords.length > 0);
    const words = hasInline
      ? entry.inlineWords!
      : interpolateWords(entry.rawText, entry.time, endTime);

    return {
      time: Number(entry.time.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      text: entry.rawText,
      speaker: entry.speaker,
      words,
      isInterpolated: !hasInline,
    };
  });

  return { lines, enhanced: foundEnhanced };
}

function parsePlainLyrics(raw: string, trackDuration: number): Array<Omit<SyncedLyricLine, 'lane'>> {
  const rows = raw
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);
  if (rows.length === 0) return [];

  const duration = Math.max(rows.length * 3, trackDuration > 15 ? trackDuration * 0.9 : rows.length * 3.5);
  const step = duration / rows.length;

  return rows.map((text, idx) => {
    const start = idx * step;
    const end = start + Math.max(1.8, step * 0.92);
    return {
      time: Number(start.toFixed(3)),
      endTime: Number(end.toFixed(3)),
      text,
      words: interpolateWords(text, start, end),
      isInterpolated: true,
    };
  });
}

export class LyricsClient {
  private cache = new Map<string, { value: LyricsResult; expiresAt: number }>();

  private cacheKey(title: string, artist: string, duration: number): string {
    return `${artist.toLowerCase()}::${title.toLowerCase()}::${Math.round(duration || 0)}`;
  }

  private async fetchLrcLibJson<T>(url: string): Promise<T | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await safeFetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'GlassnotePlayer/1.0 (https://lrclib.net)',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      clearTimeout(timeout);
      return null;
    }
  }

  private buildResult(
    record: LrcLibRecord,
    cleanedTitle: string,
    cleanedArtist: string,
    duration: number
  ): LyricsResult | null {
    const effectiveDuration = record.duration || duration || 180;

    if (record.syncedLyrics && record.syncedLyrics.trim()) {
      // Tier 1: Native word-synced Lyricsfile YAML
      const yamlLines = parseLyricsfileYaml(record.syncedLyrics);
      if (yamlLines && yamlLines.length > 0) {
        const laned = assignOverlapLanes(yamlLines);
        return {
          lines: laned.lines,
          source: 'lrclib-yaml',
          hasDuetLanes: laned.hasDuetLanes,
          cleanedTitle,
          cleanedArtist,
          cached: false,
        };
      }

      // Tier 2: Enhanced or Standard LRC with syllable-weighted word interpolation
      const parsed = parseLrc(record.syncedLyrics, effectiveDuration);
      if (parsed.lines.length > 0) {
        const laned = assignOverlapLanes(parsed.lines);
        return {
          lines: laned.lines,
          source: parsed.enhanced ? 'lrclib-enhanced' : 'lrclib-lrc',
          hasDuetLanes: laned.hasDuetLanes,
          cleanedTitle,
          cleanedArtist,
          cached: false,
        };
      }
    }

    // Tier 3: Plain lyrics smoothly interpolated
    if (record.plainLyrics && record.plainLyrics.trim()) {
      const plainLines = parsePlainLyrics(record.plainLyrics, effectiveDuration);
      if (plainLines.length > 0) {
        const laned = assignOverlapLanes(plainLines);
        return {
          lines: laned.lines,
          source: 'lrclib-plain',
          hasDuetLanes: false,
          cleanedTitle,
          cleanedArtist,
          cached: false,
        };
      }
    }

    return null;
  }

  async getLyrics(rawTitle: string, rawArtist: string, rawDuration = 0): Promise<LyricsResult> {
    const cleaned = cleanTrackMetadata(rawTitle, rawArtist);
    const key = this.cacheKey(cleaned.title, cleaned.artist, rawDuration);

    const existing = this.cache.get(key);
    if (existing && existing.expiresAt > Date.now()) {
      return { ...existing.value, cached: true };
    }

    // Tier 1: Direct LRCLIB exact match with cleaned metadata
    const params = new URLSearchParams({
      track_name: cleaned.title,
      artist_name: cleaned.artist,
    });
    if (rawDuration > 5) {
      params.set('duration', String(Math.round(rawDuration)));
    }

    const exact = await this.fetchLrcLibJson<LrcLibRecord>(`${LRCLIB_BASE}/get?${params.toString()}`);
    if (exact) {
      const built = this.buildResult(exact, cleaned.title, cleaned.artist, rawDuration);
      if (built) {
        this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
        return built;
      }
    }

    // Tier 2: LRCLIB fuzzy search using cleaned title & artist
    const searchQuery = [cleaned.artist, cleaned.title].filter(Boolean).join(' ');
    const results = await this.fetchLrcLibJson<LrcLibRecord[]>(
      `${LRCLIB_BASE}/search?q=${encodeURIComponent(searchQuery)}`
    );

    if (Array.isArray(results) && results.length > 0) {
      const sorted = [...results].sort((a, b) => {
        const aSync = a.syncedLyrics ? 100 : a.plainLyrics ? 10 : 0;
        const bSync = b.syncedLyrics ? 100 : b.plainLyrics ? 10 : 0;
        const aDurDiff = rawDuration > 5 && a.duration ? Math.abs(a.duration - rawDuration) : 15;
        const bDurDiff = rawDuration > 5 && b.duration ? Math.abs(b.duration - rawDuration) : 15;
        return bSync - bDurDiff - (aSync - aDurDiff);
      });

      for (const candidate of sorted.slice(0, 3)) {
        const built = this.buildResult(candidate, cleaned.title, cleaned.artist, rawDuration);
        if (built) {
          this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
          return built;
        }
      }
    }

    // Tier 3: Retry search using title only (helps for YouTube uploads with channel names)
    if (cleaned.title && cleaned.title !== searchQuery) {
      const titleResults = await this.fetchLrcLibJson<LrcLibRecord[]>(
        `${LRCLIB_BASE}/search?track_name=${encodeURIComponent(cleaned.title)}`
      );
      if (Array.isArray(titleResults) && titleResults.length > 0) {
        const synced = titleResults.find((r) => Boolean(r.syncedLyrics)) || titleResults[0];
        const built = this.buildResult(synced, cleaned.title, cleaned.artist, rawDuration);
        if (built) {
          this.cache.set(key, { value: built, expiresAt: Date.now() + CACHE_TTL_MS });
          return built;
        }
      }
    }

    const empty: LyricsResult = {
      lines: [],
      source: 'none',
      hasDuetLanes: false,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist,
      cached: false,
    };
    this.cache.set(key, { value: empty, expiresAt: Date.now() + 15 * 60 * 1000 });
    return empty;
  }
}

export const lyricsClient = new LyricsClient();
