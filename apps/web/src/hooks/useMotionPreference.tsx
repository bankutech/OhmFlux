import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type MotionMode = 'auto' | 'static';

interface MotionContextValue {
  mode: MotionMode;
  motionEnabled: boolean;
  systemReduced: boolean;
  setMode: (mode: MotionMode) => void;
  toggleMode: () => void;
}

const STORAGE_KEY = 'ohmflux-motion-preference';

function readStoredPreference(): MotionMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'auto' || val === 'static' ? val : null;
  } catch {
    return null;
  }
}

function readSystemReduced(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const MotionContext = createContext<MotionContextValue>({
  mode: 'auto',
  motionEnabled: true,
  systemReduced: false,
  setMode: () => {},
  toggleMode: () => {},
});

export function MotionProvider({ children }: { children: ReactNode }) {
  const [systemReduced, setSystemReduced] = useState<boolean>(readSystemReduced);
  const [userPref, setUserPref] = useState<MotionMode | null>(readStoredPreference);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    setSystemReduced(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const mode: MotionMode = userPref ?? (systemReduced ? 'static' : 'auto');
  const motionEnabled = mode === 'auto';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.motion = mode;
  }, [mode]);

  const setMode = useCallback((next: MotionMode) => {
    setUserPref(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // storage unavailable
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(motionEnabled ? 'static' : 'auto');
  }, [motionEnabled, setMode]);

  return (
    <MotionContext.Provider value={{ mode, motionEnabled, systemReduced, setMode, toggleMode }}>
      {children}
    </MotionContext.Provider>
  );
}

export function useMotionPreference() {
  return useContext(MotionContext);
}
