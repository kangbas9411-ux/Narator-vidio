import React, { useRef, useState } from 'react';
import { FolderOpen, UploadCloud } from 'lucide-react';
import type { NarrationSegment, VideoMetadata } from '../types/narrator';
import { formatFileSize, formatTime } from '../utils/formatters';

interface VideoStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  video: VideoMetadata | null;
  isMuted: boolean;
  isAnalyzing: boolean;
  analyzeStatusText: string | null;
  activeSegment: NarrationSegment | null;
  tiltEnabled: boolean;
  onFileSelected: (file: File) => void;
  onMetadataLoaded: (durationSec: number, width: number, height: number) => void;
  onTimeUpdate: (time: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onTogglePlay: () => void;
}

export const VideoStage: React.FC<VideoStageProps> = ({
  videoRef,
  fileInputRef,
  video,
  isMuted,
  isAnalyzing,
  analyzeStatusText,
  activeSegment,
  tiltEnabled,
  onFileSelected,
  onMetadataLoaded,
  onTimeUpdate,
  onPlayStateChange,
  onTogglePlay,
}) => {
  const stageCardRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tiltEnabled || !stageCardRef.current) return;
    const rect = stageCardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: -py * 4.2,
      ry: px * 5.2,
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  const transformStyle = tiltEnabled
    ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`
    : 'rotateX(0deg) rotateY(0deg)';

  return (
    <div
      className="studio-perspective relative flex h-full w-full items-center justify-center p-4 sm:p-6 lg:p-8"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
    >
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
          ref={stageCardRef}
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
          style={{ transform: transformStyle }}
          className={`studio-monitor-3d studio-monitor-shadow group relative flex aspect-video w-full max-w-[920px] max-h-full cursor-pointer flex-col items-center justify-center rounded-2xl border px-5 py-6 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA580C] sm:px-8 ${
            isDragging
              ? 'border-[#F97316] bg-[#14100d]/90'
              : 'border-white/[0.12] bg-[#0b1019]/82 hover:border-white/25'
          }`}
        >
          {/* Subtle corner framing ticks (architectural studio look) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-3 h-3.5 w-3.5 border-l border-t border-white/25 sm:left-4 sm:top-4 sm:h-4 sm:w-4"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-3 h-3.5 w-3.5 border-r border-t border-white/25 sm:right-4 sm:top-4 sm:h-4 sm:w-4"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 left-3 h-3.5 w-3.5 border-b border-l border-white/25 sm:bottom-4 sm:left-4 sm:h-4 sm:w-4"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3 right-3 h-3.5 w-3.5 border-b border-r border-white/25 sm:bottom-4 sm:right-4 sm:h-4 sm:w-4"
          />

          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-[#161e2c]/95 text-[#F97316] transition-transform duration-200 group-hover:scale-105 sm:mb-5 sm:h-14 sm:w-14">
            <UploadCloud className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>

          <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-3xl">
            Studio Narasi Video 3D
          </h1>
          <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[#CBD5E1] sm:mt-2 sm:text-sm">
            Seret atau pilih video mentah (MP4, WebM, MOV) untuk narasi Bahasa Indonesia & voiceover otomatis.
          </p>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#EA580C] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#C2410C] whitespace-nowrap shrink-0 sm:mt-6"
          >
            <FolderOpen className="h-4 w-4" />
            <span>Pilih File Video</span>
          </button>

          <p className="mt-2.5 font-mono text-[10px] text-[#94A3B8] sm:mt-4 sm:text-xs">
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
          ref={stageCardRef}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          style={{ transform: transformStyle }}
          className={`studio-monitor-3d studio-monitor-shadow relative flex aspect-video w-full max-w-[1200px] max-h-full flex-col overflow-hidden rounded-2xl border bg-[#05070b] ${
            isDragging ? 'border-[#F97316]' : 'border-white/[0.12]'
          }`}
        >
          {/* Floating slim metadata strip pinned top-left inside monitor scrim */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-4 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-4 pb-6 pt-3 text-[11px] text-[#E2E8F0]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="max-w-[260px] truncate font-medium text-white">
                {video.name}
              </span>
              {video.width > 0 && video.height > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/40">
                    ·
                  </span>
                  <span className="font-mono text-white/80 tabular-nums">
                    {video.width}×{video.height}
                  </span>
                </>
              )}
              <span aria-hidden="true" className="text-white/40">
                ·
              </span>
              <span className="font-mono text-white/80 tabular-nums">
                {formatFileSize(video.sizeBytes)}
              </span>
            </div>
            {isAnalyzing && analyzeStatusText && (
              <span className="font-mono text-[11px] text-[#FDBA74] whitespace-nowrap shrink-0">
                {analyzeStatusText}
              </span>
            )}
          </div>

          {/* Primary Video Canvas */}
          <video
            ref={videoRef}
            src={video.objectUrl}
            playsInline
            muted={isMuted}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              onMetadataLoaded(
                el.duration || 0,
                el.videoWidth || 0,
                el.videoHeight || 0
              );
            }}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            onPlay={() => onPlayStateChange(true)}
            onPause={() => onPlayStateChange(false)}
            onEnded={() => onPlayStateChange(false)}
            onClick={onTogglePlay}
            className="h-full w-full cursor-pointer object-contain"
          />

          {/* Active Narration Subtitle Scrim Overlay */}
          {activeSegment && activeSegment.narration.trim() && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/88 via-black/48 to-transparent px-6 pb-5 pt-14">
              <div className="mx-auto max-w-3xl text-center">
                <p className="font-mono text-[11px] text-[#FDBA74] tabular-nums">
                  Segmen {String(activeSegment.id).padStart(2, '0')} ·{' '}
                  {formatTime(activeSegment.start_sec)} –{' '}
                  {formatTime(activeSegment.end_sec)}
                </p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-white sm:text-base">
                  {activeSegment.narration}
                </p>
              </div>
            </div>
          )}

          {isDragging && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#06080d]/85">
              <p className="font-display text-base font-semibold text-white">
                Lepas file untuk mengganti video
              </p>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="absolute inset-x-4 bottom-4 z-20 rounded-lg border border-red-500/40 bg-[#1a0d0f]/95 px-3 py-2 text-xs font-medium text-red-300"
            >
              {uploadError}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
