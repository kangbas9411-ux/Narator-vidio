import React, { useRef, useState } from 'react';
import {
  UploadCloud,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RotateCcw,
  RotateCw,
  FolderOpen,
  Headphones,
} from 'lucide-react';
import type { NarrationSegment, VideoMetadata } from '../types/narrator';
import { formatFileSize, formatTime } from '../utils/formatters';

interface VideoStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  video: VideoMetadata | null;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  syncVoiceover: boolean;
  activeSegment: NarrationSegment | null;
  segments: NarrationSegment[];
  totalDurationSec: number;
  hasAnyAudio: boolean;
  onFileSelected: (file: File) => void;
  onMetadataLoaded: (durationSec: number, width: number, height: number) => void;
  onTimeUpdate: (time: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onToggleMute: () => void;
  onToggleSyncVoiceover: () => void;
}

export const VideoStage: React.FC<VideoStageProps> = ({
  videoRef,
  video,
  currentTime,
  isPlaying,
  isMuted,
  syncVoiceover,
  activeSegment,
  segments,
  totalDurationSec,
  hasAnyAudio,
  onFileSelected,
  onMetadataLoaded,
  onTimeUpdate,
  onPlayStateChange,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onToggleSyncVoiceover,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const validateAndAcceptFile = (file: File | undefined | null) => {
    if (!file) return;
    const nameLower = file.name.toLowerCase();
    const validExt =
      nameLower.endsWith('.mp4') ||
      nameLower.endsWith('.webm') ||
      nameLower.endsWith('.mov');
    const validMime =
      file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      file.type === 'video/quicktime';

    if (!validExt && !validMime) {
      setUploadError('Format file belum didukung. Gunakan MP4, WebM, atau MOV.');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setUploadError('Ukuran video maksimal 200 MB untuk analisis langsung.');
      return;
    }
    setUploadError(null);
    onFileSelected(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    validateAndAcceptFile(e.dataTransfer.files?.[0]);
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!timelineRef.current || totalDurationSec <= 0) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * totalDurationSec);
  };

  const effectiveDuration = Math.max(totalDurationSec, video?.durationSec || 0, 1);
  const progressPct = Math.min(100, (currentTime / effectiveDuration) * 100);

  return (
    <section aria-label="Area pertinjauan video" className="flex flex-col gap-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          validateAndAcceptFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!video ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`group relative flex aspect-video w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] ${
            isDragging
              ? 'border-[#EA580C] bg-[#EA580C]/10'
              : 'border-white/15 bg-[#13171F] hover:border-white/30 hover:bg-[#171C26]'
          }`}
        >
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-white/10 bg-[#1B212C] text-[#F1F5F9] transition-transform duration-200 group-hover:scale-105">
            <UploadCloud className="h-5 w-5" />
          </div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#F1F5F9]">
            Unggah video mentah untuk mulai menarasikan
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#94A3B8]">
            Seret dan lepas file MP4, WebM, atau MOV (misalnya hasil render Google Colab) tanpa perlu naskah awal.
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#EA580C] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#C2410C] whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4" />
            Pilih File Video
          </button>
          <p className="mt-3 font-mono text-xs text-[#64748B]">
            MP4 · WebM · MOV · Maks 200 MB
          </p>
          {uploadError && (
            <p className="mt-3 text-sm font-medium text-red-400" role="alert">
              {uploadError}
            </p>
          )}
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`overflow-hidden rounded-xl border bg-[#090B0E] transition-colors ${
            isDragging ? 'border-[#EA580C]' : 'border-white/[0.08]'
          }`}
        >
          {/* Video Canvas */}
          <div className="relative aspect-video w-full bg-black">
            <video
              ref={videoRef}
              src={video.objectUrl}
              playsInline
              muted={isMuted}
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                onMetadataLoaded(el.duration || 0, el.videoWidth || 0, el.videoHeight || 0);
              }}
              onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
              onPlay={() => onPlayStateChange(true)}
              onPause={() => onPlayStateChange(false)}
              onEnded={() => onPlayStateChange(false)}
              onClick={onTogglePlay}
              className="h-full w-full cursor-pointer object-contain"
            />

            {/* Measured contrast scrim for active narration caption */}
            {activeSegment && activeSegment.narration.trim() && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-5 pb-4 pt-12">
                <div className="mx-auto max-w-2xl text-center">
                  <p className="font-mono text-[11px] text-[#FDBA74] tabular-nums">
                    Segmen {String(activeSegment.id).padStart(2, '0')} ·{' '}
                    {formatTime(activeSegment.start_sec)} – {formatTime(activeSegment.end_sec)}
                  </p>
                  <p className="mt-1 text-sm font-medium leading-relaxed text-white sm:text-[15px]">
                    {activeSegment.narration}
                  </p>
                </div>
              </div>
            )}

            {isDragging && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D11]/80 backdrop-blur-xs">
                <p className="font-display text-base font-semibold text-white">
                  Lepas file untuk mengganti video
                </p>
              </div>
            )}
          </div>

          {/* Synchronized Visual Timeline & Transport Bar */}
          <div className="border-t border-white/[0.07] bg-[#13171F] px-4 py-3">
            {/* Segment timeline scrubber */}
            <div
              ref={timelineRef}
              onClick={handleTimelineClick}
              role="slider"
              tabIndex={0}
              aria-label="Timeline pemutaran video dan segmen narasi"
              aria-valuemin={0}
              aria-valuemax={Number(effectiveDuration.toFixed(1))}
              aria-valuenow={Number(currentTime.toFixed(1))}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeek(Math.min(effectiveDuration, currentTime + 2));
                if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 2));
              }}
              className="relative mb-3 h-7 w-full cursor-pointer overflow-hidden rounded-md bg-[#0B0D11] ring-1 ring-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
            >
              {/* Segment blocks */}
              {segments.map((seg, idx) => {
                const left = (seg.start_sec / effectiveDuration) * 100;
                const width = Math.max(1.2, ((seg.end_sec - seg.start_sec) / effectiveDuration) * 100);
                const isActive = activeSegment?.id === seg.id;
                const altTone = idx % 2 === 0;
                return (
                  <div
                    key={seg.id}
                    title={`Segmen ${seg.id} (${formatTime(seg.start_sec)} – ${formatTime(seg.end_sec)}): ${seg.visual_summary}`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    className={`absolute inset-y-0.5 rounded-[3px] border transition-colors ${
                      isActive
                        ? 'border-[#F97316] bg-[#EA580C]/45'
                        : altTone
                          ? 'border-white/10 bg-[#252E3D]'
                          : 'border-white/10 bg-[#1D2532]'
                    }`}
                  >
                    <span className="block truncate px-1.5 font-mono text-[10px] leading-[22px] text-white/80 tabular-nums">
                      {seg.id}
                    </span>
                  </div>
                );
              })}

              {/* Elapsed track overlay if no segments yet */}
              {segments.length === 0 && (
                <div
                  style={{ width: `${progressPct}%` }}
                  className="absolute inset-y-0 left-0 bg-[#EA580C]/40"
                />
              )}

              {/* Playhead needle */}
              <div
                style={{ left: `${progressPct}%` }}
                className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-[#F97316] shadow-[0_0_6px_rgba(249,115,22,0.8)]"
              />
            </div>

            {/* Transport Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#EA580C] text-white transition-colors hover:bg-[#C2410C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C]"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.max(0, currentTime - 5))}
                  aria-label="Mundur 5 detik"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSeek(Math.min(effectiveDuration, currentTime + 5))}
                  aria-label="Maju 5 detik"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <div className="ml-2 font-mono text-xs text-[#E2E8F0] tabular-nums whitespace-nowrap">
                  <span>{formatTime(currentTime)}</span>
                  <span className="mx-1.5 text-[#64748B]">/</span>
                  <span className="text-[#94A3B8]">{formatTime(effectiveDuration)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {hasAnyAudio && (
                  <button
                    type="button"
                    onClick={onToggleSyncVoiceover}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      syncVoiceover
                        ? 'border-[#EA580C]/50 bg-[#EA580C]/15 text-[#FDBA74]'
                        : 'border-white/10 bg-transparent text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                    <span>{syncVoiceover ? 'Voiceover Aktif' : 'Voiceover Bisukan'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted ? 'Nyalakan audio asli video' : 'Bisukan audio asli video'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.06] hover:text-white whitespace-nowrap shrink-0"
                >
                  {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  <span>{isMuted ? 'Audio Asli Mati' : 'Audio Asli'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unboxed Quiet File Metadata Row */}
      {video && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#94A3B8]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="max-w-[240px] truncate font-medium text-[#E2E8F0]">
              {video.name}
            </span>
            {video.width > 0 && video.height > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {video.width}×{video.height}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatTime(video.durationSec)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatFileSize(video.sizeBytes)}</span>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="font-medium text-[#CBD5E1] underline-offset-4 transition-colors hover:text-white hover:underline whitespace-nowrap shrink-0"
          >
            Ganti Video
          </button>
        </div>
      )}

      {uploadError && video && (
        <p className="px-1 text-xs font-medium text-red-400" role="alert">
          {uploadError}
        </p>
      )}
    </section>
  );
};
