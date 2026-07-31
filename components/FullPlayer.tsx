
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, ChevronDown, Heart, Shuffle, Repeat, Mic2, Sparkles, Languages, Volume2, VolumeX, Volume1, Sliders } from 'lucide-react';
import Visualizer from './Visualizer';
import Equalizer from './Equalizer';
import { Track, AIState, EqualizerSettings } from '../types';

interface FullPlayerProps {
  track: Track;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (val: number) => void;
  onClose: () => void;
  onToggleLike: () => void;
  getFrequencyData: () => Uint8Array | null;
  
  aiState: AIState;
  onAiAction: () => void;
  onFetchLyrics: () => void;
  
  themeColor?: string | null;
  accentColor?: string | null;
  enableAmbient?: boolean;
  
  eqSettings: EqualizerSettings;
  onEqChange: (settings: EqualizerSettings) => void;
  isLightMode: boolean;
  onShuffle: () => void;
}

const formatTime = (time: number) => {
  if (isNaN(time)) return "0:00";
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const FullPlayer: React.FC<FullPlayerProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  volume,
  onPlayPause,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onClose,
  onToggleLike,
  getFrequencyData,
  aiState,
  onAiAction,
  onFetchLyrics,
  themeColor,
  accentColor,
  enableAmbient,
  eqSettings,
  onEqChange,
  isLightMode,
  onShuffle
}) => {
  // Mode: 'art', 'lyrics', 'eq'
  const [viewMode, setViewMode] = useState<'art' | 'lyrics' | 'eq'>('art');
  
  const [isSeeking, setIsSeeking] = useState(false);
  const [localSeekTime, setLocalSeekTime] = useState(0);
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  
  const visualizerColor = accentColor || "#818cf8";
  // Determine base background for light/dark
  const bgBase = isLightMode ? "#f8fafc" : (themeColor || "#0f172a");
  const textColor = isLightMode ? "text-slate-800" : "text-white";
  const textSubColor = isLightMode ? "text-slate-500" : "text-white/50";
  const glassBg = isLightMode ? "bg-white/60" : "bg-white/5";
  const glassHover = isLightMode ? "hover:bg-slate-200" : "hover:bg-white/10";
  
  const activeTime = isSeeking ? localSeekTime : currentTime;
  const progressPercent = Math.min(100, Math.max(0, (activeTime / (duration || 1)) * 100));

  // Find active lyric line
  const activeLyricIndex = useMemo(() => {
    if (!track.lyrics) return -1;
    let index = -1;
    for (let i = 0; i < track.lyrics.length; i++) {
      if (activeTime >= track.lyrics[i].time) {
        index = i;
      } else {
        break;
      }
    }
    return index;
  }, [track.lyrics, activeTime]);

  // Auto-scroll lyrics
  useEffect(() => {
    if (viewMode === 'lyrics' && lyricsContainerRef.current && activeLyricIndex !== -1) {
      const activeElement = lyricsContainerRef.current.children[activeLyricIndex] as HTMLElement;
      if (activeElement) {
        const containerHeight = lyricsContainerRef.current.offsetHeight;
        const targetScroll = activeElement.offsetTop - (containerHeight / 2) + (activeElement.offsetHeight / 2);
        lyricsContainerRef.current.scrollTo({
          top: targetScroll,
          behavior: 'smooth'
        });
      }
    }
  }, [activeLyricIndex, viewMode]);

  const wavePath = useMemo(() => {
    const wavelength = 40;
    const amplitude = 6;
    const y = 16;
    const width = 4000; 
    let d = `M 0 ${y}`;
    d += ` Q ${wavelength/4} ${y - amplitude} ${wavelength/2} ${y}`;
    for (let x = wavelength; x <= width; x += wavelength/2) {
        d += ` T ${x} ${y}`;
    }
    return d;
  }, []);

  return (
    <div className={`fixed inset-0 z-50 flex flex-col animate-slide-up overflow-hidden pb-safe ${isLightMode ? 'bg-slate-50' : 'bg-black/95'}`}>
      
      {/* Background with Ambient Effects */}
      {enableAmbient && themeColor && !isLightMode ? (
        <div 
            className="absolute inset-0 opacity-40 pointer-events-none transition-colors duration-1000"
            style={{ background: `radial-gradient(circle at 50% 30%, ${themeColor}, #000 80%)` }}
        />
      ) : enableAmbient && isLightMode ? (
         <div 
            className="absolute inset-0 opacity-30 pointer-events-none transition-colors duration-1000"
            style={{ background: `radial-gradient(circle at 50% 30%, ${accentColor}, #fff 80%)` }}
        />
      ) : (
        <div 
            className="absolute inset-0 opacity-20 pointer-events-none transition-colors duration-1000"
            style={{ background: `linear-gradient(to top right, ${bgBase} 0%, ${isLightMode ? '#fff' : 'black'} 60%, ${bgBase} 100%)` }}
        />
      )}
      
      {/* Header */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-12 pb-4 pt-safe">
        <button onClick={onClose} className={`p-3 rounded-full transition-colors backdrop-blur-md ${glassBg} ${glassHover}`}>
          <ChevronDown size={24} className={textColor} />
        </button>
        <div className="flex flex-col items-center">
            <span className={`text-xs font-bold tracking-[0.2em] uppercase ${textSubColor}`}>Now Playing</span>
            <span className={`text-[10px] font-mono mt-0.5 truncate max-w-[150px] ${textSubColor}`}>{track.album}</span>
        </div>
        <div className="flex items-center space-x-2">
           <button 
                onClick={() => setViewMode(viewMode === 'eq' ? 'art' : 'eq')}
                className={`p-3 rounded-full transition-all backdrop-blur-md ${viewMode === 'eq' ? 'bg-indigo-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`}`}
            >
                <Sliders size={20} />
            </button>
            <button 
                onClick={() => {
                    if (viewMode !== 'lyrics') {
                         if (!track.lyrics && !aiState.isFetchingLyrics) onFetchLyrics();
                         setViewMode('lyrics');
                    } else {
                        setViewMode('art');
                    }
                }}
                className={`p-3 rounded-full transition-all backdrop-blur-md ${viewMode === 'lyrics' ? 'bg-indigo-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`}`}
            >
                {aiState.isFetchingLyrics ? <Languages className="animate-spin" size={20}/> : <Languages size={20}/>}
            </button>
            <button 
                onClick={onAiAction} 
                disabled={aiState.isLoading}
                className={`p-3 rounded-full transition-all backdrop-blur-md ${aiState.generatedText ? 'bg-rose-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`}`}
            >
                {aiState.isLoading ? <Sparkles className="animate-spin" size={20} /> : <Mic2 size={20} />}
            </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 relative flex flex-col items-center justify-center w-full px-8 max-w-md mx-auto z-10 min-h-0">
        
        {viewMode === 'art' && (
            <div className="w-full flex flex-col items-center animate-fade-in">
                {/* 3D Sway Animation applied here when eqSettings.is3DMode is true */}
                <div className={`w-full aspect-square rounded-[2.5rem] overflow-hidden shadow-2xl relative group transition-transform duration-700 ease-out 
                    ${isPlaying ? 'scale-100' : 'scale-95 opacity-90'}
                    ${isPlaying && eqSettings.is3DMode ? 'animate-sway' : ''}
                    ${isLightMode ? 'bg-white border-2 border-slate-100' : 'bg-slate-900 border border-white/10'}
                `}>
                    <div className="absolute inset-0 opacity-60 z-10">
                        <Visualizer getFrequencyData={getFrequencyData} isPlaying={isPlaying} color={visualizerColor} />
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                        <div className={`w-32 h-32 rounded-full border-[6px] flex items-center justify-center backdrop-blur-sm shadow-xl ${isPlaying ? 'animate-spin-slow' : ''} ${isLightMode ? 'border-white bg-white/30' : 'border-white/5 bg-black/40'}`}>
                            <div className={`w-10 h-10 rounded-full shadow-[0_0_20px_rgba(255,255,255,0.2)] ${isLightMode ? 'bg-indigo-500/20' : 'bg-white/20'}`} />
                        </div>
                    </div>
                </div>

                <div className="w-full mt-10 mb-6 flex items-end justify-between">
                    <div className="flex-1 min-w-0 mr-4">
                        <h2 className={`text-3xl font-bold tracking-tight leading-tight truncate ${textColor}`}>{track.title}</h2>
                        <p className={`text-lg font-medium truncate mt-1 ${textSubColor}`}>{track.artist}</p>
                    </div>
                    <button onClick={onToggleLike} className="mb-2 transition-transform active:scale-75">
                        <Heart size={28} className={track.isLiked ? "fill-rose-500 text-rose-500" : `${isLightMode ? 'text-slate-300 hover:text-rose-400' : 'text-white/20 hover:text-white'}`} />
                    </button>
                </div>
            </div>
        )}

        {viewMode === 'lyrics' && (
            <div className="w-full h-full flex flex-col animate-fade-in pt-4">
                 <div className="mb-4 text-center">
                    <h2 className={`text-2xl font-bold truncate ${textColor}`}>{track.title}</h2>
                    <p className={`text-sm ${textSubColor}`}>{track.artist}</p>
                </div>
                <div 
                    ref={lyricsContainerRef}
                    className="flex-1 overflow-y-auto no-scrollbar scroll-smooth py-32 mask-gradient"
                >
                    {track.lyrics ? (
                        track.lyrics.map((line, i) => (
                            <div 
                                key={i}
                                onClick={() => onSeek(line.time)}
                                className={`text-2xl font-bold py-4 transition-all duration-300 cursor-pointer text-center ${i === activeLyricIndex ? `${textColor} scale-110` : `${textSubColor} opacity-40 hover:opacity-80`}`}
                            >
                                {line.text}
                            </div>
                        ))
                    ) : (
                        <div className={`flex flex-col items-center justify-center h-full italic text-center ${textSubColor}`}>
                            {aiState.isFetchingLyrics ? (
                                <>
                                    <Languages size={48} className="animate-bounce mb-4 opacity-50" />
                                    <p>AI is syncing lyrics for you...</p>
                                </>
                            ) : (
                                <p>No lyrics found. Click the icon to search.</p>
                            )}
                        </div>
                    )}
                </div>
            </div>
        )}

        {viewMode === 'eq' && (
             <Equalizer settings={eqSettings} onChange={onEqChange} isLightMode={isLightMode} />
        )}

        {/* Restore Timeline with Smooth Wave Animation */}
        <div className="w-full mb-6 group relative select-none">
             <div className="relative h-14 flex items-center justify-center">
                 <div className="absolute inset-0 flex items-center">
                     <div className={`w-full h-1 rounded-full ${isLightMode ? 'bg-slate-200' : 'bg-white/10'}`} />
                 </div>
                 <div 
                    className="absolute inset-y-0 left-0 overflow-hidden"
                    style={{ width: `${progressPercent}%` }}
                 >
                     <svg 
                        className="h-full absolute left-0 top-0 overflow-visible" 
                        style={{ width: '4000px', maxWidth: 'none' }} 
                        viewBox="0 0 4000 32"
                        preserveAspectRatio="none"
                     >
                        <path 
                            d={wavePath}
                            fill="none"
                            stroke={accentColor || (isLightMode ? "#6366f1" : "white")}
                            strokeWidth="4"
                            strokeLinecap="round"
                            vectorEffect="non-scaling-stroke"
                        >
                             {isPlaying && (
                                 <animateTransform 
                                    attributeName="transform" 
                                    type="translate" 
                                    from="0 0" 
                                    to="-40 0" 
                                    dur="2s" 
                                    repeatCount="indefinite" 
                                 />
                             )}
                        </path>
                     </svg>
                 </div>
                 <div 
                    className="absolute h-5 w-5 rounded-full shadow-lg border-2 z-20 transition-transform hover:scale-125 bg-white border-indigo-500"
                    style={{ 
                        left: `${progressPercent}%`, 
                        transform: 'translateX(-50%)'
                    }} 
                 />
                 <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={activeTime}
                    onMouseDown={() => setIsSeeking(true)}
                    onMouseUp={() => setIsSeeking(false)}
                    onTouchStart={() => setIsSeeking(true)}
                    onTouchEnd={() => setIsSeeking(false)}
                    onChange={(e) => {
                        const val = Number(e.target.value);
                        setLocalSeekTime(val);
                        onSeek(val);
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50"
                 />
                 <div className={`absolute top-10 w-full flex justify-between text-[10px] font-mono font-bold uppercase tracking-widest ${textSubColor}`}>
                     <span>{formatTime(activeTime)}</span>
                     <span>{formatTime(duration)}</span>
                 </div>
             </div>
        </div>

        {/* Volume Control - Improved */}
        <div className="w-full flex items-center space-x-3 mb-8 px-2">
            <button onClick={() => onVolumeChange(volume === 0 ? 0.8 : 0)} className={`${textSubColor} hover:${textColor} transition-colors`}>
                {volume === 0 ? <VolumeX size={18} /> : volume < 0.5 ? <Volume1 size={18} /> : <Volume2 size={18} />}
            </button>
            <div className="flex-1 relative h-6 flex items-center group">
                {/* Track background */}
                <div className={`absolute w-full h-1.5 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-white/10'}`}>
                    {/* Active Fill */}
                     <div 
                        className={`h-full transition-all duration-75 ease-out ${isLightMode ? 'bg-indigo-500' : 'bg-indigo-400'}`}
                        style={{ width: `${volume * 100}%` }}
                     />
                </div>
                <input 
                    type="range" 
                    min="0" 
                    max="1" 
                    step="0.01" 
                    value={volume} 
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                 {/* Visual Thumb */}
                <div 
                    className="absolute h-4 w-4 bg-white rounded-full shadow-md pointer-events-none transition-all duration-75"
                    style={{ left: `calc(${volume * 100}% - 8px)` }}
                />
            </div>
        </div>

        {/* Controls */}
        <div className="w-full flex items-center justify-between mb-4">
            <button onClick={onShuffle} className={`${textSubColor} hover:${textColor} transition-colors p-2 active:scale-95`}>
                <Shuffle size={20} />
            </button>
            <div className="flex items-center space-x-6">
                <button onClick={onPrev} className={`${isLightMode ? 'text-slate-700 hover:text-indigo-600' : 'text-white/80 hover:text-white'} hover:scale-110 transition-all active:scale-90 p-2`}>
                    <SkipBack size={36} fill="currentColor" />
                </button>
                <button 
                    onClick={onPlayPause}
                    className={`w-20 h-20 rounded-[2.5rem] flex items-center justify-center shadow-2xl hover:scale-105 active:scale-95 transition-all
                        ${isLightMode ? 'bg-indigo-600 text-white' : 'bg-white text-black'}
                    `}
                >
                    {isPlaying ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
                </button>
                <button onClick={onNext} className={`${isLightMode ? 'text-slate-700 hover:text-indigo-600' : 'text-white/80 hover:text-white'} hover:scale-110 transition-all active:scale-90 p-2`}>
                    <SkipForward size={36} fill="currentColor" />
                </button>
            </div>
            <button className={`${textSubColor} hover:${textColor} transition-colors p-2`}>
                <Repeat size={20} />
            </button>
        </div>
      </div>
      
      <style>{`
        .mask-gradient {
            mask-image: linear-gradient(to bottom, transparent 0%, black 20%, black 80%, transparent 100%);
        }
      `}</style>
    </div>
  );
};

export default FullPlayer;
