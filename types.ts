
export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface Track {
  id: string;
  file: File;
  title: string;
  artist: string;
  album: string;
  url: string;
  duration: number;
  isLiked: boolean;
  lyrics?: LyricLine[];
}

export enum PlayState {
  STOPPED,
  PLAYING,
  PAUSED
}

export interface AIState {
  isLoading: boolean;
  error: string | null;
  generatedText: string | null;
  isPlayingVoice: boolean;
  isFetchingLyrics: boolean;
}

export type VisualizerMode = 'bars' | 'wave' | 'circle';

export interface GeminiResponse {
  text?: string;
  audioData?: string; // base64
}

export type Theme = 'midnight' | 'burgundy' | 'forest' | 'ocean';

export interface EqualizerSettings {
  bass: number; // -10 to 10
  mid: number;  // -10 to 10
  treble: number; // -10 to 10
  is3DMode: boolean;
  preset: string;
}

export interface AppSettings {
  theme: Theme;
  isLightMode: boolean; // New Light Mode
  crossfadeDuration: number; // in seconds
  showNavBar: boolean;
  playerThemeMode: 'solid' | 'adaptive';
  // New Adaptive Settings
  adaptiveBrightness: number; // 0-100
  adaptiveSaturation: number; // 0-100
  enableAmbientEffect: boolean;
  equalizer: EqualizerSettings;
}

export type LibraryTab = 'songs' | 'albums' | 'artists' | 'liked';
