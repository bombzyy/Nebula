export interface LyricWord {
  text: string;
  start: number;
  end: number;
}

export interface LyricLine {
  time: number; // seconds
  endTime?: number;
  text: string;
  words?: LyricWord[];
  speaker?: string;
  lane?: number;
  isInterpolated?: boolean;
}

export type LyricsSource =
  | 'lrclib-yaml'
  | 'lrclib-enhanced'
  | 'lrclib-lrc'
  | 'lrclib-plain'
  | 'ai-fallback'
  | 'none';

export interface LyricsMeta {
  source: LyricsSource;
  hasDuetLanes: boolean;
  cleanedTitle: string;
  cleanedArtist: string;
  cached?: boolean;
}

export type TrackSource = 'local' | 'audius' | 'youtube';

export interface Track {
  id: string;
  source: TrackSource;
  file?: File;
  title: string;
  artist: string;
  album: string;
  genre?: string;
  url: string;
  artworkUrl?: string;
  duration: number;
  playCount?: number;
  isLiked: boolean;
  lyrics?: LyricLine[];
  lyricsMeta?: LyricsMeta;
}

export enum PlayState {
  STOPPED = 0,
  PLAYING = 1,
  PAUSED = 2,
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
  isLightMode: boolean;
  crossfadeDuration: number; // in seconds
  showNavBar: boolean;
  playerThemeMode: 'solid' | 'adaptive';
  adaptiveBrightness: number; // 0-100
  adaptiveSaturation: number; // 0-100
  enableAmbientEffect: boolean;
  kineticIntensity: 'subtle' | 'expressive';
  equalizer: EqualizerSettings;
}

export type AppView = 'discover' | 'search' | 'library' | 'settings';
export type LibraryTab = 'songs' | 'albums' | 'artists' | 'liked';
export type SearchSourceFilter = 'all' | 'audius' | 'youtube';
