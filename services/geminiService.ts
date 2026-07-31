import { GeminiResponse, LyricLine } from "../types";

export const generateTrackTrivia = async (title: string, artist: string): Promise<string> => {
  try {
    const res = await fetch("/api/gemini/trivia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, artist }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate trivia.");
    }

    const data = await res.json();
    return data.text || "Could not generate trivia.";
  } catch (error) {
    console.error("Gemini Trivia Error:", error);
    throw new Error("Failed to generate trivia.");
  }
};

export const fetchLyrics = async (title: string, artist: string, duration: number): Promise<LyricLine[]> => {
  try {
    const res = await fetch("/api/gemini/lyrics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, artist, duration }),
    });

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    return data.lyrics || [];
  } catch (error) {
    console.error("Gemini Lyrics Error:", error);
    return [];
  }
};

export const generateDJIntro = async (title: string, artist: string): Promise<GeminiResponse> => {
  try {
    const res = await fetch("/api/gemini/dj-intro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, artist }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate DJ intro.");
    }

    const data = await res.json();
    return {
      text: data.text,
      audioData: data.audioData,
    };
  } catch (error) {
    console.error("Gemini DJ Error:", error);
    throw new Error("Failed to generate DJ intro.");
  }
};

/**
 * Decodes raw PCM audio data from a base64 string.
 * Gemini TTS returns headerless 16-bit PCM at 24000Hz.
 */
export const decodeAudioData = async (base64: string, audioContext: AudioContext): Promise<AudioBuffer> => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Convert Uint8Array to Int16Array (16-bit PCM)
  const dataInt16 = new Int16Array(bytes.buffer);
  const numChannels = 1;
  const sampleRate = 24000;
  const frameCount = dataInt16.length / numChannels;
  const buffer = audioContext.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      // Normalize Int16 range [-32768, 32767] to Float32 range [-1.0, 1.0]
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
};
