import { useState } from 'react';
import { useLocale } from '../i18n/LocaleProvider';
import type { Route } from './+types/client';

export function clientLoader() {
  return { openedAt: new Date(window.performance.timeOrigin).toISOString() };
}
clientLoader.hydrate = true as const;

export function HydrateFallback() {
  const { t } = useLocale();
  return <p role="status">{t('client.loading')}</p>;
}

export default function ClientPage({ loaderData }: Route.ComponentProps) {
  const { t } = useLocale();
  const [count, setCount] = useState(0);
  return (
    <section className="space-y-5 border-t-2 border-[var(--ink)] pt-5">
      <h1 className="text-2xl font-semibold">{t('client.title')}</h1>
      <p className="max-w-2xl text-sm text-[var(--ink-secondary)]">{t('client.intro')}</p>
      <p>{t('client.opened')} <time className="font-mono">{loaderData.openedAt}</time></p>
      <button className="rounded-sm border px-3 py-2" type="button" onClick={() => setCount(value => value + 1)}>{t('client.increment')}</button>
      <output className="block font-mono" aria-live="polite">{t('client.count', { count })}</output>
    </section>
  );
}
