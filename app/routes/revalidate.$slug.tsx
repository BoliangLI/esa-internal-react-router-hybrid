import { randomUUID } from 'node:crypto';
import { Link, data, useLoaderData } from 'react-router';
import type { HeadersFunction, LoaderFunctionArgs } from 'react-router';
import { ElapsedClock } from '../components/ElapsedClock';
import { IsrHeadersInspector } from '../components/IsrHeadersInspector';

const SLUG_TAGS: Record<string, string[]> = {
  alpha: ['rev-shared', 'rev-group-a', 'rev-item-alpha', 'rev-qs'],
  beta: ['rev-shared', 'rev-group-b', 'rev-item-beta'],
  control: ['rev-control'],
};

interface SlugLoaderData {
  slug: string;
  generatedAt: string;
  generationId: string;
  queryString: string;
  tags: string[];
}

export async function loader({ params, request }: LoaderFunctionArgs) {
  const slug = params.slug || 'alpha';
  const tags = SLUG_TAGS[slug];
  if (!tags) {
    throw new Response(`Unknown revalidate node: ${slug}`, { status: 404 });
  }

  const url = new URL(request.url);
  const queryString = [...url.searchParams.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join('&');

  return data<SlugLoaderData>(
    {
      slug,
      generatedAt: new Date().toISOString(),
      generationId: randomUUID().slice(0, 8),
      queryString,
      tags,
    },
    {
      headers: {
        'CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
        'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=120',
        'Cache-Tag': tags.join(', '),
      },
    }
  );
}

export const headers: HeadersFunction = ({ loaderHeaders }) => loaderHeaders;

export default function RevalidateSlugPage() {
  const loaderData = useLoaderData<SlugLoaderData>();

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-2 rounded-sm border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-mono text-xs">
        <Link to="/revalidate" className="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
          /revalidate (Hub)
        </Link>
        <Link to="/revalidate/alpha" className="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
          /revalidate/alpha
        </Link>
        <Link to="/revalidate/beta" className="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
          /revalidate/beta
        </Link>
        <Link to="/revalidate/control" className="rounded-xs border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[var(--ink)] no-underline hover:border-[var(--accent)]">
          /revalidate/control
        </Link>
      </nav>

      <header className="border-t-2 border-[var(--ink)] pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xs border border-orange-200 bg-orange-50 px-2 py-0.5 font-mono text-[11px] font-medium text-orange-800">
            ISR · 60s TTL · Detail Node ({loaderData.slug})
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            tags: {loaderData.tags.join(', ')}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Revalidate Topology Node: /revalidate/{loaderData.slug}
        </h1>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-3"
        data-isr-generated-at={loaderData.generatedAt}
        data-isr-generation-id={loaderData.generationId}
        data-isr-query={loaderData.queryString}
      >
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Generation ID
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">
            {loaderData.generationId}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
            {loaderData.generatedAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            QueryString
          </div>
          <div className="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
            {loaderData.queryString || '(none)'}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            Cache-Tag
          </div>
          <div className="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
            {loaderData.tags.join(', ')}
          </div>
        </div>
      </section>

      <ElapsedClock
        generatedAt={loaderData.generatedAt}
        generationId={loaderData.generationId}
        headingKey="isr.windowTitle"
        elapsedLabelKey="isr.elapsedAge"
        stateLabelKey="isr.cacheState"
        ttlSeconds={60}
      />

      <IsrHeadersInspector />
    </div>
  );
}
