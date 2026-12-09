import { useLocale } from '../i18n/LocaleProvider';
import type { Route } from './+types/library.$book';

export function loader({ params }: Route.LoaderArgs) {
  if (params.book !== 'atlas' && params.book !== 'luna') throw new Response(null, { status: 404 });
  return { book: params.book };
}

export default function Book({ loaderData }: Route.ComponentProps) {
  const { t } = useLocale();
  return <h2 className="rounded-sm border border-[var(--border)] p-5 font-semibold">{t('library.book', { book: loaderData.book })}</h2>;
}
