import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Modality, Type } from '@google/genai';
import { handleAudioProxy, sanitizeRangeHeader, safeFetch } from './server/proxy';
import { audiusClient } from './server/audiusClient';
import { youtubeClient } from './server/youtubeClient';
import { lyricsClient, cleanTrackMetadata, interpolateWords, assignOverlapLanes } from './server/lyricsClient';
import { Readable } from 'node:stream';

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is missing.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// --- Glassnote Core Engine Routes ---

// Secure HTTPS-only proxy with private/loopback IP blocking and Range sanitization
app.get('/api/proxy', handleAudioProxy);
app.head('/api/proxy', handleAudioProxy);

// Audius REST v1 (zero-key, discovery-host failover)
app.get('/api/audius/trending', async (req, res) => {
  try {
    const genre = typeof req.query.genre === 'string' ? req.query.genre : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 24;
    const result = await audiusClient.getTrending(genre, Number.isFinite(limit) ? limit : 24);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audius trending request failed.';
    res.status(502).json({ error: message, tracks: [] });
  }
});

app.get('/api/audius/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      return res.json({ tracks: [], host: '' });
    }
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const result = await audiusClient.searchTracks(q, Number.isFinite(limit) ? limit : 20);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Audius search failed.';
    res.status(502).json({ error: message, tracks: [] });
  }
});

app.get('/api/audius/stream/:id', async (req, res) => {
  try {
    const proxied = await audiusClient.getTrackStreamUrl(req.params.id);
    res.redirect(302, proxied);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to resolve Audius stream.';
    res.status(400).json({ error: message });
  }
});

// YouTube Client (argv-only yt-dlp with 3h stream cache + public Piped API fallback)
app.get('/api/youtube/trending', async (req, res) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : 'All';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const result = await youtubeClient.getTrending(category, Number.isFinite(limit) ? limit : 20);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'YouTube trending failed.';
    res.status(502).json({ error: message, tracks: [] });
  }
});

app.get('/api/youtube/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) {
      return res.json({ tracks: [], resolver: 'piped' });
    }
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 15;
    const result = await youtubeClient.search(q, Number.isFinite(limit) ? limit : 15);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'YouTube search failed.';
    res.status(502).json({ error: message, tracks: [] });
  }
});

app.get('/api/youtube/stream/:id', async (req, res) => {
  const controller = new AbortController();
  const onClose = () => controller.abort();
  req.on('close', onClose);

  try {
    const resolved = await youtubeClient.resolveAudioStream(req.params.id);

    if (req.query.mode === 'json') {
      res.json({
        streamUrl: `/api/proxy?url=${encodeURIComponent(resolved.rawUrl)}`,
        resolver: resolved.resolver,
        cached: resolved.cached,
      });
      return;
    }

    const headers: Record<string, string> = {
      'User-Agent': 'GlassnoteAudioProxy/1.0',
      Accept: 'audio/*,*/*;q=0.8',
    };
    const sanitizedRange = sanitizeRangeHeader(
      typeof req.headers.range === 'string' ? req.headers.range : undefined
    );
    if (sanitizedRange) {
      headers.Range = sanitizedRange;
    }

    const upstream = await safeFetch(
      resolved.rawUrl,
      { method: 'GET', headers, signal: controller.signal },
      { requireMediaType: true }
    );

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).json({ error: `Upstream audio returned ${upstream.status}.` });
      return;
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'audio/mp4');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Stream-Resolver', resolved.resolver);

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (!upstream.body) {
      res.end();
      return;
    }

    const stream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
    stream.on('error', () => {
      if (!res.headersSent) res.status(502).json({ error: 'Audio stream interrupted.' });
      else res.end();
    });
    stream.pipe(res);
  } catch (err: unknown) {
    if (controller.signal.aborted && req.destroyed) return;
    const message = err instanceof Error ? err.message : 'YouTube stream resolution failed.';
    if (!res.headersSent) {
      const isBadId = message.includes('Invalid YouTube video ID');
      res.status(isBadId ? 400 : 502).json({ error: message });
    }
  } finally {
    req.off('close', onClose);
  }
});

// Unified Search (Audius + YouTube in parallel)
app.get('/api/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const source = typeof req.query.source === 'string' ? req.query.source : 'all';

  if (!q) {
    return res.json({ tracks: [], audiusCount: 0, youtubeCount: 0, youtubeResolver: 'piped' });
  }

  const [audiusResult, youtubeResult] = await Promise.allSettled([
    source === 'youtube' ? Promise.resolve({ tracks: [], host: '' }) : audiusClient.searchTracks(q, 16),
    source === 'audius' ? Promise.resolve({ tracks: [], resolver: 'piped' as const }) : youtubeClient.search(q, 12),
  ]);

  const audiusTracks = audiusResult.status === 'fulfilled' ? audiusResult.value.tracks : [];
  const youtubeTracks = youtubeResult.status === 'fulfilled' ? youtubeResult.value.tracks : [];
  const youtubeResolver =
    youtubeResult.status === 'fulfilled' ? youtubeResult.value.resolver : 'piped';

  // Interleave results nicely when source === 'all'
  const merged = [];
  const maxLen = Math.max(audiusTracks.length, youtubeTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (audiusTracks[i]) merged.push(audiusTracks[i]);
    if (youtubeTracks[i]) merged.push(youtubeTracks[i]);
  }

  res.json({
    tracks: source === 'audius' ? audiusTracks : source === 'youtube' ? youtubeTracks : merged,
    audiusCount: audiusTracks.length,
    youtubeCount: youtubeTracks.length,
    youtubeResolver,
  });
});

// Multi-tier LRCLIB Lyrics Client
app.post('/api/lyrics', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
    const duration = typeof req.body?.duration === 'number' ? req.body.duration : 0;

    if (!title) {
      return res.status(400).json({ error: 'Track title is required.' });
    }

    const result = await lyricsClient.getLyrics(title, artist, duration);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Lyrics lookup failed.';
    res.status(502).json({ error: message, lines: [], source: 'none', hasDuetLanes: false });
  }
});

app.get('/api/engine/status', async (_req, res) => {
  await youtubeClient.checkYtDlp();
  res.json({
    youtube: youtubeClient.getStatus(),
    audius: { mode: 'rest-v1-failover' },
    lyrics: { mode: 'lrclib-multi-tier' },
    proxy: { scheme: 'https-only', ipFilter: 'private-loopback-blocked', rangeSanitization: true },
  });
});

// --- Gemini Endpoints (Trivia, Fallback Synced Lyrics, DJ Intro) ---

app.post('/api/gemini/trivia', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const prompt = `Tell me 3 fascinating, short, and obscure facts about the song "${cleaned.title}" by "${cleaned.artist}". Keep it under 100 words. Return plain text only.`;
    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
    });
    res.json({ text: response.text || 'Could not generate trivia.' });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to generate trivia.';
    console.error('Gemini Trivia Error:', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/lyrics', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
    const duration = typeof req.body?.duration === 'number' ? req.body.duration : 180;
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const songDuration = Math.round(duration || 180);
    const prompt = `Provide synced lyrics for the song "${cleaned.title}" by "${cleaned.artist}".
The song duration is approximately ${songDuration} seconds.
Return a JSON array of objects, each with "time" (number in seconds) and "text" (string).
Distribute the lines smoothly across ${songDuration} seconds.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              time: { type: Type.NUMBER, description: 'Start time of the lyric line in seconds' },
              text: { type: Type.STRING, description: 'Lyric text' },
            },
            required: ['time', 'text'],
          },
        },
      },
    });

    if (!response.text) {
      return res.json({ lyrics: [], lines: [], source: 'none' });
    }
    const rawLyrics = JSON.parse(response.text) as Array<{ time: number; text: string }>;
    const enriched = rawLyrics.map((entry, idx) => {
      const nextTime = rawLyrics[idx + 1]?.time;
      const endTime = nextTime && nextTime > entry.time ? Math.min(nextTime, entry.time + 7) : entry.time + 3.8;
      return {
        time: entry.time,
        endTime,
        text: entry.text,
        words: interpolateWords(entry.text, entry.time, endTime),
        isInterpolated: true,
      };
    });
    const laned = assignOverlapLanes(enriched);
    res.json({
      lyrics: rawLyrics,
      lines: laned.lines,
      source: 'ai-fallback',
      hasDuetLanes: laned.hasDuetLanes,
      cleanedTitle: cleaned.title,
      cleanedArtist: cleaned.artist,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch lyrics.';
    console.error('Gemini Lyrics Error:', message);
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/dj-intro', async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const artist = typeof req.body?.artist === 'string' ? req.body.artist.trim() : '';
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const cleaned = cleanTrackMetadata(title, artist);
    const ai = getAiClient();
    const scriptPrompt = `You are a charismatic radio DJ. Write a very short, high-energy, 1-sentence intro (max 15 words) for the song "${cleaned.title}" by "${cleaned.artist}". Do not include quotes.`;
    const textResponse = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: scriptPrompt,
    });

    const script = textResponse.text;
    if (!script) {
      return res.status(500).json({ error: 'No DJ script generated.' });
    }

    let audioData: string | undefined;
    try {
      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.1-flash-tts-preview',
        contents: [{ parts: [{ text: script }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Fenrir' },
            },
          },
        },
      });
      audioData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    } catch {
      // Return text script without audio if TTS fails
    }

    res.json({ text: script, audioData });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to generate DJ intro.';
    console.error('Gemini DJ Error:', message);
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
