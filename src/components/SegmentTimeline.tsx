import React from 'react';
import {
  Download,
  Loader2,
  Mic,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  NarrationScript,
  NarrationSegment,
  NarrationTempo,
  SegmentAudioState,
} from '../types/narrator';
import {
  formatTime,
  getSegmentPaceStatus,
  triggerDownload,
} from '../utils/formatters';

interface SegmentTimelineProps {
  script: NarrationScript | null;
  tempo: NarrationTempo;
  isAnalyzing: boolean;
  activeSegmentId: number | null;
  playingAudioSegmentId: number | null;
  audioMap: Record<number, SegmentAudioState>;
  onTitleChange: (title: string) => void;
  onSeek: (sec: number) => void;
  onUpdateSegment: (id: number, patch: Partial<NarrationSegment>) => void;
  onAddSegment: () => void;
  onDeleteSegment: (id: number) => void;
  onGenerateSegmentAudio: (segment: NarrationSegment) => void;
  onPlaySegmentAudio: (segment: NarrationSegment) => void;
  onStopSegmentAudio: () => void;
}

export const SegmentTimeline: React.FC<SegmentTimelineProps> = ({
  script,
  tempo,
  isAnalyzing,
  activeSegmentId,
  playingAudioSegmentId,
  audioMap,
  onTitleChange,
  onSeek,
  onUpdateSegment,
  onAddSegment,
  onDeleteSegment,
  onGenerateSegmentAudio,
  onPlaySegmentAudio,
  onStopSegmentAudio,
}) => {
  if (isAnalyzing) {
    return (
      <div className="space-y-4 p-5" aria-busy="true" aria-label="Sedang menganalisis video">
        <div className="h-6 w-2/3 animate-pulse rounded bg-white/[0.06]" />
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="space-y-2.5 border-b border-white/[0.07] pb-4"
          >
            <div className="h-4 w-36 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3.5 w-full animate-pulse rounded bg-white/[0.04]" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-white/[0.05]" />
          </div>
        ))}
      </div>
    );
  }

  if (!script) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center px-6 py-12 text-center">
        <p className="font-display text-base font-semibold text-[#E2E8F0]">
          Timeline segmen belum tersedia
        </p>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[#94A3B8]">
          Unggah video lalu klik <span className="font-medium text-[#F1F5F9]">Analisis Video</span> agar Gemini menyusun naskah ber-timestamp otomatis.
        </p>
      </div>
    );
  }

  const readyWavCount = script.segments.filter(
    (s) => audioMap[s.id]?.status === 'ready' && audioMap[s.id]?.source === 'gemini_wav'
  ).length;

  return (
    <div className="flex flex-col">
      {/* Editable Title & Summary Header */}
      <div className="border-b border-white/[0.07] px-5 py-4">
        <label htmlFor="script-title-input" className="sr-only">
          Judul naskah narasi
        </label>
        <input
          id="script-title-input"
          type="text"
          value={script.title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-full bg-transparent font-display text-base font-semibold tracking-tight text-[#F1F5F9] placeholder-[#64748B] focus:outline-none"
          placeholder="Judul video..."
        />
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
          <span>Bahasa Indonesia</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {formatTime(script.total_duration_sec)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{script.segments.length} segmen</span>
          {readyWavCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#FDBA74] tabular-nums">
                {readyWavCount} audio WAV siap
              </span>
            </>
          )}
        </div>
      </div>

      {/* Scrollable Segment List */}
      <div className="divide-y divide-white/[0.07] overflow-y-auto lg:max-h-[640px]">
        {script.segments.map((seg, idx) => {
          const isActive = activeSegmentId === seg.id;
          const pace = getSegmentPaceStatus(seg, tempo);
          const audio = audioMap[seg.id];
          const isGenerating = audio?.status === 'generating';
          const isAudioPlaying = playingAudioSegmentId === seg.id;

          return (
            <article
              key={seg.id}
              className={`px-5 py-4 transition-colors ${
                isActive ? 'bg-[#EA580C]/[0.07]' : 'hover:bg-white/[0.02]'
              }`}
            >
              {/* Segment Top Row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      isActive ? 'text-[#F97316]' : 'text-[#64748B]'
                    }`}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSeek(seg.start_sec)}
                    className="font-mono text-xs font-medium text-[#E2E8F0] underline-offset-4 transition-colors hover:text-[#F97316] hover:underline tabular-nums whitespace-nowrap"
                    title="Lompat ke awal segmen di pemutar video"
                  >
                    {formatTime(seg.start_sec)} – {formatTime(seg.end_sec)}
                  </button>
                  <span aria-hidden="true" className="text-[#475569]">
                    ·
                  </span>
                  <span className="text-[#94A3B8]">{seg.tone}</span>
                </div>

                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    pace.isLong ? 'text-amber-400' : 'text-[#64748B]'
                  }`}
                >
                  {pace.words} kata · {pace.label}
                </span>
              </div>

              {/* Visual Summary */}
              <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
                {seg.visual_summary}
              </p>

              {/* Editable Narration Textarea */}
              <label htmlFor={`seg-narration-${seg.id}`} className="sr-only">
                Teks narasi segmen {idx + 1}
              </label>
              <textarea
                id={`seg-narration-${seg.id}`}
                rows={3}
                value={seg.narration}
                onChange={(e) =>
                  onUpdateSegment(seg.id, { narration: e.target.value })
                }
                placeholder="Tulis atau sunting teks narasi segmen ini..."
                className="mt-2.5 w-full resize-y rounded-lg border border-white/[0.08] bg-[#0B0D11] px-3 py-2 text-sm leading-relaxed text-[#F1F5F9] placeholder-[#475569] focus:border-[#EA580C] focus:outline-none focus:ring-1 focus:ring-[#EA580C]"
              />

              {/* Per-segment Controls */}
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onGenerateSegmentAudio(seg)}
                    disabled={isGenerating || !seg.narration.trim()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#1B212C] px-2.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#242D3D] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isGenerating
                        ? 'Memproses...'
                        : audio?.status === 'ready'
                          ? 'Buat Ulang'
                          : 'Generate Suara'}
                    </span>
                  </button>

                  {audio?.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() =>
                        isAudioPlaying
                          ? onStopSegmentAudio()
                          : onPlaySegmentAudio(seg)
                      }
                      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-[#FDBA74] transition-colors hover:bg-[#EA580C]/15 whitespace-nowrap"
                    >
                      {isAudioPlaying ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current" />
                      )}
                      <span>
                        {isAudioPlaying
                          ? 'Hentikan'
                          : audio.source === 'browser_speech'
                            ? 'Putar (Browser)'
                            : `Putar${audio.durationSec ? ` (${audio.durationSec.toFixed(1)}d)` : ''}`}
                      </span>
                    </button>
                  )}

                  {audio?.status === 'ready' && audio.blob && (
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          audio.blob!,
                          `segmen_${String(idx + 1).padStart(2, '0')}.wav`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>WAV</span>
                    </button>
                  )}
                </div>

                {script.segments.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteSegment(seg.id)}
                    aria-label={`Hapus segmen ${idx + 1}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {audio?.status === 'error' && audio.error && (
                <p className="mt-2 text-xs text-red-400">{audio.error}</p>
              )}
            </article>
          );
        })}
      </div>

      {/* Add Manual Segment */}
      <div className="border-t border-white/[0.07] px-5 py-3">
        <button
          type="button"
          onClick={onAddSegment}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:text-[#F97316]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah segmen manual</span>
        </button>
      </div>
    </div>
  );
};
