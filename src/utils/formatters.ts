import type {
  FFmpegOptions,
  NarrationScript,
  NarrationSegment,
  NarrationTempo,
} from '../types/narrator';
import { TEMPO_OPTIONS } from '../types/narrator';

export function formatTime(seconds: number, withTenths = true): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);

  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  const base = hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
  return withTenths ? `${base}.${tenths}` : base;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(safe * 1000);
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;

  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function getTempoConfig(tempo: NarrationTempo) {
  return TEMPO_OPTIONS.find((item) => item.value === tempo) ?? TEMPO_OPTIONS[1];
}

export function getSegmentPaceStatus(
  segment: NarrationSegment,
  tempo: NarrationTempo
): { words: number; durationSec: number; wps: number; label: string; isLong: boolean } {
  const words = countWords(segment.narration);
  const durationSec = Math.max(0.5, segment.end_sec - segment.start_sec);
  const wps = words / durationSec;
  const config = getTempoConfig(tempo);

  if (words === 0) {
    return { words, durationSec, wps: 0, label: 'Kosong', isLong: false };
  }
  if (wps > config.wpsMax + 0.35) {
    return {
      words,
      durationSec,
      wps,
      label: 'Terlalu padat',
      isLong: true,
    };
  }
  if (wps < Math.max(0.8, config.wpsMin - 0.5)) {
    return {
      words,
      durationSec,
      wps,
      label: 'Longgar',
      isLong: false,
    };
  }
  return {
    words,
    durationSec,
    wps,
    label: 'Pas',
    isLong: false,
  };
}

export function generateSrt(script: NarrationScript): string {
  return script.segments
    .filter((seg) => seg.narration.trim().length > 0)
    .map((seg, index) => {
      const start = formatSrtTime(seg.start_sec);
      const end = formatSrtTime(Math.max(seg.end_sec, seg.start_sec + 0.5));
      return `${index + 1}\n${start} --> ${end}\n${seg.narration.trim()}\n`;
    })
    .join('\n');
}

export function sanitizeFileName(name: string, fallback: string): string {
  const trimmed = name.trim();
  if (!trimmed) return fallback;
  return trimmed.replace(/[\r\n`"$;|&<>]/g, '_');
}

function escapeFilterPath(fileName: string): string {
  return fileName.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

export function buildFFmpegCommand(options: FFmpegOptions): string {
  const video = sanitizeFileName(options.videoFileName, 'input_video.mp4');
  const audio = sanitizeFileName(options.audioFileName, 'voiceover.wav');
  const srt = sanitizeFileName(options.subtitleFileName, 'narration.srt');
  const output = sanitizeFileName(options.outputFileName, 'video_bernarasikan.mp4');
  const q = '"';
  const origVol = options.originalAudioVolume.toFixed(2);
  const narrVol = options.narrationVolume.toFixed(2);
  const lineBreak = options.shell === 'powershell' ? ' `\n  ' : ' \\\n  ';

  const inputs = [`-i ${q}${video}${q}`, `-i ${q}${audio}${q}`];
  if (options.subtitleMode === 'soft') {
    inputs.push(`-i ${q}${srt}${q}`);
  }

  const parts: string[] = [`ffmpeg -y`, ...inputs];

  // Video filter if burning subtitles
  const videoMap =
    options.subtitleMode === 'burn'
      ? `[0:v]subtitles='${escapeFilterPath(srt)}':force_style='FontName=Arial,FontSize=20,PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,BorderStyle=3,Outline=1,MarginV=28'[vout]`
      : null;

  // Audio graph
  if (!options.keepOriginalAudio) {
    if (videoMap) {
      parts.push(`-filter_complex "${videoMap};[1:a]volume=${narrVol}[aout]"`);
      parts.push(`-map "[vout]" -map "[aout]"`);
      parts.push(`-c:v libx264 -preset medium -crf 20`);
    } else {
      parts.push(`-filter_complex "[1:a]volume=${narrVol}[aout]"`);
      parts.push(`-map 0:v:0 -map "[aout]"`);
      parts.push(`-c:v copy`);
    }
  } else if (options.enableDucking) {
    // Sidechain ducking: lowers original video audio automatically when voiceover speaks
    const audioGraph =
      `[0:a]volume=${origVol}[bg];` +
      `[1:a]volume=${narrVol},asplit=2[narr][sc];` +
      `[bg][sc]sidechaincompress=threshold=0.04:ratio=6:attack=80:release=400[ducked];` +
      `[ducked][narr]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`;

    if (videoMap) {
      parts.push(`-filter_complex "${videoMap};${audioGraph}"`);
      parts.push(`-map "[vout]" -map "[aout]"`);
      parts.push(`-c:v libx264 -preset medium -crf 20`);
    } else {
      parts.push(`-filter_complex "${audioGraph}"`);
      parts.push(`-map 0:v:0 -map "[aout]"`);
      parts.push(`-c:v copy`);
    }
  } else {
    // Simple mix at fixed volumes
    const audioGraph =
      `[0:a]volume=${origVol}[bg];` +
      `[1:a]volume=${narrVol}[narr];` +
      `[bg][narr]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`;

    if (videoMap) {
      parts.push(`-filter_complex "${videoMap};${audioGraph}"`);
      parts.push(`-map "[vout]" -map "[aout]"`);
      parts.push(`-c:v libx264 -preset medium -crf 20`);
    } else {
      parts.push(`-filter_complex "${audioGraph}"`);
      parts.push(`-map 0:v:0 -map "[aout]"`);
      parts.push(`-c:v copy`);
    }
  }

  if (options.subtitleMode === 'soft') {
    parts.push(`-map 2:s:0 -c:s mov_text -metadata:s:s:0 language=ind`);
  }

  parts.push(`-c:a aac -b:a 192k -movflags +faststart -shortest ${q}${output}${q}`);

  return parts.join(lineBreak);
}

export function triggerDownload(content: string | Blob, fileName: string, mimeType?: string) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType ?? 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
