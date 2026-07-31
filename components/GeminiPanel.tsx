import React from 'react';
import { Sparkles, Mic, Music, AlertCircle, Loader2 } from 'lucide-react';
import { AIState } from '../types';

interface GeminiPanelProps {
  currentTrackTitle: string;
  currentTrackArtist: string;
  aiState: AIState;
  onGenerateTrivia: () => void;
  onGenerateIntro: () => void;
}

const GeminiPanel: React.FC<GeminiPanelProps> = ({
  currentTrackTitle,
  currentTrackArtist,
  aiState,
  onGenerateTrivia,
  onGenerateIntro,
}) => {
  return (
    <div className="w-full bg-slate-800/40 rounded-3xl p-6 border border-white/5 space-y-6">
      
      <div className="flex items-center space-x-2 pb-2">
        <Sparkles className="text-indigo-400" size={20} />
        <h3 className="text-lg font-bold text-white">Gemini Actions</h3>
      </div>

      <div className="grid grid-cols-2 gap-4">
          {/* DJ Button */}
          <button
            onClick={onGenerateIntro}
            disabled={aiState.isLoading || aiState.isPlayingVoice}
            className={`p-4 rounded-2xl flex flex-col items-center justify-center space-y-2 transition-all
              ${aiState.isPlayingVoice 
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                : 'bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-200 border border-indigo-500/30'}`}
          >
            {aiState.isPlayingVoice ? <Mic className="animate-pulse" size={24}/> : <Mic size={24}/>}
            <span className="text-xs font-bold uppercase tracking-wider">
                {aiState.isPlayingVoice ? "Playing..." : "DJ Intro"}
            </span>
          </button>

          {/* Trivia Button */}
          <button
            onClick={onGenerateTrivia}
            disabled={aiState.isLoading}
            className="p-4 rounded-2xl flex flex-col items-center justify-center space-y-2 bg-slate-700/30 hover:bg-slate-700/50 text-slate-300 border border-white/5 transition-all"
          >
             {aiState.isLoading ? <Loader2 className="animate-spin" size={24}/> : <Music size={24}/> }
             <span className="text-xs font-bold uppercase tracking-wider">Facts</span>
          </button>
      </div>

      {/* Output Display */}
      {(aiState.error || aiState.generatedText) && (
          <div className="animate-fade-in">
            {aiState.error && (
                <div className="p-3 bg-red-900/20 border border-red-500/30 rounded-lg flex items-start space-x-2">
                    <AlertCircle className="text-red-400 shrink-0 mt-0.5" size={16} />
                    <p className="text-xs text-red-300">{aiState.error}</p>
                </div>
            )}

            {aiState.generatedText && !aiState.error && (
            <div className="p-4 bg-slate-900/50 rounded-xl border border-white/10">
                <div className="text-[10px] text-indigo-400 mb-2 font-mono uppercase tracking-widest">Generated Response</div>
                <p className="text-sm text-slate-200 leading-relaxed font-medium">
                {aiState.generatedText}
                </p>
            </div>
            )}
          </div>
      )}
    </div>
  );
};

export default GeminiPanel;