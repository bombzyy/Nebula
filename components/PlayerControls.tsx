import React from 'react';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';

interface PlayerControlsProps {
  isPlaying: boolean;
  onPlayPause: (e?: React.MouseEvent) => void;
  onNext: () => void;
  onPrev: () => void;
  currentTime: number;
  duration: number;
  onSeek: (val: number) => void;
  title: string;
  artist: string;
  hasTracks: boolean;
}

const formatTime = (time: number) => {
  if (isNaN(time)) return "0:00";
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const PlayerControls: React.FC<PlayerControlsProps> = ({
  isPlaying,
  onPlayPause,
  onNext,
  onPrev,
  currentTime,
  duration,
  onSeek,
  title,
  artist,
  hasTracks
}) => {
  return (
    <div className="flex flex-col w-full space-y-6 px-2">
      
      {/* Song Info */}
      <div className="flex flex-col items-start px-2">
        <h2 className="text-2xl font-bold text-white tracking-tight line-clamp-1 w-full text-left">{title}</h2>
        <p className="text-indigo-200 font-medium line-clamp-1 text-lg">{artist}</p>
      </div>

      {/* Progress Bar - Thicker for touch */}
      <div className="w-full space-y-2">
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:accent-indigo-400 transition-all"
        />
        <div className="flex justify-between items-center text-xs text-slate-400 font-mono px-1">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Main Controls */}
      <div className="flex items-center justify-between px-4 py-2">
        <button 
            onClick={onPrev}
            disabled={!hasTracks}
            className="text-slate-300 hover:text-white disabled:opacity-30 active:scale-95 transition-transform p-4"
        >
          <SkipBack size={36} />
        </button>

        <button
          onClick={onPlayPause}
          disabled={!hasTracks}
          className="bg-white text-slate-900 rounded-full p-6 shadow-xl shadow-indigo-500/20 active:scale-95 transition-transform disabled:opacity-50"
        >
          {isPlaying ? <Pause size={40} fill="currentColor" /> : <Play size={40} fill="currentColor" className="ml-1" />}
        </button>

        <button 
            onClick={onNext}
            disabled={!hasTracks}
            className="text-slate-300 hover:text-white disabled:opacity-30 active:scale-95 transition-transform p-4"
        >
          <SkipForward size={36} />
        </button>
      </div>
    </div>
  );
};

export default PlayerControls;