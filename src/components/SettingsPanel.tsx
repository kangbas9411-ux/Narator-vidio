import React from 'react';
import { Loader2, Mic, Wand2 } from 'lucide-react';
import type { NarrationSettings, VoiceOption } from '../types/narrator';
import {
  STYLE_OPTIONS,
  TEMPO_OPTIONS,
  VOICE_OPTIONS,
} from '../types/narrator';
import { PWAInstallButton } from './PWAInstallButton';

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
    <section aria-label="Pengaturan narasi dan suara" className="divide-y divide-white/[0.08]">
      <div className="space-y-5 p-5">
        <div>
          <h2 className="font-display text-sm font-semibold text-white">
            Pengaturan Narasi & Suara
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Sesuaikan gaya, tempo bicara, dan karakter suara voiceover tanpa perlu mengetik naskah awal.
          </p>
        </div>

        {/* Gaya Narasi */}
        <div>
          <label className="mb-2 block text-xs font-medium text-[#CBD5E1]">
            Gaya narasi
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#070a10] p-1">
            {STYLE_OPTIONS.map((opt) => {
              const selected = settings.style === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, style: opt.value })}
                  className={`rounded-md px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    selected
                      ? 'bg-[#1f293b] text-white ring-1 ring-white/15'
                      : 'text-[#94A3B8] hover:text-white'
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
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#070a10] p-1">
            {TEMPO_OPTIONS.map((opt) => {
              const selected = settings.tempo === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChange({ ...settings, tempo: opt.value })}
                  className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-[#1f293b] text-white ring-1 ring-white/15'
                      : 'text-[#94A3B8] hover:text-white'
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
            className="w-full rounded-lg border border-white/12 bg-[#070a10] px-3 py-2 text-xs font-medium text-white focus:border-[#EA580C] focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
          >
            {VOICE_OPTIONS.map((voice) => (
              <option key={voice.value} value={voice.value}>
                {voice.label} — {voice.character}
              </option>
            ))}
          </select>
        </div>

        {/* Avoid repeating on-screen text toggle */}
        <label className="flex cursor-pointer items-start gap-2.5 border-t border-white/[0.08] pt-4 text-xs text-[#CBD5E1]">
          <input
            type="checkbox"
            checked={settings.avoidOnScreenText}
            onChange={(e) =>
              onChange({ ...settings, avoidOnScreenText: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/20 bg-[#070a10] accent-[#EA580C]"
          />
          <span>
            Hindari mengulang teks yang sudah tampil di layar (fokus pada konteks visual & detail tambahan).
          </span>
        </label>
      </div>

      {/* Actions */}
      <div className="space-y-3 p-5">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onAnalyze}
            disabled={!hasVideo || isAnalyzing || isGeneratingAllAudio}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
          >
            {isAnalyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            <span>
              {isAnalyzing
                ? 'Menganalisis Video...'
                : hasScript
                  ? 'Analisis Ulang Video'
                  : 'Analisis Video'}
            </span>
          </button>

          {hasScript && (
            <button
              type="button"
              onClick={onGenerateAllAudio}
              disabled={isAnalyzing || isGeneratingAllAudio}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#1b2332] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#242e42] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              {isGeneratingAllAudio ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
              <span>
                {isGeneratingAllAudio
                  ? 'Membuat Suara...'
                  : 'Generate Semua Suara'}
              </span>
            </button>
          )}
        </div>

        {analyzeStatusText && (
          <p className="text-xs leading-relaxed text-[#FDBA74]">
            {analyzeStatusText}
          </p>
        )}
        {errorText && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-300"
          >
            {errorText}
          </div>
        )}

        <PWAInstallButton />
      </div>
    </section>
  );
};
