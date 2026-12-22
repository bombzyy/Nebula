import React, { useEffect, useRef, useState } from 'react';
import { Search as SearchIcon, X, Heart, Loader2 } from 'lucide-react';
import { SearchSourceFilter, Track } from '../types';
import { formatDuration, searchMusic } from '../services/glassnoteService';
import TrackArtwork from './TrackArtwork';

interface SearchViewProps {
  likedIds: Set<string>;
  currentTrackId?: string;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onToggleLike: (track: Track, e: React.MouseEvent) => void;
  isLightMode: boolean;
}

const SUGGESTIONS = ['Husn Anuv Jain', 'Lo-fi chill beats', 'Arijit Singh', 'Synthwave', 'Ambient piano', 'Pop hits'];

const SearchView: React.FC<SearchViewProps> = ({
  likedIds,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onToggleLike,
  isLightMode,
}) => {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<SearchSourceFilter>('all');
  const [results, setResults] = useState<Track[]>([]);
  const [counts, setCounts] = useState<{ audius: number; youtube: number }>({ audius: 0, youtube: 0 });
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = async (term: string, activeSource: SearchSourceFilter) => {
    const trimmed = term.trim();
    if (!trimmed) {
      setResults([]);
      setHasSearched(false);
      setError(null);
      return;
    }

    setIsSearching(true);
    setError(null);
    setHasSearched(true);
    try {
      const data = await searchMusic(trimmed, activeSource, likedIds);
      setResults(data.tracks);
      setCounts({ audius: data.audiusCount, youtube: data.youtubeCount });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not complete search.');
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.trim().length >= 2) {
        runSearch(query, source);
      } else if (!query.trim()) {
        setResults([]);
        setHasSearched(false);
      }
    }, 380);
    return () => clearTimeout(timer);
  }, [query, source]);

  const textPrimary = isLightMode ? 'text-slate-900' : 'text-white';
  const textSecondary = isLightMode ? 'text-slate-500' : 'text-white/50';

  return (
    <div className="h-full overflow-y-auto no-scrollbar px-4 pb-44 max-w-2xl mx-auto w-full">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(query, source);
        }}
        className={`rounded-full flex items-center gap-3 px-4 h-12 mb-3 border backdrop-blur-md ${
          isLightMode ? 'bg-white/80 border-slate-200' : 'bg-white/10 border-white/10'
        }`}
      >
        <SearchIcon size={18} className={textSecondary} />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search YouTube or Audius songs..."
          className={`flex-1 bg-transparent text-sm focus:outline-none ${textPrimary}`}
          autoComplete="off"
        />
        {isSearching && <Loader2 size={16} className={`animate-spin ${textSecondary}`} />}
        {query && !isSearching && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
              setHasSearched(false);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full ${textSecondary}`}
          >
            <X size={16} />
          </button>
        )}
      </form>

      <div className="flex items-center space-x-2 mb-5">
        {([
          { id: 'all', label: 'All' },
          { id: 'youtube', label: 'YouTube' },
          { id: 'audius', label: 'Audius' },
        ] as const).map((tab) => {
          const active = source === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSource(tab.id)}
              className={`min-h-[36px] px-4 rounded-full text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                active
                  ? isLightMode
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/15 text-white border border-white/20'
                  : isLightMode
                    ? 'bg-slate-200/60 text-slate-600'
                    : 'bg-white/5 text-white/50 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
        {results.length > 0 && (
          <span className={`ml-auto text-xs font-mono tabular-nums ${textSecondary}`}>
            {counts.youtube} YT · {counts.audius} Audius
          </span>
        )}
      </div>

      {!hasSearched && !isSearching && (
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              onClick={() => {
                setQuery(item);
                runSearch(item, source);
              }}
              className={`min-h-[48px] px-4 rounded-2xl text-left text-sm font-medium border transition-all active:scale-95 ${
                isLightMode
                  ? 'bg-white/70 border-slate-200 text-slate-800 hover:bg-white'
                  : 'bg-white/5 border-white/5 text-white/80 hover:bg-white/10'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="py-10 text-center">
          <p className={`text-sm font-semibold ${textPrimary}`}>{error}</p>
        </div>
      )}

      {hasSearched && !isSearching && !error && results.length === 0 && (
        <div className={`py-14 text-center ${textSecondary}`}>
          <p className="font-medium">No songs found</p>
          <p className="text-xs mt-1">Try another title or artist name.</p>
        </div>
      )}

      <div className="space-y-2">
        {results.map((track) => {
          const active = currentTrackId === track.id;
          return (
            <div
              key={track.id}
              onClick={() => onPlayTrack(track, results)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPlayTrack(track, results);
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
                    {track.artist} · {track.source === 'youtube' ? 'YouTube' : 'Audius'}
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

export default SearchView;
