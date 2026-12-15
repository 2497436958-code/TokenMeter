import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useI18n } from '../i18n.js';

type OverrideScheme = 'light' | 'dark' | null;

function getStoredOverride(): OverrideScheme {
  try {
    const v = localStorage.getItem('color-scheme');
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyMetaScheme(override: OverrideScheme): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', override ?? 'light dark');
  }
}

export function ThemeToggle() {
  const { m } = useI18n();
  const [override, setOverride] = useState<OverrideScheme>(() => getStoredOverride());
  const [systemScheme, setSystemScheme] = useState<'light' | 'dark'>(() => getSystemScheme());

  const renderedScheme = override ?? systemScheme;

  useEffect(() => {
    applyMetaScheme(override);
  }, [override]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMqChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? 'dark' : 'light');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null;
        setOverride(next);
        applyMetaScheme(next);
      }
    };
    mq.addEventListener('change', onMqChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMqChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleToggle = () => {
    const target: 'light' | 'dark' = renderedScheme === 'dark' ? 'light' : 'dark';
    const currentSystem = getSystemScheme();
    const nextOverride: OverrideScheme = target === currentSystem ? null : target;

    try {
      if (nextOverride) {
        localStorage.setItem('color-scheme', nextOverride);
      } else {
        localStorage.removeItem('color-scheme');
      }
    } catch {
      // Ignore storage failures while still applying the scheme in-memory
    }

    setOverride(nextOverride);
    applyMetaScheme(nextOverride);
  };

  const label = renderedScheme === 'dark' ? m.theme.toLight : m.theme.toDark;

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="btn-secondary text-xs !px-2.5"
      title={label}
      aria-label={label}
    >
      {renderedScheme === 'dark' ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} aria-hidden="true" />
      )}
      <span className="hidden xl:inline">
        {renderedScheme === 'dark' ? m.theme.lightShort : m.theme.darkShort}
      </span>
    </button>
  );
}
