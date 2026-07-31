
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Settings as SettingsIcon, Plus, Play, Pause, Disc } from 'lucide-react';

import LibraryView from './components/LibraryView';
import SettingsView from './components/SettingsView';
import FullPlayer from './components/FullPlayer';
import Visualizer from './components/Visualizer';
import SplashScreen from './components/SplashScreen';

import { Track, AppSettings, AIState, EqualizerSettings } from './types';
import { useCrossfadePlayer } from './hooks/useCrossfadePlayer';
import { generateDJIntro, decodeAudioData, fetchLyrics } from './services/geminiService';
import { useAudioProcessing } from './hooks/useAudioProcessing';

const App: React.FC = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [fadeSplash, setFadeSplash] = useState(false);
  
  const [tracks, setTracks] = useState<Track[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(-1);
  const [isPlayerOpen, setIsPlayerOpen] = useState(false);
  const [activeView, setActiveView] = useState<'library' | 'settings'>('library');
  
  const [settings, setSettings] = useState<AppSettings>({
    theme: 'burgundy',
    isLightMode: false,
    crossfadeDuration: 3,
    showNavBar: true,
    playerThemeMode: 'solid',
    adaptiveBrightness: 25,
    adaptiveSaturation: 40,
    enableAmbientEffect: true,
    equalizer: {
      bass: 0,
      mid: 0,
      treble: 0,
      is3DMode: false,
      preset: 'flat'
    }
  });

  const [aiState, setAiState] = useState<AIState>({
    isLoading: false,
    error: null,
    generatedText: null,
    isPlayingVoice: false,
    isFetchingLyrics: false
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setFadeSplash(true);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const handleSplashEnd = () => {
    setShowSplash(false);
  };

  const { 
    activePlayer, 
    playTrack: enginePlayTrack, 
    togglePlayPause, 
    seek, 
    playState, 
    currentTime, 
    duration,
    volume,
    setVolume
  } = useCrossfadePlayer(settings.crossfadeDuration);

  // Replaced useAudioVisualizer with useAudioProcessing for EQ support
  const { getFrequencyData } = useAudioProcessing(activePlayer, settings.equalizer);
  
  const aiVoiceContextRef = useRef<AudioContext | null>(null);

  const currentTrack = currentTrackIndex !== -1 ? tracks[currentTrackIndex] : null;

  useEffect(() => {
    if ('mediaSession' in navigator && currentTrack) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'NEBULA',
        artwork: [
          { src: 'https://cdn-icons-png.flaticon.com/512/3844/3844724.png', sizes: '512x512', type: 'image/png' }
        ]
      });

      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) seek(details.seekTime);
      });
    }
  }, [currentTrack, playState]);

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = playState === 1 ? 'playing' : 'paused';
    }
  }, [playState]);

  const processFiles = (files: FileList) => {
    const newTracks: Track[] = Array.from(files)
      .filter(file => file.type.startsWith('audio/'))
      .map((file: File) => {
        // Improved Regex for Artist - Title detection
        // Matches: "Artist - Title.mp3", "Artist - Title (Remix).wav"
        let artist = "Unknown Artist";
        let title = file.name.replace(/\.[^/.]+$/, ""); // remove extension

        // Check for " - " separator
        if (title.includes(" - ")) {
            const parts = title.split(" - ");
            if (parts.length >= 2) {
                // Heuristic: Usually Artist - Title
                artist = parts[0].trim();
                title = parts.slice(1).join(" - ").trim();
            }
        }

        return {
            id: crypto.randomUUID(),
            file,
            title: title,
            artist: artist,
            album: "Unknown Album",
            url: URL.createObjectURL(file),
            duration: 0,
            isLiked: false
        };
      });
      
    if (newTracks.length > 0) {
      setTracks((prev) => {
        const existingNames = new Set(prev.map(t => t.file.name));
        const uniqueNew = newTracks.filter(t => !existingNames.has(t.file.name));
        return [...prev, ...uniqueNew];
      });
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      processFiles(event.target.files);
    }
  };

  const handleFolderImport = (files: FileList) => {
    processFiles(files);
  };
  
  const handleRefreshLibrary = () => {
     console.log("Library refreshed");
  };

  const playIndex = (index: number) => {
    if (index >= 0 && index < tracks.length) {
        setCurrentTrackIndex(index);
        enginePlayTrack(tracks[index]);
        setAiState(prev => ({ ...prev, generatedText: null, error: null }));
    }
  };

  const handleNext = () => {
    if (tracks.length === 0) return;
    const nextIndex = (currentTrackIndex + 1) % tracks.length;
    playIndex(nextIndex);
  };

  const handlePrev = () => {
    if (tracks.length === 0) return;
    const prevIndex = currentTrackIndex === 0 ? tracks.length - 1 : currentTrackIndex - 1;
    playIndex(prevIndex);
  };

  const handleShuffle = () => {
    if (tracks.length === 0) return;
    const shuffledTracks = [...tracks];
    // Fisher-Yates shuffle
    for (let i = shuffledTracks.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledTracks[i], shuffledTracks[j]] = [shuffledTracks[j], shuffledTracks[i]];
    }
    setTracks(shuffledTracks);
    setCurrentTrackIndex(0);
    enginePlayTrack(shuffledTracks[0]);
    setAiState(prev => ({ ...prev, generatedText: null, error: null }));
  };

  const toggleLike = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setTracks(prev => prev.map(t => t.id === id ? { ...t, isLiked: !t.isLiked } : t));
  };

  const handleFetchLyrics = async () => {
    if (!currentTrack || currentTrack.lyrics) return;
    setAiState(prev => ({ ...prev, isFetchingLyrics: true }));
    try {
      const lyricLines = await fetchLyrics(currentTrack.title, currentTrack.artist, duration);
      setTracks(prev => prev.map(t => t.id === currentTrack.id ? { ...t, lyrics: lyricLines } : t));
    } catch (e) {
      console.error("Lyrics failed", e);
    } finally {
      setAiState(prev => ({ ...prev, isFetchingLyrics: false }));
    }
  };

  const handleEqChange = (newEq: EqualizerSettings) => {
      setSettings(prev => ({ ...prev, equalizer: newEq }));
  };

  useEffect(() => {
    if (duration > 0 && currentTime >= duration - 0.5 && playState !== 0) {
        handleNext();
    }
  }, [currentTime, duration]);

  const handleAiAction = async () => {
    if (!currentTrack) return;
    setAiState(prev => ({ ...prev, isLoading: true }));
    try {
        const response = await generateDJIntro(currentTrack.title, currentTrack.artist);
        if (response.text) {
             setAiState(prev => ({ ...prev, generatedText: response.text }));
        }
        if (response.audioData) {
             if (!aiVoiceContextRef.current) {
                 aiVoiceContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
             }
             const ctx = aiVoiceContextRef.current;
             const buffer = await decodeAudioData(response.audioData, ctx);
             
             // DUCK VOLUME: Safely reduce volume, ensuring we don't exceed current volume or 0.2
             const currentVol = volume; 
             if (activePlayer) activePlayer.volume = Math.min(currentVol, 0.2);

             const source = ctx.createBufferSource();
             source.buffer = buffer;
             source.connect(ctx.destination);
             setAiState(prev => ({ ...prev, isLoading: false, isPlayingVoice: true }));
             
             source.onended = () => {
                 setAiState(prev => ({ ...prev, isPlayingVoice: false }));
                 if (activePlayer) {
                    const restore = setInterval(() => {
                        // RESTORE VOLUME: Incrementally restore to user volume setting
                        // Use strict clamping to Math.min(volume, 1.0) to prevent IndexSizeError (volume > 1)
                        if (activePlayer.volume < currentVol) {
                            activePlayer.volume = Math.min(currentVol, activePlayer.volume + 0.1);
                        } else {
                            activePlayer.volume = currentVol;
                            clearInterval(restore);
                        }
                    }, 100);
                 }
             };
             source.start(0);
        } else {
            setAiState(prev => ({ ...prev, isLoading: false }));
        }
    } catch (e) {
        setAiState(prev => ({ ...prev, isLoading: false, error: "AI failed" }));
    }
  };

  const getThemeColors = () => {
    if (settings.isLightMode) {
        return 'bg-slate-50 text-slate-800';
    }

    if (settings.playerThemeMode === 'solid' || !currentTrack) {
        switch(settings.theme) {
            case 'midnight': return 'bg-slate-900 text-slate-200';
            case 'forest': return 'bg-[#064e3b] text-emerald-100';
            case 'ocean': return 'bg-[#1e3a8a] text-blue-100';
            case 'burgundy': default: return 'bg-[#2a0a0a] text-rose-100'; 
        }
    }
    return 'text-white bg-black';
  };

  const getAccentColor = () => {
      if (settings.isLightMode) return 'text-indigo-600 bg-white shadow-sm';
      if (settings.playerThemeMode === 'adaptive' && currentTrack) {
          return 'text-white bg-white/20';
      }
      switch(settings.theme) {
          case 'midnight': return 'text-indigo-400';
          case 'forest': return 'text-emerald-400';
          case 'ocean': return 'text-blue-400';
          case 'burgundy': default: return 'text-rose-400';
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
    // Adjust brightness/saturation based on light mode vs dark mode
    const s = settings.adaptiveSaturation; 
    const l = settings.isLightMode ? 90 : settings.adaptiveBrightness; 
    
    const accentS = Math.min(s + 30, 90);
    const accentL = settings.isLightMode ? 50 : Math.min(settings.adaptiveBrightness + 40, 80);
    
    return {
        background: `hsl(${h}, ${s}%, ${l}%)`,
        accent: `hsl(${h}, ${accentS}%, ${accentL}%)`,
        rawHue: h
    };
  }, [currentTrack, settings.playerThemeMode, settings.adaptiveBrightness, settings.adaptiveSaturation, settings.isLightMode]);

  return (
    <>
      {showSplash && <SplashScreen fadeOut={fadeSplash} onAnimationEnd={handleSplashEnd} />}
      
      <div 
        className={`fixed inset-0 overflow-hidden font-sans transition-all duration-1000 ${getThemeColors()}`}
        style={adaptiveTheme ? {
            background: settings.isLightMode 
              ? `linear-gradient(to bottom, ${adaptiveTheme.background} 0%, #ffffff 100%)`
              : `linear-gradient(to bottom, ${adaptiveTheme.background} 0%, #000000 100%)`
        } : {}}
      >
        {/* Ambient Effects - Enhanced with more blur */}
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
        
        {/* Header */}
        <header className="absolute top-0 left-0 right-0 h-24 flex items-center justify-between px-6 z-20 pt-safe bg-gradient-to-b from-black/5 to-transparent">
          <div className="flex items-center space-x-2">
              <div className={`p-2 rounded-xl transition-colors duration-500 ${getAccentColor()}`}>
                  <Disc size={24} />
              </div>
              <h1 className="text-xl font-bold tracking-tight">NEBULA</h1>
          </div>
          
          <div className="flex items-center space-x-4">
               <button 
                  onClick={() => setActiveView(activeView === 'library' ? 'settings' : 'library')}
                  className={`p-2 rounded-full transition-colors ${settings.isLightMode ? 'hover:bg-slate-200 text-slate-700' : 'hover:bg-white/10'}`}
               >
                   <SettingsIcon size={24} />
               </button>
               <label className={`p-3 rounded-full shadow-lg cursor-pointer transition-transform active:scale-95 ${settings.isLightMode ? 'bg-indigo-600 text-white hover:bg-indigo-700' : 'bg-white/10 text-white hover:bg-white/20'}`}>
                  <Plus size={24} />
                  <input type="file" multiple accept="audio/*" onChange={handleFileUpload} className="hidden" />
              </label>
          </div>
        </header>

        {/* Main Content */}
        <main className={`absolute top-24 bottom-24 left-0 right-0 overflow-hidden transition-all duration-1000 pb-safe ${showSplash ? 'opacity-0 translate-y-10' : 'opacity-100 translate-y-0'}`}>
          {activeView === 'library' ? (
              <div className={settings.isLightMode ? 'text-slate-900' : 'text-white'}>
                <LibraryView 
                    tracks={tracks} 
                    onPlay={playIndex} 
                    onToggleLike={toggleLike}
                    currentTrackId={currentTrack?.id}
                />
              </div>
          ) : (
              <SettingsView 
                  settings={settings} 
                  onUpdateSettings={setSettings} 
                  onBack={() => setActiveView('library')}
                  onImportFolder={handleFolderImport}
                  onRefreshLibrary={handleRefreshLibrary}
                  trackCount={tracks.length}
              />
          )}
        </main>

        {/* Mini Player */}
        {currentTrack && !isPlayerOpen && (
          <div 
              onClick={() => setIsPlayerOpen(true)}
              className={`fixed bottom-6 left-4 right-4 h-16 backdrop-blur-xl border rounded-full flex items-center px-2 pr-4 shadow-2xl z-30 cursor-pointer animate-slide-up mb-safe
                 ${settings.isLightMode ? 'bg-white/80 border-slate-200' : 'bg-white/10 border-white/10'}
              `}
          >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center mr-3 shrink-0 ${playState === 1 ? 'animate-spin-slow' : ''} overflow-hidden border ${settings.isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-black/40 border-white/10'}`}>
                   <Visualizer getFrequencyData={getFrequencyData} isPlaying={playState === 1} color={settings.isLightMode ? '#6366f1' : 'white'} />
              </div>
              
              <div className="flex-1 min-w-0 mr-4">
                  <h4 className={`font-bold text-sm truncate ${settings.isLightMode ? 'text-slate-900' : 'text-white'}`}>{currentTrack.title}</h4>
                  <p className={`text-xs truncate ${settings.isLightMode ? 'text-slate-500' : 'text-white/50'}`}>{currentTrack.artist}</p>
              </div>

              <button 
                  onClick={(e) => { e.stopPropagation(); togglePlayPause(); }}
                  className={`w-10 h-10 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all
                     ${settings.isLightMode ? 'bg-indigo-600 text-white' : 'bg-white text-black'}
                  `}
              >
                  {playState === 1 ? <Pause size={18} fill="currentColor"/> : <Play size={18} fill="currentColor" className="ml-1" />}
              </button>
          </div>
        )}

        {/* Full Player Overlay */}
        {isPlayerOpen && currentTrack && (
          <FullPlayer 
              track={currentTrack}
              isPlaying={playState === 1}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              onPlayPause={togglePlayPause}
              onNext={handleNext}
              onPrev={handlePrev}
              onSeek={seek}
              onVolumeChange={setVolume}
              onClose={() => setIsPlayerOpen(false)}
              onToggleLike={() => toggleLike(currentTrack.id)}
              getFrequencyData={getFrequencyData}
              aiState={aiState}
              onAiAction={handleAiAction}
              onFetchLyrics={handleFetchLyrics}
              themeColor={adaptiveTheme?.background}
              accentColor={adaptiveTheme?.accent}
              enableAmbient={settings.playerThemeMode === 'adaptive' && settings.enableAmbientEffect}
              eqSettings={settings.equalizer}
              onEqChange={handleEqChange}
              isLightMode={settings.isLightMode}
              onShuffle={handleShuffle}
          />
        )}
        
        {/* Fallback Ambient for Solid Mode */}
        {settings.playerThemeMode === 'solid' && (
            <>
                <div className={`fixed top-[-20%] left-[-20%] w-[60%] h-[60%] rounded-full blur-[100px] pointer-events-none ${settings.isLightMode ? 'bg-indigo-200/50' : 'bg-white/5'}`} />
                <div className={`fixed bottom-[-20%] right-[-20%] w-[60%] h-[60%] rounded-full blur-[100px] pointer-events-none ${settings.isLightMode ? 'bg-rose-200/50' : 'bg-black/40'}`} />
            </>
        )}
      </div>
    </>
  );
};

export default App;
