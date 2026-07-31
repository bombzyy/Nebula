
import React, { useState, useMemo } from 'react';
import { Track, LibraryTab } from '../types';
import { Heart, Music, Disc, Mic2, Play } from 'lucide-react';

interface LibraryProps {
  tracks: Track[];
  onPlay: (index: number) => void;
  onToggleLike: (id: string, e: React.MouseEvent) => void;
  currentTrackId?: string;
}

const LibraryView: React.FC<LibraryProps> = ({ tracks, onPlay, onToggleLike, currentTrackId }) => {
  const [activeTab, setActiveTab] = useState<LibraryTab>('songs');

  const filteredTracks = useMemo(() => {
    if (activeTab === 'liked') {
      return tracks.filter(t => t.isLiked);
    }
    return tracks;
  }, [activeTab, tracks]);

  // Grouping logic for Albums/Artists
  const groupedItems = useMemo(() => {
    if (activeTab === 'songs' || activeTab === 'liked') return null;
    
    const groups: Record<string, Track[]> = {};
    tracks.forEach(t => {
      const key = activeTab === 'albums' ? t.album : t.artist;
      if (!groups[key]) groups[key] = [];
      groups[key].push(t);
    });
    return groups;
  }, [activeTab, tracks]);

  const renderTabs = () => (
    <div className="flex space-x-6 overflow-x-auto pb-4 mb-2 no-scrollbar">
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
            className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-all whitespace-nowrap
              ${isActive 
                ? 'bg-white/10 text-white font-bold border border-white/20' 
                : 'text-white/50 hover:text-white hover:bg-white/5'}`}
          >
            <Icon size={16} className={isActive ? 'text-indigo-400' : ''} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderContent = () => {
    if (activeTab === 'songs' || activeTab === 'liked') {
      if (filteredTracks.length === 0) {
        return (
          <div className="flex flex-col items-center justify-center h-64 text-white/30">
            <Music size={48} className="mb-4 opacity-50" />
            <p>No tracks found</p>
          </div>
        );
      }
      return (
        <div className="space-y-2 pb-32">
          {filteredTracks.map((track) => {
            const originalIndex = tracks.findIndex(t => t.id === track.id);
            const isPlaying = currentTrackId === track.id;
            return (
              <div
                key={track.id}
                onClick={() => onPlay(originalIndex)}
                className={`group flex items-center justify-between p-3 rounded-2xl transition-all cursor-pointer
                  ${isPlaying ? 'bg-white/10 border border-white/10 shadow-lg' : 'hover:bg-white/5 border border-transparent'}`}
              >
                <div className="flex items-center flex-1 min-w-0">
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center mr-4 shrink-0 transition-colors
                    ${isPlaying ? 'bg-indigo-500' : 'bg-white/5 group-hover:bg-white/10'}`}>
                    {isPlaying ? <div className="w-2 h-2 bg-white rounded-full animate-pulse" /> : <Music size={20} className="text-white/50" />}
                  </div>
                  <div className="truncate">
                    <h4 className={`font-semibold truncate ${isPlaying ? 'text-indigo-300' : 'text-white'}`}>{track.title}</h4>
                    <p className="text-xs text-white/50 truncate">{track.artist} • {track.album}</p>
                  </div>
                </div>
                <button
                  onClick={(e) => onToggleLike(track.id, e)}
                  className={`p-3 rounded-full transition-all active:scale-90 ${track.isLiked ? 'text-pink-500' : 'text-white/20 hover:text-white/60'}`}
                >
                  <Heart size={20} fill={track.isLiked ? "currentColor" : "none"} />
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    // Grid View for Albums/Artists
    return (
      <div className="grid grid-cols-2 gap-4 pb-32">
        {Object.entries(groupedItems || {}).map(([name, groupTracks]) => {
          const list = groupTracks as Track[];
          return (
            <div 
              key={name} 
              onClick={() => onPlay(tracks.indexOf(list[0]))} // Plays first song of album
              className="bg-white/5 hover:bg-white/10 p-4 rounded-3xl border border-white/5 cursor-pointer active:scale-95 transition-all"
            >
              <div className="aspect-square bg-gradient-to-br from-indigo-900/50 to-purple-900/50 rounded-2xl mb-3 flex items-center justify-center relative overflow-hidden group">
                  <Disc size={40} className="text-white/20 group-hover:rotate-12 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play fill="white" className="text-white" />
                  </div>
              </div>
              <h3 className="font-bold text-white truncate">{name}</h3>
              <p className="text-xs text-white/50">{list.length} tracks</p>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col px-4">
      {renderTabs()}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {renderContent()}
      </div>
    </div>
  );
};

export default LibraryView;
