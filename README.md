# Auto Video Narrator

Aplikasi web berbasis React, TypeScript, Vite, dan Express untuk menganalisis video mentah (misalnya hasil render Google Colab) secara visual menggunakan Gemini API, menyusun narasi ber-timestamp dalam Bahasa Indonesia, menghasilkan audio voiceover (TTS), serta menyiapkan perintah FFmpeg lokal.

## Fitur Utama

- **Upload & Preview Video**: Mendukung drag-and-drop MP4/WebM/MOV dengan tampilan durasi, resolusi, subtitle overlay aktif, dan timeline segmen yang bisa diklik untuk melompat ke detik tertentu.
- **Pengaturan Narasi Ringkas**: Pilih gaya (*Storytelling*, *Edukasi / Tutorial*, *Review Singkat*, *Sinematik*), tempo bicara (*Santai*, *Normal*, *Cepat*), opsi menghindari pengulangan teks di layar, dan pilihan suara Gemini TTS atau fallback *Browser Speech*.
- **Analisis Otomatis (Structured JSON)**: Menggunakan `@google/genai` di backend (`gemini-helium`, otomatis memakai Gemini File API untuk video > 14 MB) untuk mengembalikan JSON ketat `{ title, total_duration_sec, language, segments[] }`.
- **Voiceover & Ekspor**: Generate suara per segmen maupun seluruh segmen menggunakan Gemini TTS (`gemini-3.8-flash-lite-tts`, output WAV 24 kHz) dengan fallback Web Speech API. Unduh `script.json`, `narration.srt`, dan gabungan `voiceover.wav` yang tersinkron dengan timestamp.
- **Export Video (FFmpeg)**: Pembuat perintah FFmpeg siap pakai (Bash & PowerShell) lengkap dengan *audio ducking* otomatis (`sidechaincompress`) dan opsi soft-sub/burn subtitle.

## Instalasi & Menjalankan Secara Lokal

1. **Install dependensi**
   ```bash
   npm install
   ```

2. **Siapkan environment variable**
   Salin `.env.example` menjadi `.env` lalu isi `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="isi_kunci_api_gemini_anda"
   ```
   > **Keamanan:** `GEMINI_API_KEY` hanya dibaca di sisi server (`server.ts`) dan tidak pernah dikirim ke browser atau disertakan ke repositori GitHub. Jangan menambahkan file `.env` ke Git.

3. **Jalankan server pengembangan**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

4. **Build produksi**
   ```bash
   npm run build
   npm start
   ```

## Deploy Gratis dari GitHub & Pasang di HP

Aplikasi ini sudah dilengkapi dukungan **PWA (Progressive Web App)** dan backend **Cloudflare Pages Functions** (`/functions/api/*`) sehingga **100% gratis tanpa kartu kredit**!

### Opsi 1: Cloudflare Pages (Rekomendasi — Gratis Tanpa Kartu Kredit)
1. Sinkronkan proyek ini ke repositori **GitHub** Anda.
2. Buka **dash.cloudflare.com** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**, lalu pilih repositori GitHub Anda.
3. Isi pengaturan build:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Setelah dibuat, buka **Settings → Variables and Secrets** → tambahkan **Secret** bernama `GEMINI_API_KEY` (isi kunci Gemini API Anda), lalu jalankan *Redeploy*.
5. Buka URL `https://...pages.dev` di **Chrome (Android)** atau **Safari (iPhone)**, lalu ketuk **Pasang** / **Tambahkan ke Layar Utama**.
   - *Catatan:* Di Cloudflare Pages gratis, batas ukuran unggahan video adalah **18 MB** (kompres/potong klip terlebih dahulu di HP jika lebih besar).

### Opsi 2: Render / Node.js (`server.ts`, mendukung video hingga 200 MB)
1. Gunakan `render.yaml` yang sudah tersedia (**New → Blueprint** di `render.com`).
2. Tambahkan `GEMINI_API_KEY` pada **Environment Variables**.

## Struktur Folder

```text
├── server.ts                      # Express backend (proxy Gemini File API, analisis JSON & TTS)
├── src/
│   ├── App.tsx                    # Shell utama studio & sinkronisasi video/voiceover
│   ├── main.tsx                   # Entry point React
│   ├── index.css                  # Konfigurasi Tailwind CSS v4 & tipografi
│   ├── types/
│   │   └── narrator.ts            # Tipe data ketat & opsi narasi/suara
│   ├── services/
│   │   └── geminiNarrator.ts      # Modul klien untuk endpoint /api/analyze & /api/tts
│   ├── utils/
│   │   ├── formatters.ts          # Format timestamp, SRT, kalkulator tempo & perintah FFmpeg
│   │   └── audioExport.ts         # Penggabung master WAV (Web Audio) & Web Speech fallback
│   └── components/
│       ├── VideoStage.tsx         # Upload dropzone, pemutar video & timeline visual
│       ├── SettingsPanel.tsx      # Gaya, tempo, suara TTS & tombol aksi utama
│       ├── SegmentTimeline.tsx    # Daftar segmen editable & kontrol audio per segmen
│       ├── ExportPanel.tsx        # Unduh script.json, narration.srt & voiceover.wav
│       └── FFmpegPanel.tsx        # Generator perintah FFmpeg lokal dengan ducking
├── .env.example                   # Contoh variabel environment (tanpa secret)
├── .gitignore                     # Pengecualian file rahasia, media & build
└── package.json
```

## Batasan Browser vs FFmpeg Lokal

- **Penggabungan audio WAV** dilakukan langsung di browser melalui Web Audio API sehingga ringan dan instan untuk durasi video pendek hingga menengah.
- **Penggabungan akhir video + audio + subtitle (muxing)** direkomendasikan memakai **FFmpeg lokal** menggunakan perintah di tab *FFmpeg*, karena browser memiliki batas memori RAM serta keterbatasan kecepatan *encoding* H.264/AAC untuk video beresolusi tinggi (1080p/4K).
- **Fallback Web Speech**: Pilihan *Browser Speech* cocok untuk pratinjau cepat tanpa kuota TTS API, namun tidak menghasilkan file audio WAV yang dapat diunduh.
