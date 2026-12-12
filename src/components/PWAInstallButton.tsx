import { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-400/60 bg-[#132238] px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-[#19304F] whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#24334D] bg-[#131B2E] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-sky-400/60 whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#060911]/85 p-4"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#263856] bg-[#131B2E] p-6">
              <h3 className="font-display text-lg font-bold text-slate-100">
                Install on iPhone or iPad
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Scroll down and choose <strong>Add to Home Screen</strong> to play
                offline in full-screen arcade mode.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-lg bg-sky-400 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-[#1B1710] px-3 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
      <span>Offline Mode — Progress saved locally</span>
    </div>
  );
}
