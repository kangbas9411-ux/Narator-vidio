import React from 'react';
import { Loader2, Mic, Wand2 } from 'lucide-react';
import type { NarrationSettings, VoiceOption } from '../types/narrator';
import {
  STYLE_OPTIONS,
  TEMPO_OPTIONS,
  VOICE_OPTIONS,
} from '../types/narrator';

interface SettingsPanelProps {
  settings: NarrationSettings;
  hasVideo: boolean;
  hasScript: boolean;
  isAnalyzing: boolean;
  isGeneratingAllAudio: boolean;
  analyzeStatusText: string | null;
  errorText: string | null;
  onChange: (next: NarrationSettings) => void;
  onAnalyze: () => void;
  onGenerateAllAudio: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  hasVideo,
  hasScript,
  isAnalyzing,
  isGeneratingAllAudio,
  analyzeStatusText,
  errorText,
  onChange,
  onAnalyze,
  onGenerateAllAudio,
}) => {
  const activeStyle = STYLE_OPTIONS.find((item) => item.value === settings.style);
  const activeTempo = TEMPO_OPTIONS.find((item) => item.value === settings.tempo);

  return (
    <section
      aria-label="Pengaturan narasi dan suara"
      className="rounded-xl border border-white/[0.08] bg-[#13171F] p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-white/[0.07]">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-[#F1F5F9]">
            Pengaturan Narasi
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Atur gaya penyampaian dan tempo bicara sebelum analisis atau pembuatan suara.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        {/* Gaya Narasi */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[#CBD5E1] mb-2">
            Gaya narasi
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0B0D11] p-1 sm:grid-cols-4">
            {STYLE_OPTIONS.map((opt) => {
              const selected = settings.style === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, style: opt.value })}
                  className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    selected
                      ? 'bg-[#1F2735] text-white shadow-sm ring-1 ring-white/10'
                      : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {activeStyle && (
            <p className="mt-1.5 text-xs text-[#64748B]">{activeStyle.hint}</p>
          )}
        </div>

        {/* Tempo */}
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <label className="text-xs font-medium text-[#CBD5E1]">
              Tempo bicara
            </label>
            {activeTempo && (
              <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                {activeTempo.hint}
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0D11] p-1">
            {TEMPO_OPTIONS.map((opt) => {
              const selected = settings.tempo === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, tempo: opt.value })}
                  className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#1F2735] text-white ring-1 ring-white/10'
                      : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pilihan Suara TTS */}
        <div>
          <label
            htmlFor="tts-voice-select"
            className="mb-2 block text-xs font-medium text-[#CBD5E1]"
          >
            Suara voiceover (TTS)
          </label>
          <select
            id="tts-voice-select"
            value={settings.voice}
            onChange={(e) =>
              onChange({ ...settings, voice: e.target.value as VoiceOption })
            }
            className="w-full rounded-lg border border-white/10 bg-[#0B0D11] px-3 py-2 text-xs font-medium text-[#F1F5F9] focus:border-[#EA580C] focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
          >
            {VOICE_OPTIONS.map((voice) => (
              <option key={voice.value} value={voice.value}>
                {voice.label} — {voice.character}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Avoid repeating on-screen text toggle */}
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 border-t border-white/[0.07] pt-4 text-xs text-[#CBD5E1]">
        <input
          type="checkbox"
          checked={settings.avoidOnScreenText}
          onChange={(e) =>
            onChange({ ...settings, avoidOnScreenText: e.target.checked })
          }
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-[#0B0D11] accent-[#EA580C]"
        />
        <span>
          Hindari mengulang teks yang sudah tampil di layar (fokus ke konteks visual & detail tambahan).
        </span>
      </label>

      {/* Primary Studio Actions */}
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={onAnalyze}
          disabled={!hasVideo || isAnalyzing || isGeneratingAllAudio}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          {isAnalyzing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Wand2 className="h-4 w-4" />
          )}
          <span>{isAnalyzing ? 'Menganalisis Video...' : hasScript ? 'Analisis Ulang' : 'Analisis Video'}</span>
        </button>

        {hasScript && (
          <button
            type="button"
            onClick={onGenerateAllAudio}
            disabled={isAnalyzing || isGeneratingAllAudio}
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#1B212C] px-4 py-2 text-sm font-medium text-[#F1F5F9] transition-colors hover:bg-[#242C3A] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isGeneratingAllAudio ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
            <span>
              {isGeneratingAllAudio ? 'Membuat Suara...' : 'Generate Semua Suara'}
            </span>
          </button>
        )}
      </div>

      {analyzeStatusText && (
        <p className="mt-3 text-xs text-[#FDBA74]">{analyzeStatusText}</p>
      )}
      {errorText && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-300"
        >
          {errorText}
        </div>
      )}
    </section>
  );
};
