import React from 'react';
import { Heart, Play, RefreshCw } from 'lucide-react';
import { Track } from '../types';
import { formatDuration, formatPlayCount } from '../services/glassnoteService';
import TrackArtwork from './TrackArtwork';

export type DiscoverSource = 'youtube' | 'audius';

interface DiscoverViewProps {
  source: DiscoverSource;
  onSelectSource: (source: DiscoverSource) => void;
  tracks: Track[];
  genres: string[];
  selectedGenre: string;
  onSelectGenre: (genre: string) => void;
  onRefresh: () => void;
  isLoading: boolean;
  error: string | null;
  currentTrackId?: string;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent) => void;
  isLightMode: boolean;
}

const DiscoverView: React.FC<DiscoverViewProps> = ({
  source,
  onSelectSource,
  tracks,
  genres,
  selectedGenre,
  onSelectGenre,
  onRefresh,
  isLoading,
  error,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onToggleLike,
  isLightMode,
}) => {
  const textPrimary = isLightMode ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightMode ? 'text-slate-500' : 'text-white/50';

  const featured = tracks[0];
  const restTracks = tracks.slice(1);

  return (
    <div className="h-full overflow-y-auto no-scrollbar px-4 pb-44 max-w-2xl mx-auto w-full">
      {/* Source + Refresh row */}
      <div className="flex items-center justify-between gap-3 pb-3">
        <div className="flex items-center space-x-2">
          {([
            { id: 'youtube', label: 'YouTube' },
            { id: 'audius', label: 'Audius' },
          ] as const).map((tab) => {
            const active = source === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectSource(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  active
                    ? isLightMode
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white/15 text-white border border-white/20'
                    : isLightMode
                      ? 'text-slate-600 hover:bg-slate-200/70'
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onRefresh}
          disabled={isLoading}
          aria-label="Refresh songs"
          className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors ${
            isLightMode ? 'hover:bg-slate-200 text-slate-600' : 'bg-white/5 hover:bg-white/10 text-white/70'
          }`}
        >
          <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Category Pills */}
      <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pb-4">
        {genres.map((genre) => {
          const isActive = selectedGenre === genre;
          return (
            <button
              key={genre}
              onClick={() => onSelectGenre(genre)}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                isActive
                  ? isLightMode
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/30'
                  : isLightMode
                    ? 'bg-slate-200/60 text-slate-600 hover:bg-slate-200'
                    : 'bg-white/5 text-white/50 hover:text-white hover:bg-white/10'
              }`}
            >
              {genre}
            </button>
          );
        })}
      </div>

      {isLoading && tracks.length === 0 && (
        <div className="space-y-3 pt-2 animate-fade-in">
          <div className={`h-44 rounded-3xl animate-pulse ${isLightMode ? 'bg-slate-200' : 'bg-white/5'}`} />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={`h-16 rounded-2xl animate-pulse ${isLightMode ? 'bg-slate-200/70' : 'bg-white/5'}`} />
          ))}
        </div>
      )}

      {error && !isLoading && (
        <div className={`rounded-3xl p-6 text-center my-4 border ${isLightMode ? 'bg-white/70 border-slate-200' : 'bg-white/5 border-white/10'}`}>
          <p className={`font-bold ${textPrimary}`}>Unable to load songs</p>
          <p className={`text-xs mt-1 ${textSecondary}`}>{error}</p>
          <button
            onClick={onRefresh}
            className={`mt-4 min-h-[40px] px-5 rounded-full text-xs font-bold ${
              isLightMode ? 'bg-indigo-600 text-white' : 'bg-white text-black'
            }`}
          >
            Try again
          </button>
        </div>
      )}

      {featured && (
        <button
          onClick={() => onPlayTrack(featured, tracks)}
          className="w-full text-left relative rounded-3xl overflow-hidden mb-5 group block shadow-xl active:scale-[0.99] transition-transform"
        >
          <div className="relative h-48 w-full">
            <TrackArtwork
              src={featured.artworkUrl}
              title={featured.title}
              artist={featured.artist}
              className="w-full h-full"
              roundedClass="rounded-none"
              iconSize={40}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-white/75 mb-1">
                  {featured.source === 'youtube' ? 'YouTube' : featured.genre || 'Trending'}
                  {featured.playCount ? ` · ${formatPlayCount(featured.playCount)}` : ''}
                </p>
                <h3 className="text-xl font-bold text-white truncate">{featured.title}</h3>
                <p className="text-xs text-white/75 truncate">{featured.artist}</p>
              </div>
              <span className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform">
                <Play size={18} fill="currentColor" className="ml-0.5" />
              </span>
            </div>
          </div>
        </button>
      )}

      <div className="space-y-2">
        {restTracks.map((track) => {
          const active = currentTrackId === track.id;
          return (
            <div
              key={track.id}
              onClick={() => onPlayTrack(track, tracks)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPlayTrack(track, tracks);
                }
              }}
              className={`group flex items-center justify-between p-3 rounded-2xl transition-all cursor-pointer border ${
                active
                  ? isLightMode
                    ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                    : 'bg-white/10 border-white/10 shadow-lg'
                  : isLightMode
                    ? 'hover:bg-slate-200/60 border-transparent'
                    : 'hover:bg-white/5 border-transparent'
              }`}
            >
              <div className="flex items-center flex-1 min-w-0">
                <TrackArtwork
                  src={track.artworkUrl}
                  title={track.title}
                  artist={track.artist}
                  className="w-12 h-12 mr-4"
                  roundedClass="rounded-xl"
                  isPlaying={active && isPlaying}
                />
                <div className="truncate">
                  <h4 className={`font-semibold truncate text-sm ${active ? (isLightMode ? 'text-indigo-700' : 'text-indigo-300') : textPrimary}`}>
                    {track.title}
                  </h4>
                  <p className={`text-xs truncate mt-0.5 ${textSecondary}`}>
                    {track.artist}
                    {track.duration > 0 ? ` · ${formatDuration(track.duration)}` : ''}
                  </p>
                </div>
              </div>
              <button
                onClick={(e) => onToggleLike(track, e)}
                aria-label="Toggle like"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-all active:scale-90 ${
                  track.isLiked
                    ? 'text-pink-500'
                    : isLightMode
                      ? 'text-slate-400 hover:text-slate-700'
                      : 'text-white/25 hover:text-white/65'
                }`}
              >
                <Heart size={19} fill={track.isLiked ? 'currentColor' : 'none'} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default DiscoverView;
