import React, { useState, useMemo } from 'react';
import { Disc3 } from 'lucide-react';

interface TrackArtworkProps {
  src?: string;
  title: string;
  artist?: string;
  className?: string;
  roundedClass?: string;
  iconSize?: number;
  spinWhenPlaying?: boolean;
  isPlaying?: boolean;
}

function hashHue(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = input.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 360;
}

const TrackArtwork: React.FC<TrackArtworkProps> = ({
  src,
  title,
  artist = '',
  className = 'w-12 h-12',
  roundedClass = 'rounded-xl',
  iconSize = 20,
  spinWhenPlaying = false,
  isPlaying = false,
}) => {
  const [failed, setFailed] = useState(false);

  const hue = useMemo(() => hashHue(`${title}${artist}`), [title, artist]);
  const fallbackBg = `linear-gradient(135deg, hsl(${hue}, 42%, 22%) 0%, hsl(${(hue + 48) % 360}, 36%, 12%) 100%)`;

  const showImage = Boolean(src && !failed);

  return (
    <div
      className={`relative overflow-hidden shrink-0 flex items-center justify-center ${roundedClass} ${className}`}
      style={showImage ? undefined : { background: fallbackBg }}
    >
      {showImage ? (
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover ${spinWhenPlaying && isPlaying ? 'animate-spin-slow' : ''}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center relative">
          <div
            className="absolute inset-0 opacity-35"
            style={{
              background: `radial-gradient(circle at 30% 25%, hsl(${(hue + 20) % 360}, 65%, 65%), transparent 60%)`,
            }}
          />
          <Disc3
            size={iconSize}
            className={`text-white/75 relative z-10 ${spinWhenPlaying && isPlaying ? 'animate-spin-slow' : ''}`}
          />
        </div>
      )}
    </div>
  );
};

export default TrackArtwork;
