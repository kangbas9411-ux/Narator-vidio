import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Download,
  FolderOpen,
  Headphones,
  ListMusic,
  Loader2,
  Mic,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Terminal,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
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
import { formatTime } from './utils/formatters';
import { StudioStage3D } from './components/StudioStage3D';
import { VideoStage } from './components/VideoStage';
import { SettingsPanel } from './components/SettingsPanel';
import { SegmentTimeline } from './components/SegmentTimeline';
import { ExportPanel } from './components/ExportPanel';
import { FFmpegPanel } from './components/FFmpegPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type DrawerTab = 'timeline' | 'settings' | 'export' | 'ffmpeg';

export default function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bottomTimelineRef = useRef<HTMLDivElement | null>(null);
  const lastAutoPlayedSegIdRef = useRef<number | null>(null);

  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [syncVoiceover, setSyncVoiceover] = useState(true);
  // Keep 3D stage active everywhere, default pointer tilt off on narrow touch screens
  const [tiltEnabled, setTiltEnabled] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const [settings, setSettings] = useState<NarrationSettings>({
    style: 'storytelling',
    tempo: 'normal',
    avoidOnScreenText: true,
    voice: 'Kore',
  });

  const [script, setScript] = useState<NarrationScript | null>(null);
  const [audioMap, setAudioMap] = useState<Record<number, SegmentAudioState>>({});

  // Start collapsed so the wide 3D stage dominates 100% of the screen on load
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DrawerTab>('timeline');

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

  const hasAnyAudio = useMemo(
    () => Object.values(audioMap).some((entry) => entry.status === 'ready'),
    [audioMap]
  );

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
        if (!utter) setPlayingAudioSegmentId(null);
      }
    },
    [audioMap, settings.tempo, stopAnyVoiceoverPlayback]
  );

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
      if (video?.objectUrl) URL.revokeObjectURL(video.objectUrl);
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
      if (!playing) stopAnyVoiceoverPlayback();
    },
    [stopAnyVoiceoverPlayback]
  );

  const handleSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, sec);
      if (videoRef.current) videoRef.current.currentTime = clamped;
      setCurrentTime(clamped);
      lastAutoPlayedSegIdRef.current = null;
      stopAnyVoiceoverPlayback();
    },
    [stopAnyVoiceoverPlayback]
  );

  const openDrawerTab = useCallback((tab: DrawerTab) => {
    setActiveTab(tab);
    setDrawerOpen(true);
  }, []);

  const handleAnalyze = useCallback(async () => {
    if (!video || isAnalyzing) return;

    setErrorText(null);
    setAnalyzeStatusText('Mempersiapkan analisis visual...');
    setIsAnalyzing(true);
    stopAnyVoiceoverPlayback();
    setActiveTab('timeline');
    setDrawerOpen(true);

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
        `Naskah selesai: ${result.segments.length} segmen Bahasa Indonesia.`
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
    setActiveTab('timeline');
    setDrawerOpen(true);
    let successCount = 0;

    try {
      for (let i = 0; i < script.segments.length; i += 1) {
        const seg = script.segments[i];
        setAnalyzeStatusText(
          settings.voice === 'browser_fallback'
            ? `Menyiapkan Browser Speech (${i + 1}/${script.segments.length})...`
            : `Membuat suara segmen ${i + 1}/${script.segments.length}...`
        );
        const ok = await generateAudioForSegment(seg);
        if (ok) successCount += 1;
      }
      setAnalyzeStatusText(
        successCount === script.segments.length
          ? `${successCount} segmen audio siap diputar & diekspor.`
          : `${successCount}/${script.segments.length} segmen berhasil dibuat.`
      );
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
      const total = Math.max(
        prev.total_duration_sec,
        video?.durationSec || 0,
        start + 5
      );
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

  const handleDeleteSegment = useCallback((id: number) => {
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
  }, []);

  const totalDurationSec = Math.max(
    script?.total_duration_sec || 0,
    video?.durationSec || 0
  );
  const effectiveDuration = Math.max(totalDurationSec, 1);
  const progressPct = Math.min(100, (currentTime / effectiveDuration) * 100);

  const handleBottomTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!bottomTimelineRef.current || !video) return;
    const rect = bottomTimelineRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    handleSeek(ratio * effectiveDuration);
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#06080d] text-[#F1F5F9]">
      <OfflineIndicator />

      {/* ULTRA-THIN TOP BAR (safe-area aware for notched phones) */}
      <header className="z-30 flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.09] bg-[#070a10]/95 px-3.5 pt-[env(safe-area-inset-top)] sm:px-5">
        <div className="flex h-11 w-full items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0 truncate"
          >
            Auto Video Narrator
          </button>

          {/* Zone 2: Desktop single-line studio navigation */}
          <nav
            aria-label="Navigasi panel kerja"
            className="hidden items-center gap-5 text-xs font-medium md:flex"
          >
            {(
              [
                {
                  id: 'timeline',
                  label: script ? `Segmen (${script.segments.length})` : 'Segmen',
                },
                { id: 'settings', label: 'Pengaturan' },
                { id: 'export', label: 'Ekspor' },
                { id: 'ffmpeg', label: 'FFmpeg' },
              ] as const
            ).map((item) => {
              const isCurrent = drawerOpen && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    isCurrent ? setDrawerOpen(false) : openDrawerTab(item.id)
                  }
                  className={`relative py-3 transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent ? 'text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {item.label}
                  {isCurrent && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#EA580C]"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: PWA Install + 3D + Drawer + Primary Action */}
          <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
            <PWAInstallButton compact />

            <button
              type="button"
              onClick={() => setTiltEnabled((prev) => !prev)}
              title={tiltEnabled ? 'Nonaktifkan efek 3D tilt' : 'Aktifkan efek 3D tilt'}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors sm:h-7 whitespace-nowrap ${
                tiltEnabled
                  ? 'border-[#EA580C]/45 bg-[#EA580C]/15 text-[#FDBA74]'
                  : 'border-white/10 text-[#94A3B8] hover:text-white'
              }`}
            >
              <Box className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">3D</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-label={drawerOpen ? 'Tutup panel samping' : 'Buka panel samping'}
              className="hidden h-7 w-7 items-center justify-center rounded-md border border-white/10 text-[#CBD5E1] transition-colors hover:bg-white/[0.08] hover:text-white md:inline-flex"
            >
              {drawerOpen ? (
                <PanelRightClose className="h-3.5 w-3.5" />
              ) : (
                <PanelRightOpen className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!video || isAnalyzing || isGeneratingAllAudio}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#EA580C] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C2410C] disabled:cursor-not-allowed disabled:opacity-45 sm:h-7 sm:px-3 whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              <span>{isAnalyzing ? 'Proses' : 'Analisis'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* EXPANSIVE FULL-BLEED 3D CENTER STAGE */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        <StudioStage3D
          isPlaying={isPlaying}
          isAnalyzing={isAnalyzing}
          isSpeaking={playingAudioSegmentId !== null}
          energyBias={progressPct / 100}
          tiltEnabled={tiltEnabled}
        />

        {geminiConfigured === false && (
          <div
            role="alert"
            className="absolute left-1/2 top-3 z-20 max-w-[92vw] -translate-x-1/2 rounded-lg border border-amber-500/40 bg-[#1a1308]/95 px-3 py-2 text-center text-[11px] text-amber-200"
          >
            <span className="font-mono font-semibold">GEMINI_API_KEY</span> belum diatur di server. Fallback Browser Speech tetap tersedia.
          </div>
        )}

        {/* Primary Wide Video Viewport */}
        <div
          className={`relative z-10 flex min-w-0 flex-1 items-center justify-center transition-[padding] duration-300 ${
            drawerOpen ? 'lg:pr-[400px]' : ''
          }`}
        >
          <VideoStage
            videoRef={videoRef}
            fileInputRef={fileInputRef}
            video={video}
            isMuted={isMuted}
            isAnalyzing={isAnalyzing}
            analyzeStatusText={analyzeStatusText}
            activeSegment={activeSegment}
            tiltEnabled={tiltEnabled}
            onFileSelected={handleFileSelected}
            onMetadataLoaded={handleMetadataLoaded}
            onTimeUpdate={setCurrentTime}
            onPlayStateChange={handlePlayStateChange}
            onTogglePlay={handleTogglePlay}
          />
        </div>

        {/* Mobile scrim behind bottom sheet */}
        {drawerOpen && (
          <div
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-30 bg-black/55 lg:hidden"
          />
        )}

        {/* Responsive Drawer: Native Bottom Sheet on Phone (< lg), Slim Right Panel on Desktop (lg+) */}
        <aside
          aria-label="Panel kerja narasi"
          className={`fixed z-40 flex flex-col border-white/[0.12] bg-[#0a0e16]/96 transition-transform duration-300 ease-out inset-x-0 bottom-0 max-h-[78dvh] rounded-t-2xl border-t lg:inset-x-auto lg:bottom-[58px] lg:right-0 lg:top-11 lg:w-[400px] lg:max-h-none lg:rounded-none lg:border-l lg:border-t-0 ${
            drawerOpen
              ? 'translate-y-0 lg:translate-x-0'
              : 'translate-y-full lg:translate-y-0 lg:translate-x-full pointer-events-none'
          }`}
        >
          {/* Mobile drag handle indicator */}
          <div
            onClick={() => setDrawerOpen(false)}
            className="flex shrink-0 cursor-pointer justify-center pt-2.5 pb-1 lg:hidden"
          >
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </div>

          {/* Drawer Tab Bar */}
          <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-2">
            <div className="flex items-center overflow-x-auto">
              {(
                [
                  {
                    id: 'timeline',
                    label: script
                      ? `Segmen (${script.segments.length})`
                      : 'Segmen',
                  },
                  { id: 'settings', label: 'Pengaturan' },
                  { id: 'export', label: 'Ekspor' },
                  { id: 'ffmpeg', label: 'FFmpeg' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[40px] px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'text-white'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2.5 bottom-0 h-[2px] bg-[#EA580C]"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Tutup panel"
              className="mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/[0.08] hover:text-white lg:h-7 lg:w-7"
            >
              <X className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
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
                onSeek={(sec) => {
                  handleSeek(sec);
                  if (window.innerWidth < 1024) setDrawerOpen(false);
                }}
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

            {activeTab === 'settings' && (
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
            )}

            {activeTab === 'export' && (
              <ExportPanel script={script} audioMap={audioMap} />
            )}

            {activeTab === 'ffmpeg' && (
              <FFmpegPanel defaultVideoFileName={video?.name} />
            )}
          </div>
        </aside>
      </main>

      {/* ULTRA-THIN BOTTOM TRANSPORT & MOBILE THUMB BAR (safe-area aware) */}
      <footer className="z-30 flex shrink-0 flex-col border-t border-white/[0.09] bg-[#070a10]/96 pb-[env(safe-area-inset-bottom)]">
        {/* Edge-to-edge clickable segment timeline scrubber */}
        <div
          ref={bottomTimelineRef}
          onClick={handleBottomTimelineClick}
          role="slider"
          tabIndex={0}
          aria-label="Timeline pemutaran video dan segmen narasi"
          aria-valuemin={0}
          aria-valuemax={Number(effectiveDuration.toFixed(1))}
          aria-valuenow={Number(currentTime.toFixed(1))}
          onKeyDown={(e) => {
            if (!video) return;
            if (e.key === 'ArrowRight')
              handleSeek(Math.min(effectiveDuration, currentTime + 2));
            if (e.key === 'ArrowLeft') handleSeek(Math.max(0, currentTime - 2));
          }}
          className="group relative h-3 w-full cursor-pointer bg-[#0e131d] transition-[height] duration-150 hover:h-3.5 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#EA580C] sm:h-2.5"
        >
          {script?.segments.map((seg, idx) => {
            const left = (seg.start_sec / effectiveDuration) * 100;
            const width = Math.max(
              0.8,
              ((seg.end_sec - seg.start_sec) / effectiveDuration) * 100
            );
            const isActive = activeSegment?.id === seg.id;
            return (
              <div
                key={seg.id}
                title={`Segmen ${seg.id} (${formatTime(seg.start_sec)}–${formatTime(seg.end_sec)}): ${seg.visual_summary}`}
                style={{ left: `${left}%`, width: `${width}%` }}
                className={`absolute inset-y-0 border-r border-[#070a10] transition-colors ${
                  isActive
                    ? 'bg-[#EA580C]'
                    : idx % 2 === 0
                      ? 'bg-[#334155]'
                      : 'bg-[#253042]'
                }`}
              />
            );
          })}

          {!script && (
            <div
              style={{ width: `${progressPct}%` }}
              className="absolute inset-y-0 left-0 bg-[#EA580C]/80"
            />
          )}

          <div
            style={{ left: `${progressPct}%` }}
            className="pointer-events-none absolute inset-y-0 w-[2px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(249,115,22,0.9)]"
          />
        </div>

        {/* Transport Control Strip */}
        <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-5">
          {/* Left: Play + Skip + Timecode */}
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!video}
              aria-label={isPlaying ? 'Jeda video' : 'Putar video'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-[#EA580C] text-white transition-colors hover:bg-[#C2410C] disabled:opacity-35 sm:h-8 sm:w-8"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] sm:h-3.5 sm:w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSeek(Math.max(0, currentTime - 5))}
              disabled={!video}
              aria-label="Mundur 5 detik"
              className="hidden h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-35 sm:inline-flex"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                handleSeek(Math.min(effectiveDuration, currentTime + 5))
              }
              disabled={!video}
              aria-label="Maju 5 detik"
              className="hidden h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white disabled:opacity-35 sm:inline-flex"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>

            <div className="ml-1.5 font-mono text-[11px] text-white tabular-nums whitespace-nowrap sm:ml-2 sm:text-xs">
              <span>{formatTime(currentTime)}</span>
              <span className="mx-1 text-[#475569]">/</span>
              <span className="text-[#94A3B8]">
                {formatTime(totalDurationSec)}
              </span>
            </div>
          </div>

          {/* Center: Desktop compact status */}
          <div className="hidden items-center gap-2 text-[11px] text-[#94A3B8] lg:flex min-w-0">
            <span className="truncate">
              {analyzeStatusText
                ? analyzeStatusText
                : `${settings.style === 'edukasi' ? 'Edukasi' : settings.style === 'review' ? 'Review' : settings.style === 'sinematik' ? 'Sinematik' : 'Storytelling'} · ${settings.tempo === 'santai' ? 'Santai' : settings.tempo === 'cepat' ? 'Cepat' : 'Normal'} · ${settings.voice === 'browser_fallback' ? 'Browser Speech' : settings.voice}`}
            </span>
          </div>

          {/* Right: Quick Controls + Mobile Drawer Thumb Triggers */}
          <div className="flex items-center gap-1 shrink-0 sm:gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={video ? 'Ganti video' : 'Unggah video'}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.07] hover:text-white sm:h-8 whitespace-nowrap"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{video ? 'Ganti' : 'Unggah'}</span>
            </button>

            {script && (
              <button
                type="button"
                onClick={handleGenerateAllAudio}
                disabled={isAnalyzing || isGeneratingAllAudio}
                aria-label="Generate semua suara"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#EA580C]/45 bg-[#EA580C]/15 px-2.5 text-[11px] font-medium text-[#FDBA74] transition-colors hover:bg-[#EA580C]/25 disabled:opacity-45 sm:h-8 whitespace-nowrap"
              >
                {isGeneratingAllAudio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">Generate Suara</span>
              </button>
            )}

            {hasAnyAudio && (
              <button
                type="button"
                onClick={() => {
                  setSyncVoiceover((prev) => {
                    const next = !prev;
                    if (!next) stopAnyVoiceoverPlayback();
                    return next;
                  });
                }}
                aria-label={syncVoiceover ? 'Bisukan voiceover' : 'Aktifkan voiceover'}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors sm:h-8 sm:w-8 ${
                  syncVoiceover
                    ? 'border-[#EA580C]/45 bg-[#EA580C]/15 text-[#FDBA74]'
                    : 'border-white/10 text-[#94A3B8] hover:text-white'
                }`}
              >
                <Headphones className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              aria-label={
                isMuted ? 'Nyalakan audio asli video' : 'Bisukan audio asli video'
              }
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/10 text-[#CBD5E1] transition-colors hover:bg-white/[0.07] hover:text-white sm:h-8 sm:w-8"
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openDrawerTab('settings')}
              aria-label="Pengaturan gaya narasi"
              className="hidden h-8 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.07] hover:text-white md:inline-flex whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Gaya</span>
            </button>
          </div>
        </div>

        {/* Mobile-only compact thumb tab strip (one-hand reach for all studio tools) */}
        <nav
          aria-label="Menu studio HP"
          className="grid grid-cols-4 border-t border-white/[0.07] md:hidden"
        >
          {(
            [
              { id: 'timeline', label: 'Segmen', icon: ListMusic },
              { id: 'settings', label: 'Gaya', icon: SlidersHorizontal },
              { id: 'export', label: 'Ekspor', icon: Download },
              { id: 'ffmpeg', label: 'FFmpeg', icon: Terminal },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = drawerOpen && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  active ? setDrawerOpen(false) : openDrawerTab(id)
                }
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#F97316]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </footer>
    </div>
  );
}
