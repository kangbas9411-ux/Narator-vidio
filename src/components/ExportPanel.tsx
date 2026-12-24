import React, { useState } from 'react';
import { Check, Copy, Download, FileAudio, FileJson, FileText, Loader2 } from 'lucide-react';
import type { NarrationScript, SegmentAudioState } from '../types/narrator';
import { generateSrt, triggerDownload } from '../utils/formatters';
import { mergeSegmentAudioToMasterWav } from '../utils/audioExport';

interface ExportPanelProps {
  script: NarrationScript | null;
  audioMap: Record<number, SegmentAudioState>;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({ script, audioMap }) => {
  const [copiedJson, setCopiedJson] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [mergeNote, setMergeNote] = useState<string | null>(null);

  if (!script) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
        <p className="font-display text-base font-semibold text-[#E2E8F0]">
          Belum ada data untuk diekspor
        </p>
        <p className="mt-1.5 max-w-xs text-sm text-[#94A3B8]">
          Analisis video terlebih dahulu untuk mengunduh script.json, narration.srt, dan audio voiceover.wav.
        </p>
      </div>
    );
  }

  const formattedJson = JSON.stringify(script, null, 2);
  const readyWavSegments = script.segments.filter(
    (seg) => audioMap[seg.id]?.status === 'ready' && audioMap[seg.id]?.blob
  );
  const browserOnlyCount = script.segments.filter(
    (seg) => audioMap[seg.id]?.status === 'ready' && audioMap[seg.id]?.source === 'browser_speech'
  ).length;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(formattedJson);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setCopiedJson(false);
    }
  };

  const handleDownloadMasterWav = async () => {
    setMergeError(null);
    setMergeNote(null);
    setIsMerging(true);
    try {
      const merged = await mergeSegmentAudioToMasterWav(
        script.segments,
        audioMap,
        script.total_duration_sec
      );
      triggerDownload(merged.blob, 'voiceover.wav');
      setMergeNote(
        `Berhasil menggabungkan ${merged.includedCount} segmen audio ke voiceover.wav (${merged.durationSec.toFixed(1)} detik, 24 kHz PCM).`
      );
    } catch (err) {
      setMergeError(
        err instanceof Error ? err.message : 'Gagal menggabungkan audio WAV.'
      );
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="divide-y divide-white/[0.07]">
      {/* Download Rows */}
      <div className="divide-y divide-white/[0.07] px-5">
        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium text-[#F1F5F9]">script.json</p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Naskah terstruktur lengkap dengan timestamp dan ringkasan visual.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerDownload(formattedJson, 'script.json', 'application/json;charset=utf-8')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1B212C] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] transition-colors hover:bg-[#242D3D] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-4">
          <div className="flex items-start gap-3 min-w-0">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
            <div className="min-w-0">
              <p className="font-mono text-xs font-medium text-[#F1F5F9]">narration.srt</p>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Subtitle SubRip sinkron untuk editor video atau FFmpeg.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              triggerDownload(generateSrt(script), 'narration.srt', 'text/plain;charset=utf-8')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1B212C] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] transition-colors hover:bg-[#242D3D] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh</span>
          </button>
        </div>

        <div className="py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <FileAudio className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" />
              <div className="min-w-0">
                <p className="font-mono text-xs font-medium text-[#F1F5F9]">voiceover.wav</p>
                <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                  {readyWavSegments.length} dari {script.segments.length} segmen memiliki audio WAV Gemini siap gabung.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadMasterWav}
              disabled={readyWavSegments.length === 0 || isMerging}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#EA580C] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {isMerging ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{isMerging ? 'Menggabung...' : 'Gabung & Unduh'}</span>
            </button>
          </div>

          {browserOnlyCount > 0 && (
            <p className="mt-2 text-xs text-amber-300">
              {browserOnlyCount} segmen memakai fallback Browser Speech sehingga tidak disertakan dalam file WAV. Pilih suara Gemini TTS untuk ekspor audio penuh.
            </p>
          )}
          {mergeNote && <p className="mt-2 text-xs text-emerald-400">{mergeNote}</p>}
          {mergeError && <p className="mt-2 text-xs text-red-400">{mergeError}</p>}
        </div>
      </div>

      {/* Live Strict JSON Preview */}
      <div className="p-5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-[#CBD5E1]">Pratinjau JSON Ketat</h3>
          <button
            type="button"
            onClick={handleCopyJson}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:text-white"
          >
            {copiedJson ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Disalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin JSON</span>
              </>
            )}
          </button>
        </div>
        <pre className="max-h-[340px] overflow-auto rounded-lg border border-white/[0.08] bg-[#0B0D11] p-3.5 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
          {formattedJson}
        </pre>
      </div>
    </div>
  );
};
