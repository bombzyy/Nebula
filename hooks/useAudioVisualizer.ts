import { useEffect, useRef, useState } from 'react';

export const useAudioVisualizer = (audioElement: HTMLAudioElement | null) => {
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [dataArray, setDataArray] = useState<Uint8Array | null>(null);

  useEffect(() => {
    if (!audioElement) return;

    const initAudio = () => {
        // Only initialize once user interacts or audio exists
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
            
            // Create analyser
            const analyser = audioContextRef.current.createAnalyser();
            analyser.fftSize = 256;
            analyserRef.current = analyser;

            // Connect source
            // Note: createMediaElementSource can cause issues if element is already connected.
            // In a strict React SPA re-render cycle, we must be careful.
            try {
                const source = audioContextRef.current.createMediaElementSource(audioElement);
                source.connect(analyser);
                analyser.connect(audioContextRef.current.destination);
                sourceRef.current = source;
            } catch (e) {
                // Usually means already connected, which is fine in HMR/Dev
                console.warn("Audio source already connected", e);
            }

            const bufferLength = analyser.frequencyBinCount;
            setDataArray(new Uint8Array(bufferLength));
        }
    };

    // User interaction is often needed to resume AudioContext
    const handlePlay = () => {
        initAudio();
        if (audioContextRef.current?.state === 'suspended') {
            audioContextRef.current.resume();
        }
    };

    audioElement.addEventListener('play', handlePlay);

    return () => {
      audioElement.removeEventListener('play', handlePlay);
    };
  }, [audioElement]);

  const getFrequencyData = () => {
    if (analyserRef.current && dataArray) {
      analyserRef.current.getByteFrequencyData(dataArray);
      return dataArray;
    }
    return null;
  };

  return { getFrequencyData, audioContext: audioContextRef.current };
};