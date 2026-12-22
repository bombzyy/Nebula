import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Settings as SettingsIcon,
  Plus,
  Play,
  Pause,
  Disc,
  Compass,
  Search,
  Library,
  Loader2,
  X,
} from 'lucide-react';

import DiscoverView, { DiscoverSource } from './components/DiscoverView';
import SearchView from './components/SearchView';
import LibraryView from './components/LibraryView';
import SettingsView from './components/SettingsView';
import FullPlayer from './components/FullPlayer';
import Visualizer from './components/Visualizer';
import SplashScreen from './components/SplashScreen';

import {
  Track,
  AppSettings,
  AIState,
  EqualizerSettings,
  AppView,
  PlayState,
} from './types';
import { useCrossfadePlayer } from './hooks/useCrossfadePlayer';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import { useAudioProcessing } from './hooks/useAudioProcessing';
import { generateDJIntro, decodeAudioData } from './services/geminiService';
import {
  fetchAudiusTrending,
  fetchYouTubeTrending,
  fetchSyncedLyrics,
  fetchEngineStatus,
  extractYouTubeVideoId,
} from './services/glassnoteService';

const YOUTUBE_CATEGORIES = ['All', 'Hindi', 'Pop', 'Hip-Hop', 'Lo-Fi', 'Electronic', 'Indie', 'Punjabi'];
const AUDIUS_GENRES = ['All', 'Electronic', 'Hip-Hop/Rap', 'Lo-Fi', 'Ambient', 'Pop', 'House', 'R&B/Soul'];
const STORAGE_LIKED_KEY = 'nebula_liked_tracks_v1';
const STORAGE_SETTINGS_KEY = 'nebula_settings_v2';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'burgundy',
  isLightMode: false,
  crossfadeDuration: 3,
  showNavBar: true,
  playerThemeMode: 'solid',
  adaptiveBrightness: 25,
  adaptiveSaturation: 40,
  enableAmbientEffect: true,
  kineticIntensity: 'expressive',
  equalizer: {
    bass: 0,
    mid: 0,
    treble: 0,
    is3DMode: false,
    preset: 'flat',
  },
};

const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [fadeSplash, setFadeSplash] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('discover');
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [showYouTubeVideo, setShowYouTubeVideo] = useState(false);
  const [repeatMode, setRepeatMode] = useState(false);
  const [hasYtDlp, setHasYtDlp] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SETTINGS_KEY);
      if (saved) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [savedRemoteTracks, setSavedRemoteTracks] = useState<Track[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_LIKED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Track[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [localTracks, setLocalTracks] = useState<Track[]>([]);

  // Discover feed (defaults to YouTube Music)
  const [discoverSource, setDiscoverSource] = useState<DiscoverSource>('youtube');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [isLoadingTrending, setIsLoadingTrending] = useState(true);
  const [trendingError, setTrendingError] = useState<string | null>(null);

  // Unified playback engine mode
  const [playbackEngine, setPlaybackEngine] = useState<'html5' | 'youtube'>('html5');
  const [queue, setQueue] = useState<Track[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);

  const [aiState, setAiState] = useState<AIState>({
    isLoading: false,
    error: null,
    generatedText: null,
    isPlayingVoice: false,
    isFetchingLyrics: false,
  });

  const aiVoiceContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    fetchEngineStatus().then((status) => {
      if (status?.youtube?.engine === 'yt-dlp') setHasYtDlp(true);
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_LIKED_KEY,
        JSON.stringify(savedRemoteTracks.filter((t) => t.source !== 'local' && t.isLiked))
      );
    } catch {
      // ignore
    }
  }, [savedRemoteTracks]);

  useEffect(() => {
    const timer = setTimeout(() => setFadeSplash(true), 1600);
    return () => clearTimeout(timer);
  }, []);

  const likedIds = useMemo(() => {
    const ids = new Set<string>();
    savedRemoteTracks.forEach((t) => {
      if (t.isLiked) ids.add(t.id);
    });
    localTracks.forEach((t) => {
      if (t.isLiked) ids.add(t.id);
    });
    return ids;
  }, [savedRemoteTracks, localTracks]);

  const libraryTracks = useMemo(() => {
    const seen = new Set<string>();
    const combined: Track[] = [];
    [...localTracks, ...savedRemoteTracks].forEach((t) => {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        combined.push(t);
      }
    });
    return combined;
  }, [localTracks, savedRemoteTracks]);

  const loadTrending = useCallback(
    async (src: DiscoverSource, genre: string) => {
      setIsLoadingTrending(true);
      setTrendingError(null);
      try {
        if (src === 'youtube') {
          const res = await fetchYouTubeTrending(genre, likedIds, 20);
          setTrendingTracks(res.tracks);
        } else {
          const res = await fetchAudiusTrending(genre, likedIds, 24);
          setTrendingTracks(res.tracks);
        }
      } catch (err: unknown) {
        setTrendingError(
          err instanceof Error
            ? err.message
            : src === 'youtube'
              ? 'Unable to load YouTube Music.'
              : 'Unable to reach Audius discovery hosts.'
        );
      } finally {
        setIsLoadingTrending(false);
      }
    },
    [likedIds]
  );

  useEffect(() => {
    loadTrending(discoverSource, selectedGenre);
  }, [discoverSource, selectedGenre]);

  const handleSelectDiscoverSource = (src: DiscoverSource) => {
    if (src === discoverSource) return;
    setDiscoverSource(src);
    setSelectedGenre('All');
    setTrendingTracks([]);
  };

  const hydratedTrending = useMemo(
    () => trendingTracks.map((t) => ({ ...t, isLiked: likedIds.has(t.id) })),
    [trendingTracks, likedIds]
  );

  const html5 = useCrossfadePlayer(settings.crossfadeDuration);
  const yt = useYouTubePlayer();
  const { getFrequencyData } = useAudioProcessing(html5.audioElements, settings.equalizer);

  const playState = playbackEngine === 'youtube' ? yt.playState : html5.playState;
  const isBuffering = playbackEngine === 'youtube' ? yt.isBuffering : html5.isBuffering;
  const playbackError = playbackEngine === 'youtube' ? yt.error : html5.playbackError;
  const currentTime = playbackEngine === 'youtube' ? yt.currentTime : html5.currentTime;
  const duration = playbackEngine === 'youtube' ? yt.duration : html5.duration;
  const isPlaying = playState === PlayState.PLAYING;
  const volume = html5.volume;

  const setUnifiedVolume = useCallback(
    (val: number) => {
      html5.setVolume(val);
      yt.setVolume(val);
    },
    [html5, yt]
  );

  const togglePlayPause = useCallback(() => {
    if (playbackEngine === 'youtube') {
      yt.togglePlayPause();
    } else {
      html5.togglePlayPause();
    }
  }, [playbackEngine, yt, html5]);

  const seek = useCallback(
    (time: number) => {
      if (playbackEngine === 'youtube') {
        yt.seek(time);
      } else {
        html5.seek(time);
      }
    },
    [playbackEngine, yt, html5]
  );

  const currentTrack = useMemo(() => {
    if (!currentTrackId) return null;
    const found = queue.find((t) => t.id === currentTrackId);
    if (!found) return null;
    return { ...found, isLiked: likedIds.has(found.id) };
  }, [queue, currentTrackId, likedIds]);

  const fetchLyricsForTrack = useCallback(async (target: Track, force = false) => {
    if (!force && target.lyrics && target.lyrics.length > 0) return;
    setAiState((prev) => ({ ...prev, isFetchingLyrics: true }));
    try {
      const { lines, meta } = await fetchSyncedLyrics(target.title, target.artist, target.duration || 0);
      setQueue((prev) =>
        prev.map((t) => (t.id === target.id ? { ...t, lyrics: lines, lyricsMeta: meta } : t))
      );
    } finally {
      setAiState((prev) => ({ ...prev, isFetchingLyrics: false }));
    }
  }, []);

  const handlePlayTrack = useCallback(
    (track: Track, sourceQueue: Track[]) => {
      const nextQueue = sourceQueue.length > 0 ? sourceQueue : [track];
      setQueue((prev) => {
        const prevMap = new Map(prev.map((item) => [item.id, item]));
        return nextQueue.map((item) => {
          const existing = prevMap.get(item.id);
          return existing?.lyrics
            ? { ...item, lyrics: existing.lyrics, lyricsMeta: existing.lyricsMeta }
            : item;
        });
      });
      setCurrentTrackId(track.id);
      setAiState((prev) => ({ ...prev, generatedText: null, error: null }));

      if (track.source === 'youtube') {
        const videoId = extractYouTubeVideoId(track.id) || extractYouTubeVideoId(track.url);
        if (videoId) {
          if (hasYtDlp) {
            yt.stop();
            setPlaybackEngine('html5');
            html5.playTrack({ ...track, url: `/api/youtube/stream/${videoId}` });
          } else {
            html5.pauseAll();
            setPlaybackEngine('youtube');
            yt.setVolume(volume);
            yt.loadAndPlay(videoId, track.duration || 0);
          }
        }
      } else {
        setShowYouTubeVideo(false);
        yt.stop();
        setPlaybackEngine('html5');
        html5.playTrack(track);
      }

      if (!track.lyrics) {
        fetchLyricsForTrack(track);
      }
    },
    [hasYtDlp, html5, yt, volume, fetchLyricsForTrack]
  );

  useEffect(() => {
    if (playbackEngine === 'html5' && html5.playbackError && currentTrack?.source === 'youtube') {
      const videoId = extractYouTubeVideoId(currentTrack.id) || extractYouTubeVideoId(currentTrack.url);
      if (videoId) {
        html5.pauseAll();
        setPlaybackEngine('youtube');
        yt.setVolume(volume);
        yt.loadAndPlay(videoId, currentTrack.duration || 0);
      }
    }
  }, [playbackEngine, html5.playbackError, currentTrack, volume]);

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrackId);
    handlePlayTrack(queue[(idx + 1) % queue.length], queue);
  }, [queue, currentTrackId, handlePlayTrack]);

  const handlePrev = useCallback(() => {
    if (queue.length === 0) return;
    if (currentTime > 4) {
      seek(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrackId);
    handlePlayTrack(queue[idx <= 0 ? queue.length - 1 : idx - 1], queue);
  }, [queue, currentTrackId, currentTime, seek, handlePlayTrack]);

  const handleShuffle = useCallback(() => {
    if (queue.length === 0) return;
    const shuffled = [...queue];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    handlePlayTrack(shuffled[0], shuffled);
  }, [queue, handlePlayTrack]);

  useEffect(() => {
    if (html5.endedTick === 0 || playbackEngine !== 'html5') return;
    if (repeatMode && currentTrack) {
      seek(0);
      html5.playTrack(currentTrack);
    } else {
      handleNext();
    }
  }, [html5.endedTick]);

  useEffect(() => {
    if (yt.endedTick === 0 || playbackEngine !== 'youtube') return;
    if (repeatMode && currentTrack) {
      yt.seek(0);
      yt.togglePlayPause();
    } else {
      handleNext();
    }
  }, [yt.endedTick]);

  useEffect(() => {
    if ('mediaSession' in navigator && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'NEBULA',
        artwork: currentTrack.artworkUrl
          ? [{ src: currentTrack.artworkUrl, sizes: '480x360', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) seek(details.seekTime);
      });
    }
  }, [currentTrack, togglePlayPause, handlePrev, handleNext, seek]);

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }, [isPlaying]);

  const toggleLike = useCallback((track: Track, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (track.source === 'local') {
      setLocalTracks((prev) =>
        prev.map((t) => (t.id === track.id ? { ...t, isLiked: !t.isLiked } : t))
      );
      return;
    }
    setSavedRemoteTracks((prev) => {
      const exists = prev.find((t) => t.id === track.id);
      if (exists) return prev.filter((t) => t.id !== track.id);
      return [{ ...track, isLiked: true }, ...prev];
    });
  }, []);

  const processFiles = useCallback((files: FileList) => {
    const newTracks: Track[] = Array.from(files)
      .filter((file) => file.type.startsWith('audio/'))
      .map((file: File) => {
        let artist = 'Unknown Artist';
        let title = file.name.replace(/\.[^/.]+$/, '');
        if (title.includes(' - ')) {
          const parts = title.split(' - ');
          if (parts.length >= 2) {
            artist = parts[0].trim();
            title = parts.slice(1).join(' - ').trim();
          }
        }
        return {
          id: `local:${file.name}:${file.size}`,
          source: 'local',
          file,
          title,
          artist,
          album: 'Unknown Album',
          url: URL.createObjectURL(file),
          duration: 0,
          isLiked: false,
        };
      });

    if (newTracks.length > 0) {
      setLocalTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        return [...newTracks.filter((t) => !existingIds.has(t.id)), ...prev];
      });
      setActiveView('library');
    }
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) processFiles(e.target.files);
  };

  const handleAiAction = async () => {
    if (!currentTrack) return;
    setAiState((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const response = await generateDJIntro(currentTrack.title, currentTrack.artist);
      if (response.text) {
        setAiState((prev) => ({ ...prev, generatedText: response.text || null }));
      }
      if (response.audioData) {
        if (!aiVoiceContextRef.current) {
          const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          aiVoiceContextRef.current = new Ctx();
        }
        const ctx = aiVoiceContextRef.current;
        const buffer = await decodeAudioData(response.audioData, ctx);
        const currentVol = volume;
        if (playbackEngine === 'youtube') {
          yt.setVolume(Math.min(currentVol, 0.15));
        } else if (html5.activePlayer) {
          html5.activePlayer.volume = Math.min(currentVol, 0.2);
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        setAiState((prev) => ({ ...prev, isLoading: false, isPlayingVoice: true }));
        source.onended = () => {
          setAiState((prev) => ({ ...prev, isPlayingVoice: false }));
          if (playbackEngine === 'youtube') {
            yt.setVolume(currentVol);
          } else if (html5.activePlayer) {
            html5.activePlayer.volume = currentVol;
          }
        };
        source.start(0);
      } else {
        setAiState((prev) => ({ ...prev, isLoading: false }));
      }
    } catch {
      setAiState((prev) => ({ ...prev, isLoading: false, error: 'AI failed' }));
    }
  };

  const handleEqChange = (newEq: EqualizerSettings) => {
    setSettings((prev) => ({ ...prev, equalizer: newEq }));
  };

  const getThemeColors = () => {
    if (settings.isLightMode) return 'bg-slate-50 text-slate-800';
    if (settings.playerThemeMode === 'solid' || !currentTrack) {
      switch (settings.theme) {
        case 'midnight':
          return 'bg-slate-900 text-slate-200';
        case 'forest':
          return 'bg-[#064e3b] text-emerald-100';
        case 'ocean':
          return 'bg-[#1e3a8a] text-blue-100';
        case 'burgundy':
        default:
          return 'bg-[#2a0a0a] text-rose-100';
      }
    }
    return 'text-white bg-black';
  };

  const getAccentColor = () => {
    if (settings.isLightMode) return 'text-indigo-600 bg-white shadow-sm';
    if (settings.playerThemeMode === 'adaptive' && currentTrack) {
      return 'text-white bg-white/20';
    }
    switch (settings.theme) {
      case 'midnight':
        return 'text-indigo-400';
      case 'forest':
        return 'text-emerald-400';
      case 'ocean':
        return 'text-blue-400';
      case 'burgundy':
      default:
        return 'text-rose-400';
    }
  };

  const adaptiveTheme = useMemo(() => {
    if (!currentTrack || settings.playerThemeMode === 'solid') return null;
    const str = currentTrack.title + currentTrack.artist + (currentTrack.album || 'unknown');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const h = Math.abs(hash % 360);
    const s = settings.adaptiveSaturation;
    const l = settings.isLightMode ? 90 : settings.adaptiveBrightness;
    const accentS = Math.min(s + 30, 90);
    const accentL = settings.isLightMode ? 50 : Math.min(settings.adaptiveBrightness + 40, 80);
    return {
      background: `hsl(${h}, ${s}%, ${l}%)`,
      accent: `hsl(${h}, ${accentS}%, ${accentL}%)`,
    };
  }, [currentTrack, settings.playerThemeMode, settings.adaptiveBrightness, settings.adaptiveSaturation, settings.isLightMode]);

  const effectiveDuration = duration || currentTrack?.duration || 0;
  const isYouTubeActive = playbackEngine === 'youtube' && Boolean(currentTrack?.source === 'youtube');

  return (
    <>
      {showSplash && <SplashScreen fadeOut={fadeSplash} onAnimationEnd={() => setShowSplash(false)} />}

      <div
        className={`fixed inset-0 overflow-hidden font-sans transition-all duration-1000 ${getThemeColors()}`}
        style={
          adaptiveTheme
            ? {
                background: settings.isLightMode
                  ? `linear-gradient(to bottom, ${adaptiveTheme.background} 0%, #ffffff 100%)`
                  : `linear-gradient(to bottom, ${adaptiveTheme.background} 0%, #000000 100%)`,
              }
            : {}
        }
      >
        {/* Original Ambient Effects */}
        {settings.playerThemeMode === 'adaptive' && settings.enableAmbientEffect && adaptiveTheme && (
          <>
            <div
              className="fixed top-[-30%] left-[-20%] w-[80%] h-[80%] rounded-full opacity-40 blur-[150px] pointer-events-none transition-colors duration-1000"
              style={{ backgroundColor: adaptiveTheme.accent }}
            />
            <div
              className="fixed bottom-[-30%] right-[-20%] w-[80%] h-[80%] rounded-full opacity-30 blur-[180px] pointer-events-none transition-colors duration-1000"
              style={{ backgroundColor: adaptiveTheme.background }}
            />
          </>
        )}

        {/* Fallback Ambient for Solid Mode */}
        {settings.playerThemeMode === 'solid' && (
          <>
            <div
              className={`fixed top-[-20%] left-[-20%] w-[60%] h-[60%] rounded-full blur-[100px] pointer-events-none ${
                settings.isLightMode ? 'bg-indigo-200/50' : 'bg-white/5'
              }`}
            />
            <div
              className={`fixed bottom-[-20%] right-[-20%] w-[60%] h-[60%] rounded-full blur-[100px] pointer-events-none ${
                settings.isLightMode ? 'bg-rose-200/50' : 'bg-black/40'
              }`}
            />
          </>
        )}

        {/* Persistent YouTube Player Host (audio never stops across navigation/overlay toggles) */}
        <div
          className={
            showYouTubeVideo && isYouTubeActive
              ? 'fixed bottom-28 right-4 sm:right-8 w-[300px] sm:w-[340px] aspect-video z-[70] rounded-2xl overflow-hidden shadow-2xl border border-white/20 bg-black'
              : 'fixed bottom-0 right-0 w-[200px] h-[112px] z-0 opacity-[0.004] pointer-events-none overflow-hidden'
          }
          aria-hidden={!(showYouTubeVideo && isYouTubeActive)}
        >
          <div ref={yt.containerRef} className="w-full h-full" />
          {showYouTubeVideo && isYouTubeActive && (
            <button
              onClick={() => setShowYouTubeVideo(false)}
              aria-label="Hide video"
              className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Original Header */}
        <header className="absolute top-0 left-0 right-0 h-20 flex items-center justify-between px-6 z-20 pt-safe bg-gradient-to-b from-black/5 to-transparent">
          <div className="flex items-center space-x-2">
            <div className={`p-2 rounded-xl transition-colors duration-500 ${getAccentColor()}`}>
              <Disc size={24} />
            </div>
            <h1 className="text-xl font-bold tracking-tight">NEBULA</h1>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => setActiveView(activeView === 'settings' ? 'discover' : 'settings')}
              aria-label="Settings"
              className={`p-2.5 rounded-full transition-colors ${
                settings.isLightMode ? 'hover:bg-slate-200 text-slate-700' : 'hover:bg-white/10'
              }`}
            >
              <SettingsIcon size={22} />
            </button>
            <label
              className={`p-2.5 rounded-full shadow-lg cursor-pointer transition-transform active:scale-95 ${
                settings.isLightMode
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              title="Import local audio"
            >
              <Plus size={22} />
              <input type="file" multiple accept="audio/*" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </header>

        {/* Clean Top Navigation Tabs (Discover / Search / Library) */}
        {activeView !== 'settings' && (
          <div className="absolute top-20 left-0 right-0 h-12 z-20 flex items-center justify-center px-4 pt-safe">
            <div
              className={`inline-flex items-center p-1 rounded-full backdrop-blur-md border ${
                settings.isLightMode ? 'bg-white/70 border-slate-200' : 'bg-white/5 border-white/10'
              }`}
            >
              {([
                { id: 'discover', label: 'Discover', icon: Compass },
                { id: 'search', label: 'Search', icon: Search },
                { id: 'library', label: 'Library', icon: Library },
              ] as const).map((tab) => {
                const Icon = tab.icon;
                const active = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveView(tab.id)}
                    className={`min-h-[34px] px-4 rounded-full flex items-center gap-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                      active
                        ? settings.isLightMode
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-white text-black shadow-sm'
                        : settings.isLightMode
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Content */}
        <main
          className={`absolute ${activeView === 'settings' ? 'top-20' : 'top-36'} bottom-0 left-0 right-0 overflow-hidden transition-all duration-700 pb-safe ${
            showSplash ? 'opacity-0 translate-y-6' : 'opacity-100 translate-y-0'
          }`}
        >
          {activeView === 'discover' && (
            <DiscoverView
              source={discoverSource}
              onSelectSource={handleSelectDiscoverSource}
              tracks={hydratedTrending}
              genres={discoverSource === 'youtube' ? YOUTUBE_CATEGORIES : AUDIUS_GENRES}
              selectedGenre={selectedGenre}
              onSelectGenre={setSelectedGenre}
              onRefresh={() => loadTrending(discoverSource, selectedGenre)}
              isLoading={isLoadingTrending}
              error={trendingError}
              currentTrackId={currentTrack?.id}
              isPlaying={isPlaying}
              onPlayTrack={handlePlayTrack}
              onToggleLike={toggleLike}
              isLightMode={settings.isLightMode}
            />
          )}

          {activeView === 'search' && (
            <SearchView
              likedIds={likedIds}
              currentTrackId={currentTrack?.id}
              isPlaying={isPlaying}
              onPlayTrack={handlePlayTrack}
              onToggleLike={toggleLike}
              isLightMode={settings.isLightMode}
            />
          )}

          {activeView === 'library' && (
            <LibraryView
              tracks={libraryTracks}
              onPlayTrack={handlePlayTrack}
              onToggleLike={toggleLike}
              onUploadFiles={handleFileUpload}
              currentTrackId={currentTrack?.id}
              isPlaying={isPlaying}
              isLightMode={settings.isLightMode}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={setSettings}
              onBack={() => setActiveView('discover')}
              onImportFolder={processFiles}
              trackCount={libraryTracks.length}
            />
          )}
        </main>

        {/* Original Signature Floating Round Mini Player */}
        {currentTrack && !isPlayerOpen && (
          <div
            onClick={() => setIsPlayerOpen(true)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsPlayerOpen(true);
              }
            }}
            className={`fixed bottom-6 left-4 right-4 max-w-xl mx-auto h-16 backdrop-blur-xl border rounded-full flex items-center px-2 pr-4 shadow-2xl z-30 cursor-pointer animate-slide-up mb-safe ${
              settings.isLightMode ? 'bg-white/85 border-slate-200' : 'bg-white/10 border-white/10'
            }`}
          >
            <div
              className={`w-12 h-12 rounded-full flex items-center justify-center mr-3 shrink-0 ${
                isPlaying ? 'animate-spin-slow' : ''
              } overflow-hidden border ${
                settings.isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-black/40 border-white/10'
              }`}
            >
              <Visualizer
                getFrequencyData={playbackEngine === 'html5' ? getFrequencyData : () => null}
                isPlaying={isPlaying}
                color={settings.isLightMode ? '#6366f1' : 'white'}
              />
            </div>

            <div className="flex-1 min-w-0 mr-4">
              <h4 className={`font-bold text-sm truncate ${settings.isLightMode ? 'text-slate-900' : 'text-white'}`}>
                {currentTrack.title}
              </h4>
              <p className={`text-xs truncate ${settings.isLightMode ? 'text-slate-500' : 'text-white/50'}`}>
                {currentTrack.artist}
              </p>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                togglePlayPause();
              }}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`w-10 h-10 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all shrink-0 ${
                settings.isLightMode ? 'bg-indigo-600 text-white' : 'bg-white text-black'
              }`}
            >
              {isBuffering ? (
                <Loader2 size={18} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={18} fill="currentColor" />
              ) : (
                <Play size={18} fill="currentColor" className="ml-0.5" />
              )}
            </button>
          </div>
        )}

        {/* Full Player Overlay */}
        {isPlayerOpen && currentTrack && (
          <FullPlayer
            track={currentTrack}
            isPlaying={isPlaying}
            isBuffering={isBuffering}
            playbackError={playbackError}
            currentTime={currentTime}
            duration={effectiveDuration}
            volume={volume}
            repeatMode={repeatMode}
            onToggleRepeat={() => setRepeatMode((r) => !r)}
            onPlayPause={togglePlayPause}
            onNext={handleNext}
            onPrev={handlePrev}
            onSeek={seek}
            onVolumeChange={setUnifiedVolume}
            onClose={() => setIsPlayerOpen(false)}
            onToggleLike={() => toggleLike(currentTrack)}
            getFrequencyData={playbackEngine === 'html5' ? getFrequencyData : () => null}
            aiState={aiState}
            onAiAction={handleAiAction}
            onFetchLyrics={() => fetchLyricsForTrack(currentTrack, true)}
            themeColor={adaptiveTheme?.background}
            accentColor={adaptiveTheme?.accent}
            enableAmbient={settings.playerThemeMode === 'adaptive' && settings.enableAmbientEffect}
            eqSettings={settings.equalizer}
            onEqChange={handleEqChange}
            isLightMode={settings.isLightMode}
            kineticIntensity={settings.kineticIntensity}
            onShuffle={handleShuffle}
            showYouTubeVideo={isYouTubeActive ? showYouTubeVideo : undefined}
            onToggleYouTubeVideo={isYouTubeActive ? () => setShowYouTubeVideo((v) => !v) : undefined}
          />
        )}
      </div>
    </>
  );
};

export default App;
