"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json());
var getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY environment variable is missing.");
  }
  return new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
};
app.post("/api/gemini/trivia", async (req, res) => {
  try {
    const { title, artist } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const ai = getAiClient();
    const prompt = `Tell me 3 fascinating, short, and obscure facts about the song "${title}" by "${artist}". Keep it under 100 words. Return plain text only.`;
    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt
    });
    res.json({ text: response.text || "Could not generate trivia." });
  } catch (error) {
    console.error("Gemini Trivia Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate trivia." });
  }
});
app.post("/api/gemini/lyrics", async (req, res) => {
  try {
    const { title, artist, duration } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const ai = getAiClient();
    const songDuration = Math.round(duration || 180);
    const prompt = `Find or generate synced lyrics for the song "${title}" by "${artist}". 
The song duration is approximately ${songDuration} seconds. 
Provide the lyrics formatted as a JSON array of objects, where each object has "time" (number in seconds) and "text" (string). 
Evenly distribute the lines across the ${songDuration} seconds.`;
    const response = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: import_genai.Type.ARRAY,
          items: {
            type: import_genai.Type.OBJECT,
            properties: {
              time: { type: import_genai.Type.NUMBER, description: "Start time of the lyric line in seconds" },
              text: { type: import_genai.Type.STRING, description: "Lyric text" }
            },
            required: ["time", "text"]
          }
        }
      }
    });
    if (!response.text) {
      return res.json({ lyrics: [] });
    }
    const lyrics = JSON.parse(response.text);
    res.json({ lyrics });
  } catch (error) {
    console.error("Gemini Lyrics Error:", error);
    res.status(500).json({ error: error.message || "Failed to fetch lyrics." });
  }
});
app.post("/api/gemini/dj-intro", async (req, res) => {
  try {
    const { title, artist } = req.body;
    if (!title || !artist) {
      return res.status(400).json({ error: "Title and artist are required." });
    }
    const ai = getAiClient();
    const scriptPrompt = `You are a charismatic radio DJ. Write a very short, high-energy, 1-sentence intro (max 15 words) for the song "${title}" by "${artist}". Do not include quotes.`;
    const textResponse = await ai.models.generateContent({
      model: "gemini-3.6-flash",
      contents: scriptPrompt
    });
    const script = textResponse.text;
    if (!script) {
      return res.status(500).json({ error: "No DJ script generated." });
    }
    let audioData;
    try {
      const ttsResponse = await ai.models.generateContent({
        model: "gemini-3.1-flash-tts-preview",
        contents: [{ parts: [{ text: script }] }],
        config: {
          responseModalities: [import_genai.Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Fenrir" }
            }
          }
        }
      });
      audioData = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    } catch (ttsErr) {
      console.warn("TTS generation failed, returning script only:", ttsErr);
    }
    res.json({ text: script, audioData });
  } catch (error) {
    console.error("Gemini DJ Error:", error);
    res.status(500).json({ error: error.message || "Failed to generate DJ intro." });
  }
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*all", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
