import { Languages } from 'lucide-react';
import { useI18n } from '../i18n.js';

export function LanguageToggle() {
  const { locale, toggleLocale, m } = useI18n();
  const title = locale === 'zh' ? m.language.switchToEn : m.language.switchToZh;

  return (
    <button
      type="button"
      onClick={toggleLocale}
      className="btn-secondary text-xs !px-2.5"
      title={title}
      aria-label={title}
    >
      <Languages className="h-4 w-4" style={{ color: 'var(--text-secondary)' }} aria-hidden="true" />
      <span className="font-mono-num font-semibold">{m.language.buttonText}</span>
    </button>
  );
}
