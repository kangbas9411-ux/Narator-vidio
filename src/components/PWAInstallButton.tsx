import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#161e2c] font-medium text-white transition-colors hover:bg-[#1f2a3d] whitespace-nowrap shrink-0 ${
          compact ? 'h-7 px-2 text-[11px]' : 'h-10 w-full px-3.5 text-xs'
        }`}
      >
        <Download className="h-3.5 w-3.5 text-[#F97316]" />
        <span>{compact ? 'Pasang' : 'Pasang di Layar Utama HP'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#161e2c] font-medium text-white transition-colors hover:bg-[#1f2a3d] whitespace-nowrap shrink-0 ${
            compact ? 'h-7 px-2 text-[11px]' : 'h-10 w-full px-3.5 text-xs'
          }`}
        >
          <Share className="h-3.5 w-3.5 text-[#F97316]" />
          <span>{compact ? 'Pasang' : 'Cara Pasang di iPhone'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 sm:items-center">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0c111a] p-5 text-left shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-white">
                  Pasang di iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#CBD5E1]">
                <li>
                  1. Ketuk tombol <span className="font-semibold text-white">Bagikan (Share)</span> pada bilah bawah Safari.
                </li>
                <li>
                  2. Gulir ke bawah lalu pilih <span className="font-semibold text-white">Tambahkan ke Layar Utama</span>.
                </li>
                <li>
                  3. Ketuk <span className="font-semibold text-white">Tambah</span> agar aplikasi terbuka layar penuh seperti aplikasi asli.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-10 w-full rounded-lg bg-[#EA580C] text-xs font-semibold text-white transition-colors hover:bg-[#C2410C]"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
