import React, { useEffect, useMemo, useRef } from 'react';
import { RefreshCw, AlignLeft } from 'lucide-react';
import { LyricLine, LyricsMeta } from '../types';

interface KineticLyricsProps {
  lines?: LyricLine[];
  meta?: LyricsMeta;
  currentTime: number;
  isLoading: boolean;
  onSeek: (time: number) => void;
  onFetchLyrics: () => void;
  accentColor?: string;
  isLightMode: boolean;
  intensity?: 'subtle' | 'expressive';
  compact?: boolean;
}

function describeSource(meta?: LyricsMeta): string {
  if (!meta) return '';
  const parts: string[] = [];
  switch (meta.source) {
    case 'lrclib-yaml':
      parts.push('LRCLIB', 'Word-synced');
      break;
    case 'lrclib-enhanced':
      parts.push('LRCLIB', 'Enhanced LRC');
      break;
    case 'lrclib-lrc':
      parts.push('LRCLIB', 'Syllable-interpolated');
      break;
    case 'lrclib-plain':
      parts.push('LRCLIB', 'Timed text');
      break;
    case 'ai-fallback':
      parts.push('Synced estimate');
      break;
    default:
      return '';
  }
  if (meta.hasDuetLanes) parts.push('Duet lanes');
  if (meta.cached) parts.push('Cached');
  return parts.join(' · ');
}

const KineticLyrics: React.FC<KineticLyricsProps> = ({
  lines,
  meta,
  currentTime,
  isLoading,
  onSeek,
  onFetchLyrics,
  accentColor,
  isLightMode,
  intensity = 'expressive',
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lastActiveRef = useRef<number>(-1);

  const activeIndices = useMemo(() => {
    if (!lines || lines.length === 0) return new Set<number>();
    const active = new Set<number>();
    let latestStarted = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const end = line.endTime ?? (lines[i + 1]?.time ?? line.time + 4);
      if (currentTime >= line.time && currentTime <= end) {
        active.add(i);
      }
      if (currentTime >= line.time) {
        latestStarted = i;
      }
    }

    if (active.size === 0 && latestStarted !== -1) {
      active.add(latestStarted);
    }
    return active;
  }, [lines, currentTime]);

  const primaryActiveIndex = useMemo(() => {
    if (activeIndices.size === 0) return -1;
    let first = -1;
    activeIndices.forEach((idx) => {
      if (first === -1 || idx < first) first = idx;
    });
    return first;
  }, [activeIndices]);

  // Smoothly keep the active kinetic lyric line centered inside the glass viewport
  useEffect(() => {
    if (primaryActiveIndex === -1 || primaryActiveIndex === lastActiveRef.current) return;
    lastActiveRef.current = primaryActiveIndex;
    const container = containerRef.current;
    const activeEl = lineRefs.current[primaryActiveIndex];
    if (!container || !activeEl) return;

    const target = activeEl.offsetTop - container.clientHeight * 0.36 + activeEl.clientHeight * 0.5;
    container.scrollTo({
      top: Math.max(0, target),
      behavior: 'smooth',
    });
  }, [primaryActiveIndex]);

  const textPrimary = isLightMode ? 'text-slate-900' : 'text-white';
  const textMuted = isLightMode ? 'text-slate-500' : 'text-white/45';
  const activeGlowColor = accentColor || (isLightMode ? '#0f172a' : '#f8fafc');
  const sourceLabel = describeSource(meta);

  if (isLoading) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center animate-fade-in">
        <RefreshCw size={22} className={`animate-spin mb-4 ${textMuted}`} />
        <p className={`font-display text-xl font-semibold tracking-tight ${textPrimary}`}>
          Syncing lyrics
        </p>
        <p className={`text-xs mt-1.5 ${textMuted}`}>
          Checking LRCLIB word-synced timelines and cleaning track metadata
        </p>
      </div>
    );
  }

  if (!lines || lines.length === 0) {
    return (
      <div className="h-full w-full flex flex-col items-center justify-center px-6 text-center animate-fade-in">
        <AlignLeft size={26} className={`mb-4 ${textMuted}`} />
        <p className={`font-display text-xl font-semibold tracking-tight ${textPrimary}`}>
          {meta?.source === 'none' ? 'No synced lyrics found' : 'Kinetic lyrics ready'}
        </p>
        <p className={`text-xs mt-1.5 max-w-xs leading-relaxed ${textMuted}`}>
          {meta?.source === 'none'
            ? 'This track may be instrumental or unavailable on LRCLIB.'
            : 'Load word-synced lyrics with syllable interpolation and duet lane alignment.'}
        </p>
        <button
          onClick={onFetchLyrics}
          className={`mt-5 min-h-[44px] px-5 py-2.5 rounded-full text-xs font-semibold transition-all duration-200 active:scale-95 whitespace-nowrap ${
            isLightMode
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-white text-slate-950 hover:bg-white/90'
          }`}
        >
          {meta?.source === 'none' ? 'Retry lyrics lookup' : 'Load synced lyrics'}
        </button>
      </div>
    );
  }

  const expressive = intensity === 'expressive';

  return (
    <div className="h-full w-full flex flex-col min-h-0">
      {sourceLabel && (
        <div className={`px-4 ${compact ? 'pb-2' : 'pb-3'} flex items-center justify-between text-[11px] shrink-0 ${textMuted}`}>
          <span className="truncate font-medium tracking-wide">{sourceLabel}</span>
          <button
            onClick={onFetchLyrics}
            className="min-h-[32px] px-2 flex items-center gap-1.5 hover:opacity-100 opacity-75 transition-opacity whitespace-nowrap shrink-0"
            aria-label="Refresh lyrics"
          >
            <RefreshCw size={12} />
            <span>Reload</span>
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className={`flex-1 overflow-y-auto no-scrollbar kinetic-mask px-3 sm:px-5 ${
          compact ? 'py-20 space-y-5' : 'py-28 space-y-7'
        }`}
      >
        {lines.map((line, lineIdx) => {
          const isActive = activeIndices.has(lineIdx);
          const isPast = !isActive && line.time < currentTime;
          const distance = primaryActiveIndex === -1 ? 0 : Math.abs(lineIdx - primaryActiveIndex);
          const lane = line.lane ?? 0;
          const isRightLane = meta?.hasDuetLanes && lane % 2 === 1;
          const isCenterLane = meta?.hasDuetLanes && lane === 2;

          const opacity = isActive
            ? 1
            : isPast
              ? Math.max(0.18, 0.42 - distance * 0.06)
              : Math.max(0.22, 0.56 - distance * 0.08);

          const scale = expressive
            ? isActive
              ? 1.03
              : Math.max(0.92, 0.98 - distance * 0.015)
            : 1;

          const blurPx = expressive && !isActive && distance >= 2 ? Math.min(2.2, (distance - 1) * 0.55) : 0;

          return (
            <div
              key={`${lineIdx}-${line.time}`}
              ref={(el) => {
                lineRefs.current[lineIdx] = el;
              }}
              onClick={() => onSeek(line.time)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSeek(line.time);
                }
              }}
              style={{
                opacity,
                transform: `translate3d(0, 0, 0) scale(${scale})`,
                filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                transformOrigin: isRightLane ? 'right center' : isCenterLane ? 'center center' : 'left center',
                transition: 'transform 360ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms ease, filter 320ms ease',
              }}
              className={`cursor-pointer select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-lg py-1 ${
                isRightLane
                  ? 'text-right pl-8'
                  : isCenterLane
                    ? 'text-center px-4'
                    : meta?.hasDuetLanes
                      ? 'text-left pr-8'
                      : 'text-left'
              }`}
            >
              {line.speaker && (
                <div className={`text-[11px] font-medium mb-1 tracking-wide ${textMuted}`}>
                  {line.speaker}
                </div>
              )}

              <p
                className={`font-display font-bold leading-[1.18] tracking-[-0.02em] text-balance ${
                  compact
                    ? 'text-[1.45rem] sm:text-[1.65rem]'
                    : 'text-[1.85rem] sm:text-[2.45rem] lg:text-[2.85rem]'
                }`}
              >
                {line.words && line.words.length > 0 ? (
                  line.words.map((word, wIdx) => {
                    const span = Math.max(0.06, word.end - word.start);
                    const progress = Math.max(0, Math.min(1, (currentTime - word.start) / span));
                    const isWordCurrent = currentTime >= word.start && currentTime <= word.end;
                    const isWordDone = currentTime > word.end;
                    const liftY = expressive && isActive ? (isWordCurrent ? -2.5 * Math.sin(progress * Math.PI) : isWordDone ? -0.5 : 0) : 0;

                    const wordOpacity = isActive
                      ? isWordDone
                        ? 1
                        : isWordCurrent
                          ? 0.55 + progress * 0.45
                          : 0.38
                      : isPast
                        ? 0.85
                        : 0.65;

                    return (
                      <span
                        key={`${lineIdx}-w-${wIdx}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSeek(word.start);
                        }}
                        style={{
                          opacity: wordOpacity,
                          transform: `translate3d(0, ${liftY}px, 0)`,
                          color: isActive && (isWordCurrent || isWordDone)
                            ? isLightMode
                              ? '#0b1020'
                              : '#ffffff'
                            : isLightMode
                              ? '#1e293b'
                              : '#f1f5f9',
                          textShadow:
                            !isLightMode && expressive && isActive && isWordCurrent
                              ? `0 0 22px ${activeGlowColor}55`
                              : 'none',
                          transition: 'transform 140ms ease-out, opacity 120ms linear, color 140ms linear',
                        }}
                        className="inline-block mr-[0.26em] will-change-transform"
                      >
                        {word.text}
                      </span>
                    );
                  })
                ) : (
                  <span className={isActive ? textPrimary : isLightMode ? 'text-slate-700' : 'text-white/85'}>
                    {line.text}
                  </span>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default KineticLyrics;
