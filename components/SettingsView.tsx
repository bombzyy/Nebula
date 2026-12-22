import React, { useEffect, useRef, useState } from 'react';
import { AppSettings, Theme } from '../types';
import {
  Palette,
  ArrowLeft,
  FolderOpen,
  Box,
  Sun,
  Moon,
  Droplet,
  Sparkles,
  Image as ImageIcon,
  RefreshCw,
  CheckCircle,
} from 'lucide-react';
import { EngineStatus, fetchEngineStatus } from '../services/glassnoteService';

interface SettingsProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: AppSettings) => void;
  onBack: () => void;
  onImportFolder: (files: FileList) => void;
  trackCount: number;
}

const SettingsView: React.FC<SettingsProps> = ({
  settings,
  onUpdateSettings,
  onBack,
  onImportFolder,
  trackCount,
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [engine, setEngine] = useState<EngineStatus | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchEngineStatus().then(setEngine);
  }, []);

  const themes: { id: Theme; color: string; name: string }[] = [
    { id: 'burgundy', color: '#4a1c1c', name: 'Vintage Burgundy' },
    { id: 'midnight', color: '#0f172a', name: 'Midnight Blue' },
    { id: 'forest', color: '#064e3b', name: 'Deep Forest' },
    { id: 'ocean', color: '#1e3a8a', name: 'Ocean Depth' },
  ];

  const handleRefreshClick = () => {
    setIsRefreshing(true);
    fetchEngineStatus().then(setEngine);
    setTimeout(() => setIsRefreshing(false), 900);
  };

  const textPrimary = settings.isLightMode ? 'text-slate-800' : 'text-white';
  const textSecondary = settings.isLightMode ? 'text-slate-500' : 'text-white/70';
  const bgCard = settings.isLightMode ? 'bg-white/70 border-slate-200' : 'bg-white/5 border-white/5';
  const iconColor = settings.isLightMode ? 'text-slate-600' : 'text-white';

  return (
    <div className={`h-full flex flex-col p-6 animate-fade-in overflow-y-auto no-scrollbar max-w-2xl mx-auto w-full pb-44 ${textPrimary}`}>
      <div className="flex items-center mb-8 shrink-0">
        <button
          onClick={onBack}
          aria-label="Back"
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center -ml-2 rounded-full mr-2 transition-colors ${
            settings.isLightMode ? 'hover:bg-slate-200' : 'hover:bg-white/10'
          }`}
        >
          <ArrowLeft className={iconColor} />
        </button>
        <h2 className={`text-2xl font-bold ${textPrimary}`}>Settings</h2>
      </div>

      <div className="space-y-8">
        <section>
          <div className="flex items-center space-x-2 mb-4 text-indigo-400">
            <Palette size={20} />
            <h3 className="font-bold tracking-wider text-sm">Appearance</h3>
          </div>

          <div className={`${bgCard} rounded-3xl p-5 border space-y-6 shadow-sm`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-lg ${settings.isLightMode ? 'bg-orange-100 text-orange-500' : 'bg-indigo-500/20 text-indigo-300'}`}>
                  {settings.isLightMode ? <Sun size={20} /> : <Moon size={20} />}
                </div>
                <div className="flex flex-col">
                  <span className={`text-sm font-medium ${textPrimary}`}>App Theme</span>
                  <span className={`text-xs ${textSecondary}`}>{settings.isLightMode ? 'Light Mode' : 'Dark Mode'}</span>
                </div>
              </div>
              <button
                onClick={() => onUpdateSettings({ ...settings, isLightMode: !settings.isLightMode })}
                aria-label="Toggle light mode"
                className={`w-12 h-6 rounded-full p-1 transition-colors ${settings.isLightMode ? 'bg-slate-300' : 'bg-indigo-600'}`}
              >
                <div
                  className={`w-4 h-4 rounded-full shadow-md transition-transform bg-white ${
                    settings.isLightMode ? 'translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className={`h-px ${settings.isLightMode ? 'bg-slate-200' : 'bg-white/5'}`} />

            <div>
              <label className={`text-sm mb-3 block ${textSecondary}`}>Player Style</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onUpdateSettings({ ...settings, playerThemeMode: 'solid' })}
                  className={`p-4 rounded-xl border flex flex-col items-center justify-center space-y-2 transition-all ${
                    settings.playerThemeMode === 'solid'
                      ? settings.isLightMode
                        ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                        : 'bg-indigo-500/20 border-indigo-500 text-white'
                      : settings.isLightMode
                        ? 'bg-slate-50 border-transparent text-slate-500'
                        : 'bg-white/5 border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <Box size={24} />
                  <span className="text-xs font-bold">Solid</span>
                </button>

                <button
                  onClick={() => onUpdateSettings({ ...settings, playerThemeMode: 'adaptive' })}
                  className={`p-4 rounded-xl border flex flex-col items-center justify-center space-y-2 transition-all ${
                    settings.playerThemeMode === 'adaptive'
                      ? settings.isLightMode
                        ? 'bg-pink-50 text-pink-600 border-pink-200'
                        : 'bg-pink-500/20 border-pink-500 text-white'
                      : settings.isLightMode
                        ? 'bg-slate-50 border-transparent text-slate-500'
                        : 'bg-white/5 border-transparent opacity-60 hover:opacity-100'
                  }`}
                >
                  <ImageIcon size={24} />
                  <span className="text-xs font-bold">Adaptive</span>
                </button>
              </div>
            </div>

            {settings.playerThemeMode === 'adaptive' && (
              <div className={`animate-fade-in space-y-4 p-4 rounded-xl border ${settings.isLightMode ? 'bg-slate-100 border-slate-200' : 'bg-black/20 border-white/5'}`}>
                <div className="flex items-center space-x-2 text-pink-400 mb-2">
                  <Sparkles size={14} />
                  <span className="text-xs font-bold tracking-wider">Effect Settings</span>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2">
                    <div className={`flex items-center space-x-2 ${textSecondary}`}>
                      <Droplet size={14} />
                      <label className="text-xs font-medium">Color Intensity</label>
                    </div>
                    <span className={`text-xs font-mono tabular-nums ${textSecondary}`}>{settings.adaptiveSaturation}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.adaptiveSaturation}
                    onChange={(e) => onUpdateSettings({ ...settings, adaptiveSaturation: Number(e.target.value) })}
                    className="w-full h-1.5 bg-gray-200/50 rounded-lg appearance-none cursor-pointer accent-pink-500"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className={`text-xs font-medium ${textSecondary}`}>Ambient Glow Effect</span>
                  <button
                    onClick={() => onUpdateSettings({ ...settings, enableAmbientEffect: !settings.enableAmbientEffect })}
                    aria-label="Toggle ambient glow"
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors ${
                      settings.enableAmbientEffect ? 'bg-emerald-500' : settings.isLightMode ? 'bg-slate-300' : 'bg-white/10'
                    }`}
                  >
                    <div className={`w-4 h-4 bg-white rounded-full shadow-md transition-transform ${settings.enableAmbientEffect ? 'translate-x-4' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            )}

            {settings.playerThemeMode === 'solid' && (
              <div className="animate-fade-in">
                <label className={`text-sm mb-3 block ${textSecondary}`}>Accent Color</label>
                <div className="grid grid-cols-4 gap-3">
                  {themes.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => onUpdateSettings({ ...settings, theme: t.id })}
                      aria-label={t.name}
                      className={`aspect-square rounded-2xl flex items-center justify-center border-2 transition-all ${
                        settings.theme === t.id
                          ? settings.isLightMode
                            ? 'border-slate-800 scale-105'
                            : 'border-white scale-105'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: t.color }}
                    >
                      {settings.theme === t.id && <div className="w-2 h-2 bg-white rounded-full shadow-lg" />}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={`h-px ${settings.isLightMode ? 'bg-slate-200' : 'bg-white/5'}`} />

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className={textSecondary}>Crossfade Duration</span>
                <span className={`font-mono tabular-nums ${textPrimary}`}>{settings.crossfadeDuration}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={settings.crossfadeDuration}
                onChange={(e) => onUpdateSettings({ ...settings, crossfadeDuration: Number(e.target.value) })}
                className="w-full h-1.5 bg-gray-200/30 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
            </div>
          </div>
        </section>

        <section>
          <div className="flex items-center space-x-2 mb-4 text-rose-400">
            <FolderOpen size={20} />
            <h3 className="font-bold tracking-wider text-sm">Library</h3>
          </div>

          <div className={`${bgCard} rounded-3xl p-5 border space-y-4 shadow-sm`}>
            <button
              onClick={() => folderInputRef.current?.click()}
              className={`flex items-center justify-between w-full p-4 rounded-xl transition-all border group ${
                settings.isLightMode ? 'bg-white hover:bg-slate-50 border-slate-200' : 'bg-white/5 hover:bg-white/10 border-white/5'
              }`}
            >
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-rose-500/20 rounded-lg text-rose-500 group-hover:scale-110 transition-transform">
                  <FolderOpen size={20} />
                </div>
                <div className="text-left">
                  <span className={`block font-medium ${textPrimary}`}>Import Tracks</span>
                  <span className={`text-xs ${textSecondary}`}>Select folder</span>
                </div>
              </div>
              <span className={`text-xs px-2.5 py-1 rounded-md ${settings.isLightMode ? 'bg-slate-100 text-slate-500' : 'bg-white/10 text-white/60'}`}>
                Browse
              </span>
            </button>
            <input
              type="file"
              ref={folderInputRef}
              // @ts-expect-error webkitdirectory attribute
              webkitdirectory=""
              directory=""
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportFolder(e.target.files);
                }
              }}
            />

            <div className={`h-px ${settings.isLightMode ? 'bg-slate-200' : 'bg-white/5'}`} />

            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className={`text-sm font-medium ${textPrimary}`}>Status</span>
                <span className={`text-xs ${textSecondary}`}>
                  {trackCount} tracks · {engine?.youtube.engine === 'yt-dlp' ? 'yt-dlp active' : 'YouTube Player API'}
                </span>
              </div>
              <button
                onClick={handleRefreshClick}
                disabled={isRefreshing}
                className={`p-3 rounded-xl transition-all flex items-center space-x-2 ${
                  isRefreshing
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : settings.isLightMode
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                      : 'bg-white/5 hover:bg-white/10 text-white'
                }`}
              >
                {isRefreshing ? <CheckCircle size={18} /> : <RefreshCw size={18} />}
                <span className="text-xs font-bold">{isRefreshing ? 'Synced' : 'Refresh'}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default SettingsView;
