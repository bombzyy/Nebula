import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Modality, Type } from '@google/genai';

const app = express();
const PORT = 3000;

app.use(express.json());

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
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

// API endpoints
app.post('/api/gemini/trivia', async (req, res) => {
  try {
    const { title, artist } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const ai = getAiClient();
    const prompt = `Tell me 3 fascinating, short, and obscure facts about the song "${title}" by "${artist}". Keep it under 100 words. Return plain text only.`;
    const response = await ai.models.generateContent({
      model: 'gemini-3.6-flash',
      contents: prompt,
    });
    res.json({ text: response.text || 'Could not generate trivia.' });
  } catch (error: any) {
    console.error('Gemini Trivia Error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate trivia.' });
  }
});

app.post('/api/gemini/lyrics', async (req, res) => {
  try {
    const { title, artist, duration } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const ai = getAiClient();
    const songDuration = Math.round(duration || 180);
    const prompt = `Find or generate synced lyrics for the song "${title}" by "${artist}". 
The song duration is approximately ${songDuration} seconds. 
Provide the lyrics formatted as a JSON array of objects, where each object has "time" (number in seconds) and "text" (string). 
Evenly distribute the lines across the ${songDuration} seconds.`;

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
      return res.json({ lyrics: [] });
    }
    const lyrics = JSON.parse(response.text);
    res.json({ lyrics });
  } catch (error: any) {
    console.error('Gemini Lyrics Error:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch lyrics.' });
  }
});

app.post('/api/gemini/dj-intro', async (req, res) => {
  try {
    const { title, artist } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: 'Title and artist are required.' });
    }
    const ai = getAiClient();
    const scriptPrompt = `You are a charismatic radio DJ. Write a very short, high-energy, 1-sentence intro (max 15 words) for the song "${title}" by "${artist}". Do not include quotes.`;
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
    } catch (ttsErr) {
      console.warn('TTS generation failed, returning script only:', ttsErr);
    }

    res.json({ text: script, audioData });
  } catch (error: any) {
    console.error('Gemini DJ Error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate DJ intro.' });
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
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
