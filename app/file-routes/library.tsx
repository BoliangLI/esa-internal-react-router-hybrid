import { NavLink, Outlet } from 'react-router';
import { useLocale } from '../i18n/LocaleProvider';

export default function LibraryLayout() {
  const { t } = useLocale();
  return (
    <section className="space-y-6 border-t-2 border-[var(--ink)] pt-5">
      <h1 className="text-2xl font-semibold">{t('library.title')}</h1>
      <p className="max-w-2xl text-sm text-[var(--ink-secondary)]">{t('library.intro')}</p>
      <nav aria-label={t('library.entries')} className="flex gap-4 underline">
        <NavLink to="/library/atlas">Atlas</NavLink>
        <NavLink to="/library/luna">Luna</NavLink>
      </nav>
      <Outlet />
    </section>
  );
}
