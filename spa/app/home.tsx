import { Link } from 'react-router';
import { useLocale } from '../../app/i18n/LocaleProvider';

export default function SpaHome() {
  const { t } = useLocale();
  return (
    <section className="space-y-5 border-t-2 border-[var(--ink)] pt-5">
      <h1 className="text-2xl font-semibold">{t('spa.title')}</h1>
      <p className="max-w-2xl text-sm text-[var(--ink-secondary)]">{t('spa.description')}</p>
      <Link className="underline" to="/client">{t('spa.open')}</Link>
    </section>
  );
}
