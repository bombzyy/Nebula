import { useEffect, useRef, useState, useCallback } from 'react';
import { EqualizerSettings } from '../types';

export const useAudioProcessing = (
  audioElements: [HTMLAudioElement, HTMLAudioElement],
  eqSettings: EqualizerSettings
) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const connectedElementsRef = useRef<WeakSet<HTMLAudioElement>>(new WeakSet());
  const analyserRef = useRef<AnalyserNode | null>(null);

  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);

  const lfoRef = useRef<OscillatorNode | null>(null);
  const lfoGainRef = useRef<GainNode | null>(null);

  const [dataArray, setDataArray] = useState<Uint8Array<ArrayBuffer> | null>(null);

  useEffect(() => {
    const ensureGraph = () => {
      if (!audioContextRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;

        const ctx = new Ctx();
        audioContextRef.current = ctx;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.82;
        analyserRef.current = analyser;

        const bass = ctx.createBiquadFilter();
        bass.type = 'lowshelf';
        bass.frequency.value = 200;

        const mid = ctx.createBiquadFilter();
        mid.type = 'peaking';
        mid.Q.value = 1;
        mid.frequency.value = 1000;

        const treble = ctx.createBiquadFilter();
        treble.type = 'highshelf';
        treble.frequency.value = 3200;

        const panner = ctx.createStereoPanner();

        bass.connect(mid);
        mid.connect(treble);
        treble.connect(panner);
        panner.connect(analyser);
        analyser.connect(ctx.destination);

        bassFilterRef.current = bass;
        midFilterRef.current = mid;
        trebleFilterRef.current = treble;
        pannerRef.current = panner;

        setDataArray(new Uint8Array(analyser.frequencyBinCount));
      }

      const ctx = audioContextRef.current;
      const bass = bassFilterRef.current;
      if (!ctx || !bass) return;

      for (const el of audioElements) {
        if (!connectedElementsRef.current.has(el)) {
          try {
            const source = ctx.createMediaElementSource(el);
            source.connect(bass);
            connectedElementsRef.current.add(el);
          } catch {
            // Element already attached
          }
        }
      }

      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => undefined);
      }
    };

    const handlePlay = () => ensureGraph();

    audioElements.forEach((el) => el.addEventListener('play', handlePlay));
    return () => {
      audioElements.forEach((el) => el.removeEventListener('play', handlePlay));
    };
  }, [audioElements]);

  useEffect(() => {
    const ctx = audioContextRef.current;
    if (!ctx) return;

    const now = ctx.currentTime;
    const rampTime = 0.08;

    if (eqSettings.is3DMode) {
      bassFilterRef.current?.gain.setTargetAtTime(4, now, rampTime);
      midFilterRef.current?.gain.setTargetAtTime(-3, now, rampTime);
      trebleFilterRef.current?.gain.setTargetAtTime(6, now, rampTime);
    } else {
      bassFilterRef.current?.gain.setTargetAtTime(eqSettings.bass, now, rampTime);
      midFilterRef.current?.gain.setTargetAtTime(eqSettings.mid, now, rampTime);
      trebleFilterRef.current?.gain.setTargetAtTime(eqSettings.treble, now, rampTime);
    }

    if (eqSettings.is3DMode) {
      if (!lfoRef.current && pannerRef.current) {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.28;

        const gain = ctx.createGain();
        gain.gain.value = 0.75;

        lfo.connect(gain);
        gain.connect(pannerRef.current.pan);
        lfo.start();

        lfoRef.current = lfo;
        lfoGainRef.current = gain;
      }
    } else if (lfoRef.current) {
      try {
        lfoRef.current.stop();
        lfoRef.current.disconnect();
        lfoGainRef.current?.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      lfoRef.current = null;
      lfoGainRef.current = null;
      pannerRef.current?.pan.setTargetAtTime(0, now, 0.2);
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
