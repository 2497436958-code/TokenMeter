import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

export const MOTION = {
  fast: 0.2,
  base: 0.36,
  slow: 0.5,
  easeOut: 'power3.out',
  easeSnappy: 'power2.out',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smoothly rolls a numeric telemetry readout to its latest target value via GSAP,
 * honoring `prefers-reduced-motion: reduce` and cleaning up active tweens on unmount.
 */
export function useAnimatedValue(
  target: number,
  formatter: (n: number) => string,
  duration = 0.48,
): string {
  const safeTarget = Number.isFinite(target) ? target : 0;
  const valueObjRef = useRef({ val: safeTarget });
  const formatterRef = useRef(formatter);
  formatterRef.current = formatter;

  const [display, setDisplay] = useState<string>(() => formatter(safeTarget));

  useEffect(() => {
    if (prefersReducedMotion()) {
      valueObjRef.current.val = safeTarget;
      setDisplay(formatterRef.current(safeTarget));
      return;
    }

    const tween = gsap.to(valueObjRef.current, {
      val: safeTarget,
      duration,
      ease: MOTION.easeSnappy,
      overwrite: 'auto',
      onUpdate: () => {
        setDisplay(formatterRef.current(valueObjRef.current.val));
      },
      onComplete: () => {
        valueObjRef.current.val = safeTarget;
        setDisplay(formatterRef.current(safeTarget));
      },
    });

    return () => {
      tween.kill();
    };
  }, [safeTarget, duration]);

  return display;
}

export { gsap, useGSAP };
