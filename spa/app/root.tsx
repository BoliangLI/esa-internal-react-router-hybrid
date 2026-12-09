import { Outlet } from 'react-router';
import { SiteHeader } from '../../app/components/SiteHeader';
import { LocaleProvider } from '../../app/i18n/LocaleProvider';
import { HydrateFallback as Loading } from '../../app/routes/client';
export { Layout } from '../../app/root';

export function HydrateFallback() {
  return <LocaleProvider><Loading /></LocaleProvider>;
}

export default function App() {
  return (
    <LocaleProvider>
      <SiteHeader items={[{ href: '/', labelKey: 'nav.overview' }, { href: '/client', labelKey: 'client.title' }]} />
      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8"><Outlet /></main>
    </LocaleProvider>
  );
}
