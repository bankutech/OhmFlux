import { useEffect, useRef, useState } from 'react';
import { useMotionPreference } from './useMotionPreference';

export function useScrollReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const { motionEnabled } = useMotionPreference();
  const [visible, setVisible] = useState(() => !motionEnabled);

  useEffect(() => {
    if (!motionEnabled) {
      setVisible(true);
      return;
    }
    const el = ref.current;
    if (!el || visible) return;
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            obs.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [motionEnabled, visible]);

  return { ref, visible };
}
