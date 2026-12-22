import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronDown,
  Heart,
  Shuffle,
  Repeat,
  Mic2,
  Sparkles,
  Languages,
  Volume2,
  VolumeX,
  Volume1,
  Sliders,
  Video,
  Loader2,
} from 'lucide-react';
import Visualizer from './Visualizer';
import Equalizer from './Equalizer';
import KineticLyrics from './KineticLyrics';
import TrackArtwork from './TrackArtwork';
import { Track, AIState, EqualizerSettings } from '../types';
import { formatDuration } from '../services/glassnoteService';

interface FullPlayerProps {
  track: Track;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  repeatMode: boolean;
  onToggleRepeat: () => void;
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
  kineticIntensity: 'subtle' | 'expressive';
  onShuffle: () => void;
  showYouTubeVideo?: boolean;
  onToggleYouTubeVideo?: () => void;
}

const FullPlayer: React.FC<FullPlayerProps> = ({
  track,
  isPlaying,
  isBuffering,
  playbackError,
  currentTime,
  duration,
  volume,
  repeatMode,
  onToggleRepeat,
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
  kineticIntensity,
  onShuffle,
  showYouTubeVideo,
  onToggleYouTubeVideo,
}) => {
  // Original NEBULA default: 'art'
  const [viewMode, setViewMode] = useState<'art' | 'lyrics' | 'eq'>('art');
  const [isSeeking, setIsSeeking] = useState(false);
  const [localSeekTime, setLocalSeekTime] = useState(0);

  const visualizerColor = accentColor || '#818cf8';
  const bgBase = isLightMode ? '#f8fafc' : themeColor || '#0f172a';
  const textColor = isLightMode ? 'text-slate-800' : 'text-white';
  const textSubColor = isLightMode ? 'text-slate-500' : 'text-white/50';
  const glassBg = isLightMode ? 'bg-white/60' : 'bg-white/5';
  const glassHover = isLightMode ? 'hover:bg-slate-200' : 'hover:bg-white/10';

  const effectiveDuration = duration || track.duration || 1;
  const activeTime = isSeeking ? localSeekTime : currentTime;
  const progressPercent = Math.min(100, Math.max(0, (activeTime / effectiveDuration) * 100));

  // Signature animated sine-wave timeline path from original NEBULA
  const wavePath = useMemo(() => {
    const wavelength = 40;
    const amplitude = 6;
    const y = 16;
    const width = 4000;
    let d = `M 0 ${y}`;
    d += ` Q ${wavelength / 4} ${y - amplitude} ${wavelength / 2} ${y}`;
    for (let x = wavelength; x <= width; x += wavelength / 2) {
      d += ` T ${x} ${y}`;
    }
    return d;
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col animate-slide-up overflow-hidden pb-safe ${
        isLightMode ? 'bg-slate-50' : 'bg-black/95'
      }`}
    >
      {/* Background Ambient Glow */}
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
          style={{
            background: `linear-gradient(to top right, ${bgBase} 0%, ${isLightMode ? '#fff' : 'black'} 60%, ${bgBase} 100%)`,
          }}
        />
      )}

      {/* Header (original NEBULA layout) */}
      <div className="relative z-10 flex items-center justify-between px-6 pt-10 pb-4 pt-safe">
        <button
          onClick={onClose}
          aria-label="Close player"
          className={`p-3 rounded-full transition-colors backdrop-blur-md ${glassBg} ${glassHover}`}
        >
          <ChevronDown size={24} className={textColor} />
        </button>

        <div className="flex flex-col items-center min-w-0 px-2">
          <span className={`text-xs font-bold tracking-[0.2em] uppercase ${textSubColor}`}>Now Playing</span>
          <span className={`text-[10px] font-mono mt-0.5 truncate max-w-[140px] ${textSubColor}`}>
            {track.album}
          </span>
        </div>

        <div className="flex items-center space-x-1.5">
          {onToggleYouTubeVideo && (
            <button
              onClick={onToggleYouTubeVideo}
              aria-label="Toggle video"
              className={`p-2.5 rounded-full transition-all backdrop-blur-md ${
                showYouTubeVideo ? 'bg-indigo-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`
              }`}
            >
              <Video size={18} />
            </button>
          )}
          <button
            onClick={() => setViewMode(viewMode === 'eq' ? 'art' : 'eq')}
            aria-label="Equalizer"
            className={`p-2.5 rounded-full transition-all backdrop-blur-md ${
              viewMode === 'eq' ? 'bg-indigo-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`
            }`}
          >
            <Sliders size={18} />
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
            aria-label="Lyrics"
            className={`p-2.5 rounded-full transition-all backdrop-blur-md ${
              viewMode === 'lyrics' ? 'bg-indigo-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`
            }`}
          >
            {aiState.isFetchingLyrics ? <Languages className="animate-spin" size={18} /> : <Languages size={18} />}
          </button>
          <button
            onClick={onAiAction}
            disabled={aiState.isLoading}
            aria-label="DJ intro"
            className={`p-2.5 rounded-full transition-all backdrop-blur-md ${
              aiState.generatedText ? 'bg-rose-500 text-white shadow-lg' : `${glassBg} ${textSubColor}`
            }`}
          >
            {aiState.isLoading ? <Sparkles className="animate-spin" size={18} /> : <Mic2 size={18} />}
          </button>
        </div>
      </div>

      {/* Main Content Area (original NEBULA centered max-w-md) */}
      <div className="flex-1 relative flex flex-col items-center justify-center w-full px-8 max-w-md mx-auto z-10 min-h-0">
        {viewMode === 'art' && (
          <div className="w-full flex flex-col items-center animate-fade-in">
            <div
              className={`w-full aspect-square max-h-[42vh] rounded-[2.5rem] overflow-hidden shadow-2xl relative group transition-transform duration-700 ease-out ${
                isPlaying ? 'scale-100' : 'scale-95 opacity-90'
              } ${isPlaying && eqSettings.is3DMode ? 'animate-sway' : ''} ${
                isLightMode ? 'bg-white border-2 border-slate-100' : 'bg-slate-900 border border-white/10'
              }`}
            >
              {/* Soft artwork backdrop */}
              {track.artworkUrl && (
                <div className="absolute inset-0 opacity-45">
                  <TrackArtwork
                    src={track.artworkUrl}
                    title={track.title}
                    artist={track.artist}
                    className="w-full h-full"
                    roundedClass="rounded-none"
                  />
                </div>
              )}
              <div className="absolute inset-0 opacity-75 z-10">
                <Visualizer getFrequencyData={getFrequencyData} isPlaying={isPlaying} color={visualizerColor} />
              </div>
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                <div
                  className={`w-32 h-32 rounded-full border-[6px] flex items-center justify-center backdrop-blur-sm shadow-xl ${
                    isPlaying ? 'animate-spin-slow' : ''
                  } ${isLightMode ? 'border-white bg-white/30' : 'border-white/10 bg-black/40'}`}
                >
                  <div
                    className={`w-10 h-10 rounded-full shadow-[0_0_20px_rgba(255,255,255,0.2)] ${
                      isLightMode ? 'bg-indigo-500/25' : 'bg-white/25'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div className="w-full mt-8 mb-4 flex items-end justify-between">
              <div className="flex-1 min-w-0 mr-4">
                <h2 className={`text-3xl font-bold tracking-tight leading-tight truncate ${textColor}`}>
                  {track.title}
                </h2>
                <p className={`text-lg font-medium truncate mt-1 ${textSubColor}`}>{track.artist}</p>
              </div>
              <button onClick={onToggleLike} aria-label="Toggle like" className="mb-2 transition-transform active:scale-75">
                <Heart
                  size={28}
                  className={
                    track.isLiked
                      ? 'fill-rose-500 text-rose-500'
                      : isLightMode
                        ? 'text-slate-300 hover:text-rose-400'
                        : 'text-white/25 hover:text-white'
                  }
                />
              </button>
            </div>
          </div>
        )}

        {viewMode === 'lyrics' && (
          <div className="w-full h-full flex flex-col animate-fade-in pt-2 min-h-0">
            <div className="mb-2 text-center shrink-0">
              <h2 className={`text-xl font-bold truncate ${textColor}`}>{track.title}</h2>
              <p className={`text-xs ${textSubColor}`}>{track.artist}</p>
            </div>
            <div className="flex-1 min-h-0">
              <KineticLyrics
                lines={track.lyrics}
                meta={track.lyricsMeta}
                currentTime={activeTime}
                isLoading={aiState.isFetchingLyrics}
                onSeek={onSeek}
                onFetchLyrics={onFetchLyrics}
                accentColor={accentColor || undefined}
                isLightMode={isLightMode}
                intensity={kineticIntensity}
                compact
              />
            </div>
          </div>
        )}

        {viewMode === 'eq' && <Equalizer settings={eqSettings} onChange={onEqChange} isLightMode={isLightMode} />}

        {(playbackError || aiState.generatedText) && (
          <p className={`text-xs text-center mb-1 ${playbackError ? 'text-rose-400' : textSubColor}`}>
            {playbackError || aiState.generatedText}
          </p>
        )}

        {/* Signature Animated Wave Timeline Scrubber */}
        <div className="w-full mb-5 group relative select-none">
          <div className="relative h-14 flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className={`w-full h-1 rounded-full ${isLightMode ? 'bg-slate-200' : 'bg-white/10'}`} />
            </div>
            <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${progressPercent}%` }}>
              <svg
                className="h-full absolute left-0 top-0 overflow-visible"
                style={{ width: '4000px', maxWidth: 'none' }}
                viewBox="0 0 4000 32"
                preserveAspectRatio="none"
              >
                <path
                  d={wavePath}
                  fill="none"
                  stroke={accentColor || (isLightMode ? '#6366f1' : 'white')}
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
              style={{ left: `${progressPercent}%`, transform: 'translateX(-50%)' }}
            />
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={0.1}
              value={Math.min(effectiveDuration, activeTime)}
              aria-label="Seek timeline"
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
            <div className={`absolute top-10 w-full flex justify-between text-[10px] font-mono font-bold tracking-widest tabular-nums ${textSubColor}`}>
              <span>{formatDuration(activeTime)}</span>
              <span>{formatDuration(effectiveDuration)}</span>
            </div>
          </div>
        </div>

        {/* Volume Slider */}
        <div className="w-full flex items-center space-x-3 mb-6 px-2">
          <button
            onClick={() => onVolumeChange(volume === 0 ? 0.85 : 0)}
            aria-label="Mute toggle"
            className={`${textSubColor} transition-colors`}
          >
            {volume === 0 ? <VolumeX size={18} /> : volume < 0.5 ? <Volume1 size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="flex-1 relative h-6 flex items-center group">
            <div className={`absolute w-full h-1.5 rounded-full overflow-hidden ${isLightMode ? 'bg-slate-200' : 'bg-white/10'}`}>
              <div
                className={`h-full transition-all duration-75 ease-out ${isLightMode ? 'bg-indigo-500' : 'bg-indigo-400'}`}
                style={{ width: `${volume * 100}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              aria-label="Volume"
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div
              className="absolute h-4 w-4 bg-white rounded-full shadow-md pointer-events-none transition-all duration-75"
              style={{ left: `calc(${volume * 100}% - 8px)` }}
            />
          </div>
        </div>

        {/* Controls (signature big squircle Play/Pause button) */}
        <div className="w-full flex items-center justify-between mb-4">
          <button
            onClick={onShuffle}
            aria-label="Shuffle"
            className={`${textSubColor} transition-colors p-2 active:scale-95`}
          >
            <Shuffle size={20} />
          </button>
          <div className="flex items-center space-x-6">
            <button
              onClick={onPrev}
              aria-label="Previous track"
              className={`${isLightMode ? 'text-slate-700 hover:text-indigo-600' : 'text-white/80 hover:text-white'} hover:scale-110 transition-all active:scale-90 p-2`}
            >
              <SkipBack size={36} fill="currentColor" />
            </button>
            <button
              onClick={onPlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`w-20 h-20 rounded-[2.5rem] flex items-center justify-center shadow-2xl hover:scale-105 active:scale-95 transition-all ${
                isLightMode ? 'bg-indigo-600 text-white' : 'bg-white text-black'
              }`}
            >
              {isBuffering ? (
                <Loader2 size={28} className="animate-spin" />
              ) : isPlaying ? (
                <Pause size={32} fill="currentColor" />
              ) : (
                <Play size={32} fill="currentColor" className="ml-1" />
              )}
            </button>
            <button
              onClick={onNext}
              aria-label="Next track"
              className={`${isLightMode ? 'text-slate-700 hover:text-indigo-600' : 'text-white/80 hover:text-white'} hover:scale-110 transition-all active:scale-90 p-2`}
            >
              <SkipForward size={36} fill="currentColor" />
            </button>
          </div>
          <button
            onClick={onToggleRepeat}
            aria-label="Repeat"
            className={`${repeatMode ? (isLightMode ? 'text-indigo-600' : 'text-indigo-400') : textSubColor} transition-colors p-2`}
          >
            <Repeat size={20} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default FullPlayer;
