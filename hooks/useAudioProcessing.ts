
import { useEffect, useRef, useState, useCallback } from 'react';
import { EqualizerSettings } from '../types';

export const useAudioProcessing = (
  audioElement: HTMLAudioElement | null, 
  eqSettings: EqualizerSettings
) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  // Filters & Panner
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  
  // LFO for 3D Panning Effect
  const lfoRef = useRef<OscillatorNode | null>(null);
  const lfoGainRef = useRef<GainNode | null>(null);
  
  const [dataArray, setDataArray] = useState<Uint8Array | null>(null);

  // Initialize Audio Context and Graph
  useEffect(() => {
    if (!audioElement) return;

    const initAudio = () => {
        if (!audioContextRef.current) {
            const Ctx = window.AudioContext || (window as any).webkitAudioContext;
            audioContextRef.current = new Ctx();
            
            const ctx = audioContextRef.current;
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;
            analyserRef.current = analyser;

            // Create Filters
            const bass = ctx.createBiquadFilter();
            bass.type = 'lowshelf';
            bass.frequency.value = 200; // Bass freq
            
            const mid = ctx.createBiquadFilter();
            mid.type = 'peaking';
            mid.Q.value = 1;
            mid.frequency.value = 1000; // Mid freq

            const treble = ctx.createBiquadFilter();
            treble.type = 'highshelf';
            treble.frequency.value = 3000; // Treble freq

            // Create Stereo Panner for 3D Effect
            const panner = ctx.createStereoPanner();

            bassFilterRef.current = bass;
            midFilterRef.current = mid;
            trebleFilterRef.current = treble;
            pannerRef.current = panner;

            try {
                // Connect Source -> Bass -> Mid -> Treble -> Panner -> Analyser -> Dest
                const source = ctx.createMediaElementSource(audioElement);
                source.connect(bass);
                bass.connect(mid);
                mid.connect(treble);
                treble.connect(panner);
                panner.connect(analyser);
                analyser.connect(ctx.destination);
                sourceRef.current = source;
            } catch (e) {
                // Ignore if already connected (HMR/Re-render safety)
            }

            const bufferLength = analyser.frequencyBinCount;
            setDataArray(new Uint8Array(bufferLength));
        }
    };

    const handlePlay = () => {
        initAudio();
        if (audioContextRef.current?.state === 'suspended') {
            audioContextRef.current.resume();
        }
    };

    audioElement.addEventListener('play', handlePlay);
    return () => audioElement.removeEventListener('play', handlePlay);
  }, [audioElement]);

  // Update EQ and 3D Mode
  useEffect(() => {
    if (!audioContextRef.current) return;
    
    const now = audioContextRef.current.currentTime;
    const rampTime = 0.1;

    // 1. Apply EQ Gains
    if (eqSettings.is3DMode) {
        // 3D Mode: Boost Highs (Air) and Bass, cut Mids slightly + Auto Panning
        bassFilterRef.current?.gain.setTargetAtTime(4, now, rampTime);
        midFilterRef.current?.gain.setTargetAtTime(-3, now, rampTime);
        trebleFilterRef.current?.gain.setTargetAtTime(6, now, rampTime);
    } else {
        // Standard EQ
        bassFilterRef.current?.gain.setTargetAtTime(eqSettings.bass, now, rampTime);
        midFilterRef.current?.gain.setTargetAtTime(eqSettings.mid, now, rampTime);
        trebleFilterRef.current?.gain.setTargetAtTime(eqSettings.treble, now, rampTime);
    }

    // 2. Manage 3D Panning (Moving Sound L <-> R)
    if (eqSettings.is3DMode) {
        // If LFO is not running, start it
        if (!lfoRef.current) {
            const ctx = audioContextRef.current;
            const lfo = ctx.createOscillator();
            lfo.type = 'sine';
            lfo.frequency.value = 0.3; // Speed: 0.3Hz (~3.3 seconds per cycle)
            
            const gain = ctx.createGain();
            gain.gain.value = 0.8; // Depth: Move 80% to Left and Right

            lfo.connect(gain);
            
            if (pannerRef.current) {
                gain.connect(pannerRef.current.pan);
            }

            lfo.start();
            lfoRef.current = lfo;
            lfoGainRef.current = gain;
        }
    } else {
        // Stop LFO if it is running
        if (lfoRef.current) {
            try {
                lfoRef.current.stop();
                lfoRef.current.disconnect();
                lfoGainRef.current?.disconnect();
            } catch (e) { /* ignore cleanup errors */ }
            
            lfoRef.current = null;
            lfoGainRef.current = null;

            // Reset Panner to Center
            if (pannerRef.current) {
                pannerRef.current.pan.setTargetAtTime(0, now, 0.2);
            }
        }
    }

  }, [eqSettings.bass, eqSettings.mid, eqSettings.treble, eqSettings.is3DMode]);

  const getFrequencyData = useCallback(() => {
    if (analyserRef.current && dataArray) {
      analyserRef.current.getByteFrequencyData(dataArray);
      return dataArray;
    }
    return null;
  }, [dataArray]);

  return { getFrequencyData };
};
