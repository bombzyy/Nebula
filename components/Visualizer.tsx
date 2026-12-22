
import React, { useEffect, useRef } from 'react';

interface VisualizerProps {
  getFrequencyData: () => Uint8Array | null;
  isPlaying: boolean;
  color?: string;
}

const getFadeColor = (color: string) => {
  // Handle Hex
  if (color.startsWith('#')) {
    return `${color}44`; // Append approx 25% alpha
  }
  
  // Handle HSL
  if (color.startsWith('hsl')) {
    // Replace 'hsl' with 'hsla' and add alpha before the closing parenthesis
    return color.replace('hsl', 'hsla').replace(')', ', 0.3)');
  }
  
  // Handle 'white' specifically as it's used in the app
  if (color.toLowerCase() === 'white') {
    return 'rgba(255, 255, 255, 0.3)';
  }

  // Fallback (e.g. if already rgba or unknown named color)
  return color;
};

const Visualizer: React.FC<VisualizerProps> = ({ getFrequencyData, isPlaying, color = "#818cf8" }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const smoothedHeights = useRef<number[]>([]);

  const animate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Handle high DPI displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    
    if (canvas.width !== rect.width * dpr || canvas.height !== rect.height * dpr) {
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);
    }

    const width = rect.width;
    const height = rect.height;

    const data = getFrequencyData();

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    const barCount = 48; // Optimal number of bars for visual clarity
    const barSpacing = 2;
    const barWidth = (width / barCount) - barSpacing;
    
    // Initialize smoothed heights if not already
    if (smoothedHeights.current.length !== barCount) {
        smoothedHeights.current = new Array(barCount).fill(0);
    }

    let hasActivity = false;

    if (isPlaying) {
      let maxEnergy = 0;
      if (data) {
        for (let k = 0; k < Math.min(32, data.length); k++) {
          if (data[k] > maxEnergy) maxEnergy = data[k];
        }
      }

      if (data && maxEnergy > 2) {
        const step = Math.floor(data.length / barCount);
        for (let i = 0; i < barCount; i++) {
          const dataIndex = Math.floor(i * step * 0.8);
          const targetHeight = (data[dataIndex] / 255) * height * 0.9;
          const lerpFactor = targetHeight > smoothedHeights.current[i] ? 0.3 : 0.12;
          smoothedHeights.current[i] += (targetHeight - smoothedHeights.current[i]) * lerpFactor;
          if (smoothedHeights.current[i] > 0.5) hasActivity = true;
        }
      } else {
        // Gentle rhythmic pulse for YouTube iframe playback where raw PCM is cross-origin isolated
        const t = performance.now() / 1000;
        for (let i = 0; i < barCount; i++) {
          const norm = i / barCount;
          const envelope = Math.sin(norm * Math.PI);
          const wave =
            0.35 +
            0.32 * Math.sin(t * 3.1 + i * 0.42) +
            0.22 * Math.sin(t * 5.3 - i * 0.25) +
            0.12 * Math.cos(t * 7.2 + i * 0.7);
          const targetHeight = Math.max(4, envelope * Math.max(0.15, wave) * height * 0.78);
          smoothedHeights.current[i] += (targetHeight - smoothedHeights.current[i]) * 0.18;
          hasActivity = true;
        }
      }
    } else {
        // Naturally decay to zero (idle state) if paused
        for (let i = 0; i < barCount; i++) {
            smoothedHeights.current[i] *= 0.85; // Faster decay for snappier transitions
            if (smoothedHeights.current[i] > 0.5) hasActivity = true;
        }
    }

    // Draw bars
    let x = 0;
    const fadeColor = getFadeColor(color);

    for (let i = 0; i < barCount; i++) {
        // Minimal visible height when idle creates a "heartbeat" feel
        const bHeight = Math.max(2, smoothedHeights.current[i]);
        
        const gradient = ctx.createLinearGradient(0, height, 0, height - bHeight);
        gradient.addColorStop(0, color);
        // Use the calculated safe fade color
        gradient.addColorStop(1, fadeColor); 

        ctx.fillStyle = gradient;
        
        if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(x, height - bHeight, barWidth, bHeight, [2, 2, 0, 0]);
            ctx.fill();
        } else {
            ctx.fillRect(x, height - bHeight, barWidth, bHeight);
        }

        x += barWidth + barSpacing;
    }

    // Keep animating if we are playing or still decaying to idle
    if (isPlaying || hasActivity) {
        requestRef.current = requestAnimationFrame(animate);
    } else {
        // Fallback static idle line if fully stopped
        // Ensure static line color is also valid
        const staticColor = color === 'white' ? "rgba(255, 255, 255, 0.2)" : (color.startsWith('#') ? `${color}20` : fadeColor);
        ctx.fillStyle = staticColor;
        ctx.fillRect(0, height - 2, width, 2);
    }
  };

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying, color, getFrequencyData]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full"
      style={{ width: '100%', height: '100%' }}
    />
  );
};

export default Visualizer;
