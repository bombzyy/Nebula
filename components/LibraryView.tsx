import React, { useState, useMemo } from 'react';
import { Track, LibraryTab } from '../types';
import { Heart, Music, Disc, Mic2, Play, Plus } from 'lucide-react';
import { formatDuration } from '../services/glassnoteService';
import TrackArtwork from './TrackArtwork';

interface LibraryProps {
  tracks: Track[];
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent) => void;
  onUploadFiles: (e: React.ChangeEvent<HTMLInputElement>) => void;
  currentTrackId?: string;
  isPlaying: boolean;
  isLightMode: boolean;
}

const LibraryView: React.FC<LibraryProps> = ({
  tracks,
  onPlayTrack,
  onToggleLike,
  onUploadFiles,
  currentTrackId,
  isPlaying,
  isLightMode,
}) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>('songs');

  const textPrimary = isLightMode ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightMode ? 'text-slate-500' : 'text-white/50';

  const filteredTracks = useMemo(() => {
    if (activeTab === 'liked') {
      return tracks.filter((t) => t.isLiked);
    }
    return tracks;
  }, [activeTab, tracks]);

  const groupedItems = useMemo(() => {
    if (activeTab === 'songs' || activeTab === 'liked') return null;
    const groups: Record<string, Track[]> = {};
    tracks.forEach((t) => {
      const key = activeTab === 'albums' ? t.album || 'Unknown Album' : t.artist || 'Unknown Artist';
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    });
    return groups;
  }, [activeTab, tracks]);

  return (
    <div className="h-full flex flex-col px-4 max-w-2xl mx-auto w-full">
      {/* Classic Round Tab Bar */}
      <div className="flex items-center justify-between gap-2 pb-4 shrink-0">
        <div className="flex space-x-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'songs', label: 'Songs', icon: Music },
            { id: 'albums', label: 'Albums', icon: Disc },
            { id: 'artists', label: 'Artists', icon: Mic2 },
            { id: 'liked', label: 'Liked', icon: Heart },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as LibraryTab)}
                className={`min-h-[40px] flex items-center space-x-2 px-4 py-2 rounded-full transition-all whitespace-nowrap shrink-0 text-sm ${
                  isActive
                    ? isLightMode
                      ? 'bg-indigo-600 text-white font-bold shadow-sm'
                      : 'bg-white/10 text-white font-bold border border-white/20'
                    : isLightMode
                      ? 'text-slate-600 hover:bg-slate-200/70'
                      : 'text-white/50 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon size={15} className={isActive && !isLightMode ? 'text-indigo-400' : ''} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <label
          className={`min-h-[40px] min-w-[40px] px-3 rounded-full cursor-pointer flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 active:scale-95 transition-transform ${
            isLightMode ? 'bg-indigo-600 text-white' : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title="Import audio files"
        >
          <Plus size={16} />
          <span className="hidden sm:inline">Add</span>
          <input type="file" multiple accept="audio/*" onChange={onUploadFiles} className="hidden" />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar pb-44">
        {activeTab === 'songs' || activeTab === 'liked' ? (
          filteredTracks.length === 0 ? (
            <div className={`flex flex-col items-center justify-center h-64 text-center px-6 ${textSecondary}`}>
              <Music size={48} className="mb-4 opacity-40" />
              <p className="font-medium">No tracks found</p>
              <p className="text-xs mt-1 opacity-75">
                {activeTab === 'liked'
                  ? 'Heart songs from Discover or Search to keep them here.'
                  : 'Tap + to import local audio or heart songs while browsing.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredTracks.map((track) => {
                const active = currentTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    onClick={() => onPlayTrack(track, filteredTracks)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPlayTrack(track, filteredTracks);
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
                        <h4 className={`font-semibold truncate ${active ? (isLightMode ? 'text-indigo-700' : 'text-indigo-300') : textPrimary}`}>
                          {track.title}
                        </h4>
                        <p className={`text-xs truncate mt-0.5 ${textSecondary}`}>
                          {track.artist} · {track.album}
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
                      <Heart size={20} fill={track.isLiked ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {Object.entries(groupedItems || {}).map(([name, groupTracks]) => {
              const list = groupTracks as Track[];
              return (
                <button
                  key={name}
                  onClick={() => onPlayTrack(list[0], list)}
                  className={`text-left p-4 rounded-3xl border cursor-pointer active:scale-95 transition-all ${
                    isLightMode
                      ? 'bg-white/70 hover:bg-white border-slate-200'
                      : 'bg-white/5 hover:bg-white/10 border-white/5'
                  }`}
                >
                  <div className="aspect-square rounded-2xl mb-3 flex items-center justify-center relative overflow-hidden group">
                    <TrackArtwork
                      src={list[0]?.artworkUrl}
                      title={name}
                      artist={list[0]?.artist}
                      className="w-full h-full"
                      roundedClass="rounded-2xl"
                      iconSize={36}
                    />
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play fill="white" className="text-white" />
                    </div>
                  </div>
                  <h3 className={`font-bold truncate ${textPrimary}`}>{name}</h3>
                  <p className={`text-xs ${textSecondary}`}>{list.length} tracks</p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default LibraryView;
