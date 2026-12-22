import React from 'react';
import { Disc } from 'lucide-react';

interface SplashScreenProps {
  onAnimationEnd?: () => void;
  fadeOut: boolean;
}

const SplashScreen: React.FC<SplashScreenProps> = ({ fadeOut, onAnimationEnd }) => {
  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0f172a] transition-opacity duration-700 ${
        fadeOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      onTransitionEnd={onAnimationEnd}
    >
      <div
        className={`relative flex items-center justify-center mb-6 transition-transform duration-700 ${
          fadeOut ? 'scale-150' : 'scale-100'
        }`}
      >
        <div className="absolute inset-0 bg-indigo-500/20 blur-3xl rounded-full" />
        <Disc size={80} className="text-indigo-400 animate-spin-slow relative z-10" />
        <div
          className="absolute inset-0 border-2 border-indigo-500/30 rounded-full animate-ping"
          style={{ animationDuration: '3s' }}
        />
      </div>

      <h1
        className={`text-4xl font-bold tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-indigo-200 to-rose-200 transition-all duration-700 delay-75 ${
          fadeOut ? 'translate-y-10 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        NEBULA
      </h1>
      <p
        className={`text-indigo-400/60 mt-2 text-sm font-mono transition-all duration-700 delay-150 ${
          fadeOut ? 'translate-y-10 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        Pure Sound Experience
      </p>
    </div>
  );
};

export default SplashScreen;
