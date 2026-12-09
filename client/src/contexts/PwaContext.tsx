import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { toast } from 'sonner';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

interface PwaContextValue {
  isStandalone: boolean;
  canPromptInstall: boolean;
  isIos: boolean;
  isAndroid: boolean;
  isBannerDismissed: boolean;
  installSheetOpen: boolean;
  setInstallSheetOpen: (open: boolean) => void;
  dismissBanner: () => void;
  triggerInstall: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);
const DISMISS_KEY = 'fitledger-pwa-banner-dismissed';

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const displayStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone =
    'standalone' in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(displayStandalone || iosStandalone);
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(checkStandalone);
  const [installSheetOpen, setInstallSheetOpen] = useState(false);
  const [isBannerDismissed, setIsBannerDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage?.getItem?.(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const { isIos, isAndroid } = useMemo(() => {
    if (typeof navigator === 'undefined') return { isIos: false, isAndroid: false };
    const ua = navigator.userAgent.toLowerCase();
    return {
      isIos: /iphone|ipad|ipod/.test(ua),
      isAndroid: /android/.test(ua),
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setInstallSheetOpen(false);
      toast.success('GymPulse app installed on your device');
    };

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayChange = () => setIsStandalone(checkStandalone());

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mq?.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mq?.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setIsBannerDismissed(true);
    try {
      window.sessionStorage?.setItem?.(DISMISS_KEY, '1');
    } catch {
      // ignore storage failure
    }
  }, []);

  const triggerInstall = useCallback(async () => {
    if (isStandalone) {
      toast.info('GymPulse is already installed on this device');
      return;
    }

    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPrompt(null);
          setInstallSheetOpen(false);
        }
        return;
      } catch {
        // Fall through to guided sheet if native prompt fails
      }
    }

    setInstallSheetOpen(true);
  }, [deferredPrompt, isStandalone]);

  return (
    <PwaContext.Provider
      value={{
        isStandalone,
        canPromptInstall: Boolean(deferredPrompt),
        isIos,
        isAndroid,
        isBannerDismissed,
        installSheetOpen,
        setInstallSheetOpen,
        dismissBanner,
        triggerInstall,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}

export function usePwa() {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    return {
      isStandalone: false,
      canPromptInstall: false,
      isIos: false,
      isAndroid: false,
      isBannerDismissed: false,
      installSheetOpen: false,
      setInstallSheetOpen: () => undefined,
      dismissBanner: () => undefined,
      triggerInstall: async () => undefined,
    };
  }
  return ctx;
}
