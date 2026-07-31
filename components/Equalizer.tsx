
import React from 'react';
import { Sliders, Box, Zap, Music2, Mic2, Radio } from 'lucide-react';
import { EqualizerSettings } from '../types';

interface EqualizerProps {
  settings: EqualizerSettings;
  onChange: (settings: EqualizerSettings) => void;
  isLightMode: boolean;
}

const PRESETS = [
  { id: 'flat', name: 'Flat', values: { bass: 0, mid: 0, treble: 0, is3DMode: false } },
  { id: 'bass', name: 'Bass Boost', values: { bass: 8, mid: -2, treble: 0, is3DMode: false } },
  { id: 'vocal', name: 'Vocal', values: { bass: -2, mid: 5, treble: 2, is3DMode: false } },
  { id: 'treble', name: 'Treble', values: { bass: -2, mid: 0, treble: 8, is3DMode: false } },
  { id: '3d', name: '3D Surround', values: { bass: 5, mid: -5, treble: 8, is3DMode: true } },
];

const Equalizer: React.FC<EqualizerProps> = ({ settings, onChange, isLightMode }) => {
  
  const handleSliderChange = (key: keyof EqualizerSettings, value: number) => {
    onChange({
      ...settings,
      [key]: value,
      preset: 'custom',
      is3DMode: false
    });
  };

  const handlePresetSelect = (preset: typeof PRESETS[0]) => {
    onChange({
      ...settings,
      ...preset.values,
      preset: preset.id
    });
  };

  const textPrimary = isLightMode ? 'text-slate-800' : 'text-white';
  const textSecondary = isLightMode ? 'text-slate-500' : 'text-white/50';
  const bgCard = isLightMode ? 'bg-white/40 border-slate-200' : 'bg-white/5 border-white/5';

  return (
    <div className="w-full h-full flex flex-col items-center justify-center animate-fade-in p-4">
      <div className={`w-full max-w-sm ${bgCard} backdrop-blur-md rounded-3xl p-6 border shadow-xl`}>
        
        <div className="flex items-center justify-between mb-6">
           <div className="flex items-center space-x-2">
             <Sliders size={20} className={isLightMode ? 'text-indigo-600' : 'text-indigo-400'} />
             <h3 className={`font-bold ${textPrimary}`}>Equalizer</h3>
           </div>
           {settings.is3DMode && (
             <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-500 text-white animate-pulse">
               3D ON
             </span>
           )}
        </div>

        {/* Sliders */}
        <div className="flex justify-between space-x-4 mb-8 h-48">
           {[
             { label: 'Bass', key: 'bass' },
             { label: 'Mid', key: 'mid' },
             { label: 'Treble', key: 'treble' }
           ].map((band) => (
             <div key={band.key} className="flex-1 flex flex-col items-center group">
               <div className="flex-1 relative w-full flex justify-center">
                 <input 
                    type="range"
                    min="-10"
                    max="10"
                    step="1"
                    // @ts-ignore
                    value={settings[band.key]}
                    onChange={(e) => handleSliderChange(band.key as any, Number(e.target.value))}
                    className="absolute h-full w-full opacity-0 cursor-pointer z-10"
                    style={{ writingMode: 'vertical-lr' }}
                 />
                 <div className={`h-full w-2 rounded-full ${isLightMode ? 'bg-slate-200' : 'bg-slate-700'} relative overflow-hidden`}>
                   {/* Fill */}
                   <div 
                      className={`absolute bottom-0 w-full transition-all duration-100 ${isLightMode ? 'bg-indigo-500' : 'bg-indigo-400'}`}
                      style={{ 
                          // Convert -10...10 range to 0...100%
                          // @ts-ignore
                          height: `${((settings[band.key] + 10) / 20) * 100}%` 
                      }}
                   />
                 </div>
                 {/* Thumb Indicator (Visual only) */}
                 <div 
                    className={`absolute w-6 h-6 rounded-full shadow-lg border-2 flex items-center justify-center transition-all duration-100 pointer-events-none
                        ${isLightMode ? 'bg-white border-indigo-500' : 'bg-slate-800 border-indigo-400'}
                    `}
                    style={{ 
                        // @ts-ignore
                        bottom: `calc(${((settings[band.key] + 10) / 20) * 100}% - 12px)`
                    }}
                 >
                    <div className={`w-1.5 h-1.5 rounded-full ${isLightMode ? 'bg-indigo-500' : 'bg-indigo-400'}`} />
                 </div>
               </div>
               <span className={`mt-4 text-xs font-medium uppercase tracking-wider ${textSecondary}`}>{band.label}</span>
             </div>
           ))}
        </div>

        {/* Presets */}
        <div className="grid grid-cols-3 gap-2">
            {PRESETS.map(preset => (
                <button
                    key={preset.id}
                    onClick={() => handlePresetSelect(preset)}
                    className={`px-2 py-3 rounded-xl text-xs font-bold transition-all border
                        ${settings.preset === preset.id 
                            ? (isLightMode ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-white/20 text-white border-white/20')
                            : (isLightMode ? 'bg-slate-100 text-slate-500 border-transparent hover:bg-slate-200' : 'bg-white/5 text-white/40 border-transparent hover:bg-white/10')
                        }
                    `}
                >
                    {preset.name}
                </button>
            ))}
        </div>

      </div>
    </div>
  );
};

export default Equalizer;
