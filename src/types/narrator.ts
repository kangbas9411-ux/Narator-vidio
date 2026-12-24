export type NarrationStyle =
  | 'storytelling'
  | 'edukasi'
  | 'review'
  | 'sinematik';

export type NarrationTempo = 'santai' | 'normal' | 'cepat';

export type GeminiVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type VoiceOption = GeminiVoice | 'browser_fallback';

export interface NarrationSegment {
  id: number;
  start_sec: number;
  end_sec: number;
  visual_summary: string;
  narration: string;
  tone: string;
}

export interface NarrationScript {
  title: string;
  total_duration_sec: number;
  language: string;
  segments: NarrationSegment[];
}

export interface NarrationSettings {
  style: NarrationStyle;
  tempo: NarrationTempo;
  avoidOnScreenText: boolean;
  voice: VoiceOption;
}

export interface VideoMetadata {
  file: File;
  objectUrl: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  durationSec: number;
  width: number;
  height: number;
}

export type AudioSourceType = 'gemini_wav' | 'browser_speech';

export interface SegmentAudioState {
  status: 'idle' | 'generating' | 'ready' | 'error';
  source?: AudioSourceType;
  blobUrl?: string;
  blob?: Blob;
  durationSec?: number;
  voice?: VoiceOption;
  error?: string;
}

export interface FFmpegOptions {
  videoFileName: string;
  audioFileName: string;
  subtitleFileName: string;
  outputFileName: string;
  enableDucking: boolean;
  originalAudioVolume: number; // 0 to 1
  narrationVolume: number; // 0.5 to 2
  keepOriginalAudio: boolean;
  subtitleMode: 'none' | 'soft' | 'burn';
  shell: 'bash' | 'powershell';
}

export interface StyleOption {
  value: NarrationStyle;
  label: string;
  hint: string;
}

export interface TempoOption {
  value: NarrationTempo;
  label: string;
  wpsMin: number;
  wpsMax: number;
  wpsTarget: number;
  hint: string;
}

export const STYLE_OPTIONS: StyleOption[] = [
  {
    value: 'storytelling',
    label: 'Storytelling',
    hint: 'Mengalir, hangat, dan bercerita mengikuti alur adegan.',
  },
  {
    value: 'edukasi',
    label: 'Edukasi / Tutorial',
    hint: 'Jelas, runtut, dan mudah diikuti langkah demi langkah.',
  },
  {
    value: 'review',
    label: 'Review Singkat',
    hint: 'Padat, objektif, langsung ke poin utama.',
  },
  {
    value: 'sinematik',
    label: 'Sinematik',
    hint: 'Tenang, deskriptif, dengan jeda dramatis yang pas.',
  },
];

export const TEMPO_OPTIONS: TempoOption[] = [
  {
    value: 'santai',
    label: 'Santai',
    wpsMin: 1.7,
    wpsMax: 2.1,
    wpsTarget: 1.9,
    hint: '1.7–2.1 kata/dtk',
  },
  {
    value: 'normal',
    label: 'Normal',
    wpsMin: 2.2,
    wpsMax: 2.7,
    wpsTarget: 2.5,
    hint: '2.2–2.7 kata/dtk',
  },
  {
    value: 'cepat',
    label: 'Cepat',
    wpsMin: 2.9,
    wpsMax: 3.4,
    wpsTarget: 3.1,
    hint: '2.9–3.4 kata/dtk',
  },
];

export const VOICE_OPTIONS: Array<{
  value: VoiceOption;
  label: string;
  character: string;
}> = [
  { value: 'Kore', label: 'Kore', character: 'Jernih, seimbang & profesional' },
  { value: 'Puck', label: 'Puck', character: 'Enerjik, ramah & ekspresif' },
  { value: 'Charon', label: 'Charon', character: 'Tenang, dalam & dokumenter' },
  { value: 'Fenrir', label: 'Fenrir', character: 'Tegas, berwibawa & mantap' },
  { value: 'Zephyr', label: 'Zephyr', character: 'Ringan, santai & natural' },
  {
    value: 'browser_fallback',
    label: 'Browser Speech',
    character: 'Fallback lokal tanpa API TTS',
  },
];
