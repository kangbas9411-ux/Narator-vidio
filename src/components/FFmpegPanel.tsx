import React, { useEffect, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import type { FFmpegOptions } from '../types/narrator';
import { buildFFmpegCommand } from '../utils/formatters';

interface FFmpegPanelProps {
  defaultVideoFileName?: string;
}

export const FFmpegPanel: React.FC<FFmpegPanelProps> = ({
  defaultVideoFileName,
}) => {
  const [options, setOptions] = useState<FFmpegOptions>({
    videoFileName: defaultVideoFileName || 'input_video.mp4',
    audioFileName: 'voiceover.wav',
    subtitleFileName: 'narration.srt',
    outputFileName: 'video_bernarasikan.mp4',
    enableDucking: true,
    originalAudioVolume: 0.25,
    narrationVolume: 1.0,
    keepOriginalAudio: true,
    subtitleMode: 'soft',
    shell: 'bash',
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (defaultVideoFileName) {
      setOptions((prev) => ({
        ...prev,
        videoFileName: defaultVideoFileName,
      }));
    }
  }, [defaultVideoFileName]);

  const command = buildFFmpegCommand(options);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="divide-y divide-white/[0.07]">
      <div className="space-y-4 p-5">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Export Video (FFmpeg Lokal)
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
            Penggabungan video resolusi penuh dilakukan secara lokal dengan FFmpeg agar cepat, tajam, dan tidak terbatas memori browser.
          </p>
        </div>

        {/* File Names */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="ff-video" className="mb-1 block text-xs text-[#CBD5E1]">
              File video asli
            </label>
            <input
              id="ff-video"
              type="text"
              value={options.videoFileName}
              onChange={(e) =>
                setOptions({ ...options, videoFileName: e.target.value })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0D11] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] focus:border-[#EA580C] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="ff-audio" className="mb-1 block text-xs text-[#CBD5E1]">
              File voiceover
            </label>
            <input
              id="ff-audio"
              type="text"
              value={options.audioFileName}
              onChange={(e) =>
                setOptions({ ...options, audioFileName: e.target.value })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0D11] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] focus:border-[#EA580C] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="ff-output" className="mb-1 block text-xs text-[#CBD5E1]">
              Nama file output
            </label>
            <input
              id="ff-output"
              type="text"
              value={options.outputFileName}
              onChange={(e) =>
                setOptions({ ...options, outputFileName: e.target.value })
              }
              className="w-full rounded-lg border border-white/10 bg-[#0B0D11] px-2.5 py-1.5 font-mono text-xs text-[#F1F5F9] focus:border-[#EA580C] focus:outline-none"
            />
          </div>
        </div>

        {/* Audio Ducking & Mixing Options */}
        <div className="space-y-3 border-t border-white/[0.07] pt-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#E2E8F0]">
            <input
              type="checkbox"
              checked={options.keepOriginalAudio}
              onChange={(e) =>
                setOptions({ ...options, keepOriginalAudio: e.target.checked })
              }
              className="h-4 w-4 rounded border-white/20 bg-[#0B0D11] accent-[#EA580C]"
            />
            <span>Pertahankan audio asli video</span>
          </label>

          {options.keepOriginalAudio && (
            <>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={options.enableDucking}
                  onChange={(e) =>
                    setOptions({ ...options, enableDucking: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-white/20 bg-[#0B0D11] accent-[#EA580C]"
                />
                <span>Aktifkan ducking otomatis saat narator berbicara</span>
              </label>

              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Volume dasar audio asli</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(options.originalAudioVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.8}
                  step={0.05}
                  value={options.originalAudioVolume}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      originalAudioVolume: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#EA580C]"
                />
              </div>
            </>
          )}

          <div>
            <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
              <span>Penguatan volume voiceover</span>
              <span className="font-mono tabular-nums">
                {Math.round(options.narrationVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.8}
              step={0.05}
              value={options.narrationVolume}
              onChange={(e) =>
                setOptions({
                  ...options,
                  narrationVolume: Number(e.target.value),
                })
              }
              className="w-full accent-[#EA580C]"
            />
          </div>
        </div>

        {/* Subtitle & Shell Mode */}
        <div className="grid gap-3 border-t border-white/[0.07] pt-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs text-[#CBD5E1]">Mode subtitle (.srt)</p>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0B0D11] p-1">
              {(
                [
                  { id: 'none', label: 'Tanpa' },
                  { id: 'soft', label: 'Soft' },
                  { id: 'burn', label: 'Burn' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOptions({ ...options, subtitleMode: item.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                    options.subtitleMode === item.id
                      ? 'bg-[#1F2735] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs text-[#CBD5E1]">Format terminal</p>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0B0D11] p-1">
              {(
                [
                  { id: 'bash', label: 'Bash / Mac' },
                  { id: 'powershell', label: 'PowerShell' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setOptions({ ...options, shell: item.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    options.shell === item.id
                      ? 'bg-[#1F2735] text-white'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Generated Command */}
      <div className="p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#CBD5E1]">
            <Terminal className="h-3.5 w-3.5" />
            <span>Perintah siap pakai</span>
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] transition-colors hover:text-white"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Disalin</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Salin Perintah</span>
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto rounded-lg border border-white/[0.08] bg-[#0B0D11] p-3.5 font-mono text-[11px] leading-relaxed text-[#E2E8F0]">
          {command}
        </pre>

        <ol className="mt-4 space-y-1.5 text-xs leading-relaxed text-[#94A3B8]">
          <li>
            1. Unduh <span className="font-mono text-[#CBD5E1]">voiceover.wav</span>
            {options.subtitleMode !== 'none' && (
              <>
                {' '}dan <span className="font-mono text-[#CBD5E1]">narration.srt</span>
              </>
            )}{' '}
            dari tab Ekspor ke folder yang sama dengan video asli.
          </li>
          <li>
            2. Pastikan <span className="font-mono text-[#CBD5E1]">ffmpeg</span> sudah terpasang di komputer (<span className="font-mono text-[#CBD5E1]">ffmpeg -version</span>).
          </li>
          <li>
            3. Jalankan perintah di atas untuk menghasilkan{' '}
            <span className="font-mono text-[#CBD5E1]">{options.outputFileName}</span>.
          </li>
        </ol>
      </div>
    </div>
  );
};
