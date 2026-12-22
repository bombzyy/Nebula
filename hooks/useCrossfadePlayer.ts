import { useRef, useState, useEffect, useCallback } from 'react';
import { PlayState, Track } from '../types';

export const useCrossfadePlayer = (crossfadeDuration: number) => {
  const primaryRef = useRef<HTMLAudioElement | null>(null);
  const secondaryRef = useRef<HTMLAudioElement | null>(null);

  if (!primaryRef.current) {
    const a = new Audio();
    a.preload = 'auto';
    a.crossOrigin = 'anonymous';
    primaryRef.current = a;
  }
  if (!secondaryRef.current) {
    const b = new Audio();
    b.preload = 'auto';
    b.crossOrigin = 'anonymous';
    secondaryRef.current = b;
  }

  const activeIndexRef = useRef<0 | 1>(0);
  const pendingTrackUrlRef = useRef<string | null>(null);
  const fadeIntervalRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);

  const [playState, setPlayState] = useState<PlayState>(PlayState.STOPPED);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [endedTick, setEndedTick] = useState(0);

  const getActivePlayer = useCallback(
    () => (activeIndexRef.current === 0 ? primaryRef.current! : secondaryRef.current!),
    []
  );
  const getInactivePlayer = useCallback(
    () => (activeIndexRef.current === 0 ? secondaryRef.current! : primaryRef.current!),
    []
  );

  // Smooth 60fps clock for kinetic word-by-word lyric choreography
  useEffect(() => {
    if (playState !== PlayState.PLAYING) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = () => {
      const active = getActivePlayer();
      setCurrentTime(active.currentTime);
      if (Number.isFinite(active.duration) && active.duration > 0) {
        setDuration(active.duration);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playState, getActivePlayer]);

  useEffect(() => {
    const p0 = primaryRef.current!;
    const p1 = secondaryRef.current!;
    p0.volume = volume;
    p1.volume = volume;

    const bind = (el: HTMLAudioElement, index: 0 | 1) => {
      const onTimeUpdate = () => {
        if (activeIndexRef.current === index) {
          setCurrentTime(el.currentTime);
        }
      };
      const onDuration = () => {
        if (activeIndexRef.current === index && Number.isFinite(el.duration) && el.duration > 0) {
          setDuration(el.duration);
        }
      };
      const onWaiting = () => {
        if (activeIndexRef.current === index) setIsBuffering(true);
      };
      const onPlaying = () => {
        if (activeIndexRef.current === index) {
          setIsBuffering(false);
          setPlaybackError(null);
          setPlayState(PlayState.PLAYING);
        }
      };
      const onPause = () => {
        if (activeIndexRef.current === index && !el.ended) {
          setPlayState(PlayState.PAUSED);
        }
      };
      const onEnded = () => {
        if (activeIndexRef.current === index) {
          setPlayState(PlayState.STOPPED);
          setEndedTick((t) => t + 1);
        }
      };
      const onError = () => {
        if (activeIndexRef.current === index) {
          setIsBuffering(false);
          setPlaybackError('Audio stream could not be played. Try another source.');
          setPlayState(PlayState.PAUSED);
        }
      };

      el.addEventListener('timeupdate', onTimeUpdate);
      el.addEventListener('loadedmetadata', onDuration);
      el.addEventListener('durationchange', onDuration);
      el.addEventListener('waiting', onWaiting);
      el.addEventListener('playing', onPlaying);
      el.addEventListener('pause', onPause);
      el.addEventListener('ended', onEnded);
      el.addEventListener('error', onError);

      return () => {
        el.removeEventListener('timeupdate', onTimeUpdate);
        el.removeEventListener('loadedmetadata', onDuration);
        el.removeEventListener('durationchange', onDuration);
        el.removeEventListener('waiting', onWaiting);
        el.removeEventListener('playing', onPlaying);
        el.removeEventListener('pause', onPause);
        el.removeEventListener('ended', onEnded);
        el.removeEventListener('error', onError);
      };
    };

    const cleanup0 = bind(p0, 0);
    const cleanup1 = bind(p1, 1);

    return () => {
      cleanup0();
      cleanup1();
      if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const setVolume = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    if (primaryRef.current) primaryRef.current.volume = clamped;
    if (secondaryRef.current) secondaryRef.current.volume = clamped;
  }, []);

  const playTrack = useCallback(
    async (track: Track) => {
      const targetUrl = track.url;
      pendingTrackUrlRef.current = targetUrl;
      setPlaybackError(null);
      setIsBuffering(true);

      const active = getActivePlayer();
      const inactive = getInactivePlayer();

      const absoluteTarget = targetUrl.startsWith('/')
        ? `${window.location.origin}${targetUrl}`
        : targetUrl;

      if (active.src === absoluteTarget) {
        if (active.paused) {
          try {
            await active.play();
            setPlayState(PlayState.PLAYING);
            setIsBuffering(false);
          } catch {
            setPlaybackError('Playback blocked. Tap Play to start.');
            setIsBuffering(false);
          }
        } else {
          setIsBuffering(false);
        }
        return;
      }

      if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
      }

      // Reset duration immediately to hint from metadata while audio loads
      setDuration(track.duration || 0);
      setCurrentTime(0);

      // Local blob URLs should not require crossOrigin
      inactive.crossOrigin = targetUrl.startsWith('blob:') ? null : 'anonymous';
      inactive.src = targetUrl;
      inactive.volume = crossfadeDuration > 0 && !active.paused ? 0 : volume;
      inactive.load();

      try {
        await inactive.play();
      } catch {
        if (pendingTrackUrlRef.current !== targetUrl) return;
        setIsBuffering(false);
        setPlaybackError('Stream unavailable or blocked. Try another track.');
        return;
      }

      if (pendingTrackUrlRef.current !== targetUrl) {
        inactive.pause();
        return;
      }

      const wasPlaying = !active.paused && active.currentTime > 0;
      activeIndexRef.current = activeIndexRef.current === 0 ? 1 : 0;
      setPlayState(PlayState.PLAYING);
      setIsBuffering(false);
      if (Number.isFinite(inactive.duration) && inactive.duration > 0) {
        setDuration(inactive.duration);
      }

      const newActive = getActivePlayer();
      const newInactive = getInactivePlayer();

      const fadeTime = wasPlaying ? crossfadeDuration * 1000 : 0;
      if (fadeTime <= 0) {
        newActive.volume = volume;
        newInactive.pause();
        newInactive.currentTime = 0;
        newInactive.volume = volume;
        return;
      }

      const steps = 20;
      const stepTime = fadeTime / steps;
      const volStep = volume / steps;
      let currentStep = 0;

      fadeIntervalRef.current = window.setInterval(() => {
        currentStep++;
        newInactive.volume = Math.max(0, volume - currentStep * volStep);
        newActive.volume = Math.min(volume, currentStep * volStep);

        if (currentStep >= steps) {
          if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
          fadeIntervalRef.current = null;
          newInactive.pause();
          newInactive.currentTime = 0;
          newInactive.volume = volume;
          newActive.volume = volume;
        }
      }, stepTime);
    },
    [crossfadeDuration, volume, getActivePlayer, getInactivePlayer]
  );

  const togglePlayPause = useCallback(() => {
    const active = getActivePlayer();
    if (!active.src) return;
    if (active.paused) {
      active
        .play()
        .then(() => {
          setPlayState(PlayState.PLAYING);
          setPlaybackError(null);
        })
        .catch(() => setPlaybackError('Tap again to resume playback.'));
    } else {
      active.pause();
      setPlayState(PlayState.PAUSED);
    }
  }, [getActivePlayer]);

  const pauseAll = useCallback(() => {
    pendingTrackUrlRef.current = null;
    if (fadeIntervalRef.current) {
      clearInterval(fadeIntervalRef.current);
      fadeIntervalRef.current = null;
    }
    try {
      primaryRef.current?.pause();
      secondaryRef.current?.pause();
    } catch {
      // ignore
    }
    setIsBuffering(false);
    setPlaybackError(null);
    setPlayState(PlayState.STOPPED);
  }, []);

  const seek = useCallback(
    (time: number) => {
      const active = getActivePlayer();
      if (Number.isFinite(time) && active.src) {
        const clamped = Math.max(0, Math.min(active.duration || time, time));
        try {
          active.currentTime = clamped;
          setCurrentTime(clamped);
        } catch {
          // Ignore seek errors before metadata is loaded
        }
      }
    },
    [getActivePlayer]
  );

  return {
    audioElements: [primaryRef.current!, secondaryRef.current!] as [HTMLAudioElement, HTMLAudioElement],
    activePlayer: getActivePlayer(),
    playTrack,
    togglePlayPause,
    pauseAll,
    seek,
    playState,
    isBuffering,
    playbackError,
    currentTime,
    duration,
    volume,
    setVolume,
    endedTick,
  };
};