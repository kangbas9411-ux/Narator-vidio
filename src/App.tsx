import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Wand2 } from 'lucide-react';
import type {
  GeminiVoice,
  NarrationScript,
  NarrationSegment,
  NarrationSettings,
  SegmentAudioState,
  VideoMetadata,
} from './types/narrator';
import {
  analyzeVideoWithGemini,
  checkServerHealth,
  synthesizeNarrationSpeech,
} from './services/geminiNarrator';
import {
  speakWithBrowserFallback,
  stopBrowserSpeech,
} from './utils/audioExport';
import { VideoStage } from './components/VideoStage';
import { SettingsPanel } from './components/SettingsPanel';
import { SegmentTimeline } from './components/SegmentTimeline';
import { ExportPanel } from './components/ExportPanel';
import { FFmpegPanel } from './components/FFmpegPanel';

type WorkbenchTab = 'timeline' | 'export' | 'ffmpeg';

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAutoPlayedSegIdRef = useRef<number | null>(null);

  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [syncVoiceover, setSyncVoiceover] = useState(true);

  const [settings, setSettings] = useState<NarrationSettings>({
    style: 'storytelling',
    tempo: 'normal',
    avoidOnScreenText: true,
    voice: 'Kore',
  });

  const [script, setScript] = useState<NarrationScript | null>(null);
  const [audioMap, setAudioMap] = useState<Record<number, SegmentAudioState>>({});
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('timeline');

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingAllAudio, setIsGeneratingAllAudio] = useState(false);
  const [analyzeStatusText, setAnalyzeStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [playingAudioSegmentId, setPlayingAudioSegmentId] = useState<number | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    checkServerHealth()
      .then((res) => {
        if (active) setGeminiConfigured(res.geminiConfigured);
      })
      .catch(() => {
        if (active) setGeminiConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  const stopAnyVoiceoverPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    stopBrowserSpeech();
    setPlayingAudioSegmentId(null);
  }, []);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (video?.objectUrl) URL.revokeObjectURL(video.objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const revokeAudioUrls = useCallback((map: Record<number, SegmentAudioState>) => {
    Object.values(map).forEach((entry) => {
      if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl);
    });
  }, []);

  const activeSegment = useMemo(() => {
    if (!script) return null;
    return (
      script.segments.find(
        (seg) => currentTime >= seg.start_sec && currentTime <= seg.end_sec + 0.05
      ) ?? null
    );
  }, [script, currentTime]);

  const hasAnyAudio = useMemo(() => {
    return Object.values(audioMap).some((entry) => entry.status === 'ready');
  }, [audioMap]);

  const playSegmentAudio = useCallback(
    (segment: NarrationSegment, mapOverride?: Record<number, SegmentAudioState>) => {
      const targetMap = mapOverride ?? audioMap;
      const entry = targetMap[segment.id];
      if (!entry || entry.status !== 'ready') return;

      stopAnyVoiceoverPlayback();
      setPlayingAudioSegmentId(segment.id);

      if (entry.source === 'gemini_wav' && entry.blobUrl) {
        if (!audioRef.current) {
          audioRef.current = new Audio();
        }
        audioRef.current.src = entry.blobUrl;
        audioRef.current.onended = () => setPlayingAudioSegmentId(null);
        audioRef.current.onerror = () => setPlayingAudioSegmentId(null);
        audioRef.current.play().catch(() => setPlayingAudioSegmentId(null));
        return;
      }

      if (entry.source === 'browser_speech' && segment.narration.trim()) {
        const rate =
          settings.tempo === 'santai' ? 0.92 : settings.tempo === 'cepat' ? 1.16 : 1.02;
        const utter = speakWithBrowserFallback(segment.narration, rate, () => {
          setPlayingAudioSegmentId(null);
        });
        if (!utter) {
          setPlayingAudioSegmentId(null);
        }
      }
    },
    [audioMap, settings.tempo, stopAnyVoiceoverPlayback]
  );

  // Sync voiceover playback automatically when video plays across segments
  useEffect(() => {
    if (!isPlaying || !syncVoiceover) {
      lastAutoPlayedSegIdRef.current = null;
      return;
    }

    if (!activeSegment) {
      lastAutoPlayedSegIdRef.current = null;
      return;
    }

    if (lastAutoPlayedSegIdRef.current === activeSegment.id) return;
    const entry = audioMap[activeSegment.id];
    if (entry?.status === 'ready') {
      lastAutoPlayedSegIdRef.current = activeSegment.id;
      playSegmentAudio(activeSegment);
    }
  }, [activeSegment, audioMap, isPlaying, playSegmentAudio, syncVoiceover]);

  const handleFileSelected = useCallback(
    (file: File) => {
      stopAnyVoiceoverPlayback();
      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
      setAudioMap((prev) => {
        revokeAudioUrls(prev);
        return {};
      });

      const objectUrl = URL.createObjectURL(file);
      setVideo({
        file,
        objectUrl,
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type || 'video/mp4',
        durationSec: 0,
        width: 0,
        height: 0,
      });
      setScript(null);
      setCurrentTime(0);
      setIsPlaying(false);
      setErrorText(null);
      setAnalyzeStatusText(null);
      setActiveTab('timeline');
    },
    [revokeAudioUrls, stopAnyVoiceoverPlayback, video?.objectUrl]
  );

  const handleMetadataLoaded = useCallback(
    (durationSec: number, width: number, height: number) => {
      setVideo((prev) =>
        prev ? { ...prev, durationSec, width, height } : prev
      );
    },
    []
  );

  const handleTogglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
      stopAnyVoiceoverPlayback();
    }
  }, [stopAnyVoiceoverPlayback]);

  const handlePlayStateChange = useCallback(
    (playing: boolean) => {
      setIsPlaying(playing);
      if (!playing) {
        stopAnyVoiceoverPlayback();
      }
    },
    [stopAnyVoiceoverPlayback]
  );

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, sec);
      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      setCurrentTime(clamped);
      lastAutoPlayedSegIdRef.current = null;
      stopAnyVoiceoverPlayback();
    },
    [stopAnyVoiceoverPlayback]
  );

  const handleAnalyze = useCallback(async () => {
    if (!video || isAnalyzing) return;

    setErrorText(null);
    setAnalyzeStatusText('Mempersiapkan analisis visual video...');
    setIsAnalyzing(true);
    stopAnyVoiceoverPlayback();
    setActiveTab('timeline');

    try {
      const result = await analyzeVideoWithGemini({
        file: video.file,
        durationSec: video.durationSec,
        settings,
        onProgress: (label) => setAnalyzeStatusText(label),
      });

      setAudioMap((prev) => {
        revokeAudioUrls(prev);
        return {};
      });
      setScript(result);
      setAnalyzeStatusText(
        `Naskah selesai disusun: ${result.segments.length} segmen dalam Bahasa Indonesia.`
      );
    } catch (err) {
      setAnalyzeStatusText(null);
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Gagal menganalisis video. Silakan coba lagi.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, [isAnalyzing, revokeAudioUrls, settings, stopAnyVoiceoverPlayback, video]);

  const generateAudioForSegment = useCallback(
    async (segment: NarrationSegment): Promise<boolean> => {
      const text = segment.narration.trim();
      if (!text) return false;

      if (settings.voice === 'browser_fallback') {
        setAudioMap((prev) => {
          const old = prev[segment.id];
          if (old?.blobUrl) URL.revokeObjectURL(old.blobUrl);
          return {
            ...prev,
            [segment.id]: {
              status: 'ready',
              source: 'browser_speech',
              voice: 'browser_fallback',
            },
          };
        });
        return true;
      }

      setAudioMap((prev) => ({
        ...prev,
        [segment.id]: {
          ...prev[segment.id],
          status: 'generating',
          error: undefined,
        },
      }));

      try {
        const result = await synthesizeNarrationSpeech(
          text,
          settings.voice as GeminiVoice,
          segment.tone,
          settings.tempo
        );
        setAudioMap((prev) => {
          const old = prev[segment.id];
          if (old?.blobUrl) URL.revokeObjectURL(old.blobUrl);
          return {
            ...prev,
            [segment.id]: {
              status: 'ready',
              source: 'gemini_wav',
              blob: result.blob,
              blobUrl: result.blobUrl,
              durationSec: result.durationSec,
              voice: result.voice,
            },
          };
        });
        return true;
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Gagal membuat suara TTS Gemini.';
        setAudioMap((prev) => ({
          ...prev,
          [segment.id]: {
            status: 'error',
            error: `${message} Anda dapat mencoba lagi atau beralih ke suara Browser Speech.`,
          },
        }));
        return false;
      }
    },
    [settings.tempo, settings.voice]
  );

  const handleGenerateAllAudio = useCallback(async () => {
    if (!script || isGeneratingAllAudio) return;

    setErrorText(null);
    setIsGeneratingAllAudio(true);
    let successCount = 0;

    try {
      for (let i = 0; i < script.segments.length; i += 1) {
        const seg = script.segments[i];
        setAnalyzeStatusText(
          settings.voice === 'browser_fallback'
            ? `Menyiapkan pratinjau Browser Speech (${i + 1}/${script.segments.length})...`
            : `Membuat audio voiceover segmen ${i + 1} dari ${script.segments.length}...`
        );
        const ok = await generateAudioForSegment(seg);
        if (ok) successCount += 1;
      }

      if (successCount === script.segments.length) {
        setAnalyzeStatusText(
          settings.voice === 'browser_fallback'
            ? `Seluruh ${successCount} segmen siap diputar dengan Browser Speech.`
            : `Seluruh ${successCount} segmen audio WAV siap diputar dan diekspor.`
        );
      } else {
        setAnalyzeStatusText(
          `${successCount} dari ${script.segments.length} segmen berhasil dibuat.`
        );
      }
    } finally {
      setIsGeneratingAllAudio(false);
    }
  }, [generateAudioForSegment, isGeneratingAllAudio, script, settings.voice]);

  const handleUpdateSegment = useCallback(
    (id: number, patch: Partial<NarrationSegment>) => {
      setScript((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          segments: prev.segments.map((seg) =>
            seg.id === id ? { ...seg, ...patch } : seg
          ),
        };
      });
    },
    []
  );

  const handleAddSegment = useCallback(() => {
    setScript((prev) => {
      if (!prev) return prev;
      const last = prev.segments[prev.segments.length - 1];
      const nextId =
        prev.segments.reduce((max, s) => Math.max(max, s.id), 0) + 1;
      const start = last ? last.end_sec : 0;
      const total = Math.max(prev.total_duration_sec, video?.durationSec || 0, start + 5);
      const end = Math.min(total, start + 5);

      return {
        ...prev,
        total_duration_sec: Number(total.toFixed(2)),
        segments: [
          ...prev.segments,
          {
            id: nextId,
            start_sec: Number(start.toFixed(2)),
            end_sec: Number(Math.max(start + 1, end).toFixed(2)),
            visual_summary: 'Segmen manual baru',
            narration: '',
            tone: 'Netral',
          },
        ],
      };
    });
  }, [video?.durationSec]);

  const handleDeleteSegment = useCallback(
    (id: number) => {
      setScript((prev) => {
        if (!prev || prev.segments.length <= 1) return prev;
        return {
          ...prev,
          segments: prev.segments.filter((seg) => seg.id !== id),
        };
      });
      setAudioMap((prev) => {
        const next = { ...prev };
        if (next[id]?.blobUrl) URL.revokeObjectURL(next[id].blobUrl);
        delete next[id];
        return next;
      });
    },
    []
  );

  const totalDurationSec = Math.max(
    script?.total_duration_sec || 0,
    video?.durationSec || 0
  );

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9]">
      {/* Strict 3-zone Top Bar */}
      <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#0B0D11]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#studio"
            className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Auto Video Narrator
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Navigasi panel kerja"
            className="hidden items-center gap-6 text-sm font-medium sm:flex"
          >
            <button
              type="button"
              onClick={() => setActiveTab('timeline')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'timeline'
                  ? 'text-white underline decoration-[#EA580C] decoration-2 underline-offset-8'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'export'
                  ? 'text-white underline decoration-[#EA580C] decoration-2 underline-offset-8'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Ekspor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ffmpeg')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'ffmpeg'
                  ? 'text-white underline decoration-[#EA580C] decoration-2 underline-offset-8'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              FFmpeg
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!video || isAnalyzing || isGeneratingAllAudio}
            className="inline-flex items-center gap-2 rounded-lg bg-[#EA580C] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            <span>{isAnalyzing ? 'Menganalisis...' : 'Analisis Video'}</span>
          </button>
        </div>
      </header>

      {/* Main Studio Canvas */}
      <main
        id="studio"
        className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8"
      >
        {/* Subtle server configuration notice only when key is missing */}
        {geminiConfigured === false && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-200"
          >
            Variabel <span className="font-mono font-medium">GEMINI_API_KEY</span> belum terdeteksi di environment server. Atur kunci tersebut pada file <span className="font-mono">.env</span> lokal atau pengaturan Secrets sebelum menjalankan analisis video dan Gemini TTS. Fallback Browser Speech tetap tersedia untuk pratinjau lokal.
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-12">
          {/* Left Column: Video Preview + Narration Settings */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <VideoStage
              videoRef={videoRef}
              video={video}
              currentTime={currentTime}
              isPlaying={isPlaying}
              isMuted={isMuted}
              syncVoiceover={syncVoiceover}
              activeSegment={activeSegment}
              segments={script?.segments ?? []}
              totalDurationSec={totalDurationSec}
              hasAnyAudio={hasAnyAudio}
              onFileSelected={handleFileSelected}
              onMetadataLoaded={handleMetadataLoaded}
              onTimeUpdate={setCurrentTime}
              onPlayStateChange={handlePlayStateChange}
              onTogglePlay={handleTogglePlay}
              onSeek={handleSeek}
              onToggleMute={() => setIsMuted((prev) => !prev)}
              onToggleSyncVoiceover={() => {
                setSyncVoiceover((prev) => {
                  const next = !prev;
                  if (!next) stopAnyVoiceoverPlayback();
                  return next;
                });
              }}
            />

            <SettingsPanel
              settings={settings}
              hasVideo={Boolean(video)}
              hasScript={Boolean(script)}
              isAnalyzing={isAnalyzing}
              isGeneratingAllAudio={isGeneratingAllAudio}
              analyzeStatusText={analyzeStatusText}
              errorText={errorText}
              onChange={setSettings}
              onAnalyze={handleAnalyze}
              onGenerateAllAudio={handleGenerateAllAudio}
            />
          </div>

          {/* Right Column: Script Timeline / Export / FFmpeg Workbench */}
          <aside className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#13171F] lg:col-span-5">
            {/* Underline Tab Bar */}
            <div className="flex items-center border-b border-white/[0.08] px-2">
              {(
                [
                  {
                    id: 'timeline',
                    label: script
                      ? `Segmen (${script.segments.length})`
                      : 'Segmen',
                  },
                  { id: 'export', label: 'JSON & Ekspor' },
                  { id: 'ffmpeg', label: 'FFmpeg' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative px-3.5 py-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-white'
                        : 'text-[#94A3B8] hover:text-[#E2E8F0]'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[2px] rounded-t bg-[#EA580C]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {activeTab === 'timeline' && (
              <SegmentTimeline
                script={script}
                tempo={settings.tempo}
                isAnalyzing={isAnalyzing}
                activeSegmentId={activeSegment?.id ?? null}
                playingAudioSegmentId={playingAudioSegmentId}
                audioMap={audioMap}
                onTitleChange={(title) =>
                  setScript((prev) => (prev ? { ...prev, title } : prev))
                }
                onSeek={handleSeek}
                onUpdateSegment={handleUpdateSegment}
                onAddSegment={handleAddSegment}
                onDeleteSegment={handleDeleteSegment}
                onGenerateSegmentAudio={(seg) => {
                  void generateAudioForSegment(seg);
                }}
                onPlaySegmentAudio={(seg) => playSegmentAudio(seg)}
                onStopSegmentAudio={stopAnyVoiceoverPlayback}
              />
            )}

            {activeTab === 'export' && (
              <ExportPanel script={script} audioMap={audioMap} />
            )}

            {activeTab === 'ffmpeg' && (
              <FFmpegPanel defaultVideoFileName={video?.name} />
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
