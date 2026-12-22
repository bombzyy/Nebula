import { useCallback, useEffect, useRef, useState } from 'react';
import { PlayState } from '../types';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        config: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: (event: { data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  loadVideoById: (options: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

let apiLoadPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise<void>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Could not load YouTube player API.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

export const useYouTubePlayer = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isReadyRef = useRef(false);
  const pendingRef = useRef<{ videoId: string; volume: number } | null>(null);
  const volumeRef = useRef(85);
  const rafRef = useRef<number>(0);
  const anchorRef = useRef<{ ytTime: number; perfTime: number }>({ ytTime: 0, perfTime: 0 });

  const [playState, setPlayState] = useState<PlayState>(PlayState.STOPPED);
  const [isBuffering, setIsBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [endedTick, setEndedTick] = useState(0);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  const ensurePlayer = useCallback(async () => {
    if (playerRef.current && isReadyRef.current) return;
    await loadYouTubeIframeApi();
    if (playerRef.current) return;
    const host = containerRef.current;
    if (!host || !window.YT) return;

    const mount = document.createElement('div');
    mount.style.width = '100%';
    mount.style.height = '100%';
    host.innerHTML = '';
    host.appendChild(mount);

    const player = new window.YT.Player(mount, {
      width: '100%',
      height: '100%',
      playerVars: {
        autoplay: 1,
        controls: 1,
        disablekb: 0,
        enablejsapi: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        origin: window.location.origin,
      },
      events: {
        onReady: (ev) => {
          isReadyRef.current = true;
          ev.target.setVolume(volumeRef.current);
          if (pendingRef.current) {
            const { videoId, volume } = pendingRef.current;
            pendingRef.current = null;
            ev.target.setVolume(volume);
            ev.target.loadVideoById({ videoId, startSeconds: 0 });
            ev.target.playVideo();
          }
        },
        onStateChange: (ev) => {
          const YTState = window.YT?.PlayerState;
          if (!YTState) return;
          if (ev.data === YTState.PLAYING) {
            setError(null);
            setIsBuffering(false);
            setPlayState(PlayState.PLAYING);
            const t = ev.target.getCurrentTime?.() || 0;
            const d = ev.target.getDuration?.() || 0;
            anchorRef.current = { ytTime: t, perfTime: performance.now() };
            setCurrentTime(t);
            if (d > 0) setDuration(d);
          } else if (ev.data === YTState.BUFFERING) {
            setIsBuffering(true);
          } else if (ev.data === YTState.PAUSED) {
            setIsBuffering(false);
            setPlayState(PlayState.PAUSED);
            setCurrentTime(ev.target.getCurrentTime?.() || 0);
          } else if (ev.data === YTState.ENDED) {
            setIsBuffering(false);
            setPlayState(PlayState.STOPPED);
            setEndedTick((n) => n + 1);
          }
        },
        onError: (ev) => {
          setIsBuffering(false);
          setPlayState(PlayState.PAUSED);
          if (ev.data === 101 || ev.data === 150) {
            setError('This YouTube upload blocks embedded playback. Try another version.');
          } else if (ev.data === 100) {
            setError('This YouTube song is unavailable or removed.');
          } else {
            setError('YouTube playback failed. Try another track.');
          }
        },
      },
    });

    playerRef.current = player;
  }, []);

  // Pre-warm YouTube API on mount for instant first tap
  useEffect(() => {
    loadYouTubeIframeApi().catch(() => undefined);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
      isReadyRef.current = false;
    };
  }, []);

  // 60fps interpolated clock while playing for buttery kinetic typography lyrics
  useEffect(() => {
    if (playState !== PlayState.PLAYING) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let lastPoll = 0;
    const tick = (now: number) => {
      const p = playerRef.current;
      if (p && now - lastPoll > 220) {
        lastPoll = now;
        try {
          const ytNow = p.getCurrentTime();
          const ytDur = p.getDuration();
          if (Number.isFinite(ytNow)) {
            anchorRef.current = { ytTime: ytNow, perfTime: now };
          }
          if (Number.isFinite(ytDur) && ytDur > 0) {
            setDuration(ytDur);
          }
        } catch {
          // ignore transient iframe read error
        }
      }

      const elapsed = Math.max(0, (now - anchorRef.current.perfTime) / 1000);
      setCurrentTime(anchorRef.current.ytTime + elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playState]);

  const loadAndPlay = useCallback(
    async (videoId: string, durationHint = 0) => {
      if (!VIDEO_ID_RE.test(videoId)) {
        setError('Invalid YouTube video ID.');
        return;
      }

      setError(null);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(durationHint > 0 ? durationHint : 0);
      setActiveVideoId(videoId);
      anchorRef.current = { ytTime: 0, perfTime: performance.now() };

      pendingRef.current = { videoId, volume: volumeRef.current };

      if (playerRef.current && isReadyRef.current) {
        pendingRef.current = null;
        try {
          playerRef.current.setVolume(volumeRef.current);
          playerRef.current.loadVideoById({ videoId, startSeconds: 0 });
          playerRef.current.playVideo();
        } catch {
          setError('Could not start YouTube playback.');
          setIsBuffering(false);
        }
        return;
      }

      try {
        await ensurePlayer();
      } catch (err: unknown) {
        setIsBuffering(false);
        setError(err instanceof Error ? err.message : 'YouTube player failed to load.');
      }
    },
    [ensurePlayer]
  );

  const togglePlayPause = useCallback(() => {
    const p = playerRef.current;
    if (!p || !isReadyRef.current) return;
    try {
      const state = p.getPlayerState();
      if (state === window.YT?.PlayerState.PLAYING) {
        p.pauseVideo();
      } else {
        p.playVideo();
      }
    } catch {
      // ignore
    }
  }, []);

  const pause = useCallback(() => {
    const p = playerRef.current;
    if (!p || !isReadyRef.current) return;
    try {
      p.pauseVideo();
    } catch {
      // ignore
    }
  }, []);

  const stop = useCallback(() => {
    const p = playerRef.current;
    setActiveVideoId(null);
    setPlayState(PlayState.STOPPED);
    setIsBuffering(false);
    setCurrentTime(0);
    if (!p || !isReadyRef.current) return;
    try {
      p.stopVideo();
    } catch {
      // ignore
    }
  }, []);

  const seek = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, seconds);
    anchorRef.current = { ytTime: clamped, perfTime: performance.now() };
    setCurrentTime(clamped);
    const p = playerRef.current;
    if (p && isReadyRef.current) {
      try {
        p.seekTo(clamped, true);
      } catch {
        // ignore
      }
    }
  }, []);

  const setVolume = useCallback((val: number) => {
    const pct = Math.round(Math.max(0, Math.min(1, val)) * 100);
    volumeRef.current = pct;
    const p = playerRef.current;
    if (p && isReadyRef.current) {
      try {
        p.setVolume(pct);
      } catch {
        // ignore
      }
    }
  }, []);

  return {
    containerRef,
    activeVideoId,
    loadAndPlay,
    togglePlayPause,
    pause,
    stop,
    seek,
    setVolume,
    playState,
    isBuffering,
    error,
    currentTime,
    duration,
    endedTick,
  };
};
