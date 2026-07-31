import { useRef, useState, useEffect, useCallback } from 'react';
import { PlayState, Track } from '../types';

export const useCrossfadePlayer = (crossfadeDuration: number) => {
  const primaryRef = useRef<HTMLAudioElement>(new Audio());
  const secondaryRef = useRef<HTMLAudioElement>(new Audio());
  
  // Track which element is currently the "active" one (foreground)
  const activeIndexRef = useRef<0 | 1>(0); 
  
  // Track pending URL to handle race conditions
  const pendingTrackUrlRef = useRef<string | null>(null);
  const fadeIntervalRef = useRef<number | null>(null);

  const [playState, setPlayState] = useState<PlayState>(PlayState.STOPPED);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);

  // Helper to get players
  const getActivePlayer = () => activeIndexRef.current === 0 ? primaryRef.current : secondaryRef.current;
  const getInactivePlayer = () => activeIndexRef.current === 0 ? secondaryRef.current : primaryRef.current;

  // Initialize listeners
  useEffect(() => {
    const players = [primaryRef.current, secondaryRef.current];
    
    // Configure players
    players.forEach(p => {
        p.preload = "auto";
        p.volume = volume;
    });

    const handleTimeUpdate = () => {
      // Only update time if it's coming from the active player
      setCurrentTime(getActivePlayer().currentTime);
    };

    const handleEnded = () => {
      setPlayState(PlayState.STOPPED);
    };
    
    const handleDurationChange = () => {
      setDuration(getActivePlayer().duration);
    };

    players.forEach(p => {
      p.addEventListener('timeupdate', handleTimeUpdate);
      p.addEventListener('ended', handleEnded);
      p.addEventListener('loadedmetadata', handleDurationChange);
    });

    return () => {
      players.forEach(p => {
        p.removeEventListener('timeupdate', handleTimeUpdate);
        p.removeEventListener('ended', handleEnded);
        p.removeEventListener('loadedmetadata', handleDurationChange);
      });
      if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
    };
  }, []);

  const setVolume = useCallback((val: number) => {
    setVolumeState(val);
    // If not currently fading, apply to active player
    // If fading, we just let the next step of the interval handle it or update immediately
    primaryRef.current.volume = val;
    secondaryRef.current.volume = val;
  }, []);

  const playTrack = useCallback(async (track: Track) => {
    const currentUrl = track.url;
    pendingTrackUrlRef.current = currentUrl;

    const active = getActivePlayer();
    const inactive = getInactivePlayer();

    // If same track, just toggle/resume
    if (active.src === track.url) {
      if (active.paused) {
        try {
            await active.play();
            setPlayState(PlayState.PLAYING);
        } catch (e) {
            console.warn("Resume failed", e);
        }
      }
      return;
    }

    // CROSSFADE LOGIC
    if (fadeIntervalRef.current) {
        clearInterval(fadeIntervalRef.current);
        fadeIntervalRef.current = null;
    }

    inactive.src = track.url;
    inactive.volume = 0; // Start silent
    inactive.load();
    
    try {
        await inactive.play();
    } catch(e) {
        if (pendingTrackUrlRef.current !== currentUrl) return;
        console.error("Playback failed", e);
        return;
    }

    if (pendingTrackUrlRef.current !== currentUrl) {
        inactive.pause();
        return;
    }

    activeIndexRef.current = activeIndexRef.current === 0 ? 1 : 0;
    setPlayState(PlayState.PLAYING);
    setDuration(inactive.duration); 

    const newActive = getActivePlayer(); 
    const newInactive = getInactivePlayer(); 

    const fadeTime = crossfadeDuration * 1000;
    if (fadeTime === 0) {
        newActive.volume = volume;
        newInactive.pause();
        newInactive.volume = volume; 
        return;
    }

    const steps = 20;
    const stepTime = fadeTime / steps;
    const volStep = volume / steps;

    let currentStep = 0;

    fadeIntervalRef.current = window.setInterval(() => {
        currentStep++;
        const fadeOutVol = Math.max(0, volume - (currentStep * volStep));
        const fadeInVol = Math.min(volume, currentStep * volStep);

        try {
            newInactive.volume = fadeOutVol;
            newActive.volume = fadeInVol;
        } catch (e) { /* ignore */ }

        if (currentStep >= steps) {
            if (fadeIntervalRef.current) clearInterval(fadeIntervalRef.current);
            newInactive.pause();
            newInactive.currentTime = 0;
            newInactive.volume = volume; 
            newActive.volume = volume; 
        }
    }, stepTime);

  }, [crossfadeDuration, volume]);

  const togglePlayPause = useCallback(() => {
    const active = getActivePlayer();
    if (active.paused) {
        active.play().then(() => setPlayState(PlayState.PLAYING)).catch(console.warn);
    } else {
        active.pause();
        setPlayState(PlayState.PAUSED);
    }
  }, []);

  const seek = useCallback((time: number) => {
    const active = getActivePlayer();
    if (Number.isFinite(time)) {
        active.currentTime = time;
        setCurrentTime(time);
    }
  }, []);

  return {
    activePlayer: getActivePlayer(), 
    playTrack,
    togglePlayPause,
    seek,
    playState,
    currentTime,
    duration,
    volume,
    setVolume
  };
};