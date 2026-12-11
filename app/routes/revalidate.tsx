import { randomUUID } from 'node:crypto';
import { useCallback, useState } from 'react';
import { Link, data } from 'react-router';
import { ElapsedClock } from '../components/ElapsedClock';
import { IsrHeadersInspector } from '../components/IsrHeadersInspector';
import { useLocale } from '../i18n/LocaleProvider';
import type { Route } from './+types/revalidate';

const REVALIDATE_SECONDS = 60;
const STALE_WINDOW_SECONDS = 120;
const HUB_TAGS = 'revalidate-demo, rev-shared, rev-hub';

const ISR_HEADERS = {
  'CDN-Cache-Control': `public, max-age=${REVALIDATE_SECONDS}, stale-while-revalidate=${STALE_WINDOW_SECONDS}`,
  'Cache-Control': `public, max-age=0, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=${STALE_WINDOW_SECONDS}`,
  'Cache-Tag': HUB_TAGS,
};

export function meta() {
  return [{ title: 'Revalidate · Complex Multi-Node ISR Matrix (React Router)' }];
}

export async function loader() {
  return data(
    {
      generatedAt: new Date().toISOString(),
      generationId: randomUUID().slice(0, 8),
      ttlSeconds: REVALIDATE_SECONDS,
      swrSeconds: STALE_WINDOW_SECONDS,
      tag: HUB_TAGS,
    },
    { headers: ISR_HEADERS }
  );
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

interface ActionRecord {
  id: number;
  label: string;
  endpoint: string;
  status: number;
  ok: boolean;
  latencyMs: number;
  at: string;
  payload: unknown;
}

interface MatrixNodeDef {
  id: string;
  label: string;
  url: string;
  kind: 'html' | 'json';
  tags: string;
}

interface MatrixSnapshot {
  status: number;
  generationId: string | null;
  cacheStatus: string | null;
  age: string | null;
  changed: boolean | null;
}

const MATRIX_NODES: MatrixNodeDef[] = [
  { id: 'hub', label: 'Hub Page', url: '/revalidate', kind: 'html', tags: HUB_TAGS },
  { id: 'alpha', label: 'Detail Alpha', url: '/revalidate/alpha', kind: 'html', tags: 'rev-shared, rev-group-a, rev-item-alpha, rev-qs' },
  { id: 'alpha-qs1', label: 'Alpha (?tab=summary)', url: '/revalidate/alpha?tab=summary&v=1', kind: 'html', tags: 'rev-shared, rev-group-a, rev-item-alpha, rev-qs' },
  { id: 'alpha-qs2', label: 'Alpha (?tab=detail)', url: '/revalidate/alpha?tab=detail&v=2', kind: 'html', tags: 'rev-shared, rev-group-a, rev-item-alpha, rev-qs' },
  { id: 'beta', label: 'Detail Beta', url: '/revalidate/beta', kind: 'html', tags: 'rev-shared, rev-group-b, rev-item-beta' },
  { id: 'control', label: 'Control Page', url: '/revalidate/control', kind: 'html', tags: 'rev-control (isolated)' },
  { id: 'feed-catalog', label: 'Feed Catalog', url: '/api/revalidate-feed/catalog', kind: 'json', tags: 'rev-shared, rev-group-a, rev-data' },
  { id: 'feed-pricing', label: 'Feed Pricing', url: '/api/revalidate-feed/pricing', kind: 'json', tags: 'rev-shared, rev-group-b, rev-data' },
  { id: 'feed-qs-cn', label: 'Feed Query (cn)', url: '/api/revalidate-feed/query?region=cn&v=1', kind: 'json', tags: 'rev-shared, rev-qs, rev-data' },
  { id: 'feed-qs-us', label: 'Feed Query (us)', url: '/api/revalidate-feed/query?region=us&v=2', kind: 'json', tags: 'rev-shared, rev-qs, rev-data' },
  { id: 'feed-control', label: 'Feed Control', url: '/api/revalidate-feed/control', kind: 'json', tags: 'rev-control (isolated)' },
];

export default function RevalidatePage({ loaderData }: Route.ComponentProps) {
  const { locale } = useLocale();
  const isZh = locale === 'zh';

  const [token, setToken] = useState('local-purge-token');
  const [autoProbe, setAutoProbe] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [matrixProbing, setMatrixProbing] = useState(false);
  const [matrix, setMatrix] = useState<Record<string, MatrixSnapshot>>({});
  const [logs, setLogs] = useState<ActionRecord[]>([]);

  const latest = logs[0] ?? null;

  const probeAllNodes = useCallback(async () => {
    setMatrixProbing(true);
    try {
      const entries = await Promise.all(
        MATRIX_NODES.map(async (node) => {
          const res = await fetch(node.url, {
            method: 'GET',
            cache: 'no-store',
            credentials: 'same-origin',
          });
          const text = await res.text();
          let generationId: string | null = null;
          if (node.kind === 'json') {
            try {
              const parsed = JSON.parse(text) as { generationId?: string };
              generationId = parsed.generationId ?? null;
            } catch {
              // ignore
            }
          } else {
            generationId = text.match(/data-isr-generation-id="([^"]+)"/)?.[1] ?? null;
          }
          const cacheStatus =
            [res.headers.get('x-site-cache-status'), res.headers.get('x-esa-cache')]
              .filter(Boolean)
              .join(' / ') || null;
          return [
            node.id,
            { status: res.status, generationId, cacheStatus, age: res.headers.get('age') },
          ] as const;
        })
      );
      setMatrix((prev) => {
        const next: Record<string, MatrixSnapshot> = {};
        for (const [id, snap] of entries) {
          const old = prev[id];
          const changed =
            old && old.generationId && snap.generationId
              ? old.generationId !== snap.generationId
              : null;
          next[id] = { ...snap, changed };
        }
        return next;
      });
    } finally {
      setMatrixProbing(false);
    }
  }, []);

  async function triggerRevalidate(
    key: string,
    label: string,
    endpoint: string,
    body: Record<string, unknown>,
    extraHeaders: Record<string, string> = {}
  ) {
    setBusyKey(key);
    const start = performance.now();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...extraHeaders,
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      let payload: unknown = text;
      try {
        payload = JSON.parse(text);
      } catch {
        // keep text
      }
      setLogs((prev) =>
        [
          {
            id: (prev[0]?.id ?? 0) + 1,
            label,
            endpoint,
            status: res.status,
            ok: res.ok,
            latencyMs: Math.round(performance.now() - start),
            at: new Date().toISOString(),
            payload,
          },
          ...prev,
        ].slice(0, 12)
      );
      if (res.ok && autoProbe) {
        window.dispatchEvent(new Event('esa-isr-probe'));
        void probeAllNodes();
      }
    } catch (err) {
      setLogs((prev) =>
        [
          {
            id: (prev[0]?.id ?? 0) + 1,
            label,
            endpoint,
            status: 0,
            ok: false,
            latencyMs: Math.round(performance.now() - start),
            at: new Date().toISOString(),
            payload: { error: err instanceof Error ? err.message : String(err) },
          },
          ...prev,
        ].slice(0, 12)
      );
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-8">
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
            ISR · 60s TTL · Complex Multi-Node Topology
          </span>
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            shared: rev-shared · groups: rev-group-a / rev-group-b · control: rev-control
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          {isZh ? '复杂多节点按需缓存刷新 (React Router)' : 'Complex Multi-Node Revalidation (React Router)'}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {isZh
            ? '覆盖共享 Tag 关联多页面、伴随 .data（Single Fetch）路由、多个缓存资源 API、带 QueryString 的 URL 变体、批量多 Tag/多 URL 刷新与对照组隔离。'
            : 'Covers shared-tag fan-out across pages, companion .data (Single Fetch) routes, cached resource APIs, QueryString URL variants, batch multi-tag/multi-path purges, and control-group isolation.'}
        </p>
      </header>

      <section
        className="grid gap-4 sm:grid-cols-3"
        data-isr-generated-at={loaderData.generatedAt}
        data-isr-generation-id={loaderData.generationId}
      >
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '缓存快照时间 (UTC)' : 'Cached Snapshot (UTC)'}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--ink)]">
            {loaderData.generatedAt}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '生成批次 ID' : 'Generation ID'}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--accent)]">
            {loaderData.generationId}
          </div>
        </div>
        <div className="rounded-sm border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '缓存标签' : 'Hub Cache-Tag'}
          </div>
          <div className="mt-1.5 font-mono text-xs font-semibold text-[var(--ink)]">
            {loaderData.tag}
          </div>
        </div>
      </section>

      <ElapsedClock
        generatedAt={loaderData.generatedAt}
        generationId={loaderData.generationId}
        headingKey="isr.windowTitle"
        elapsedLabelKey="isr.elapsedAge"
        stateLabelKey="isr.cacheState"
        ttlSeconds={loaderData.ttlSeconds}
      />

      <section className="rounded-sm border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
            {isZh ? '多节点拓扑与刷新控制台' : 'Multi-Node Topology & Revalidation Workbench'}
          </h2>
          <div className="flex items-center gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={autoProbe}
                onChange={(e) => setAutoProbe(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              {isZh ? '自动探测' : 'Auto-probe'}
            </label>
            <button
              type="button"
              disabled={matrixProbing}
              onClick={() => void probeAllNodes()}
              className="cursor-pointer rounded-sm bg-[var(--accent)] px-3 py-1.5 font-mono text-xs font-medium text-white disabled:opacity-50"
            >
              {matrixProbing ? '...' : isZh ? '探测全部 11 个节点' : 'Probe All 11 Nodes'}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--ink)]"
            >
              {isZh ? '刷新页面' : 'Reload'}
            </button>
          </div>
        </div>

        <div className="border-b border-[var(--border)] px-5 py-4 overflow-x-auto">
          <table className="w-full border-collapse text-left font-mono text-[11px]">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                <th className="py-1.5 pr-3">Node</th>
                <th className="py-1.5 pr-3">URL</th>
                <th className="py-1.5 pr-3">Tags</th>
                <th className="py-1.5 pr-3">Snapshot ID</th>
                <th className="py-1.5 pr-3">Cache / Age</th>
                <th className="py-1.5 text-right">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[var(--ink-secondary)]">
              {MATRIX_NODES.map((node) => {
                const snap = matrix[node.id];
                return (
                  <tr key={node.id}>
                    <td className="whitespace-nowrap py-1.5 pr-3 font-semibold text-[var(--ink)]">
                      {node.label}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3">{node.url}</td>
                    <td className="py-1.5 pr-3 text-[10px] text-[var(--ink-muted)]">{node.tags}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3 font-semibold text-[var(--accent)]">
                      {snap?.generationId ?? '--'}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3">
                      {snap ? `${snap.cacheStatus ?? '--'} / ${snap.age ?? '--'}s` : '--'}
                    </td>
                    <td className="whitespace-nowrap py-1.5 text-right">
                      {snap?.changed === true ? (
                        <span className="rounded-xs bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                          REFRESHED
                        </span>
                      ) : snap?.changed === false ? (
                        <span className="text-[var(--ink-muted)]">UNCHANGED</span>
                      ) : (
                        '--'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-4 p-5 md:grid-cols-2">
          <div className="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
            <span className="w-fit rounded-xs border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800">
              1 · @alicloud-esa/functions
            </span>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-group-a',
                    'revalidateByTag(rev-group-a)',
                    '/api/revalidate/functions',
                    { mode: 'tag', tag: 'rev-group-a' }
                  )
                }
                className="w-full cursor-pointer rounded-sm bg-emerald-700 px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              >
                revalidateByTag(&apos;rev-group-a&apos;) [Group A]
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-shared',
                    'revalidateByTag(rev-shared)',
                    '/api/revalidate/functions',
                    { mode: 'tag', tag: 'rev-shared' }
                  )
                }
                className="w-full cursor-pointer rounded-sm bg-[var(--ink)] px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              >
                revalidateByTag(&apos;rev-shared&apos;) [Fan-Out All]
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-batch-tags',
                    'Batch Tags [rev-group-a, rev-group-b]',
                    '/api/revalidate/functions',
                    { mode: 'tag', tags: ['rev-group-a', 'rev-group-b'] }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-left font-mono text-xs font-medium text-emerald-900 disabled:opacity-50"
              >
                Batch Tags: [&apos;rev-group-a&apos;, &apos;rev-group-b&apos;]
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-batch-paths',
                    'Batch Paths [alpha, beta, catalog]',
                    '/api/revalidate/functions',
                    {
                      mode: 'path',
                      paths: ['/revalidate/alpha', '/revalidate/beta', '/api/revalidate-feed/catalog'],
                    }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-emerald-200 bg-white px-3 py-1.5 text-left font-mono text-xs font-medium text-emerald-900 disabled:opacity-50"
              >
                Batch Paths: [alpha, beta, catalog]
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'fn-qs',
                    'Query URL ?region=cn&v=1',
                    '/api/revalidate/functions',
                    { mode: 'path', path: '/api/revalidate-feed/query?region=cn&v=1' }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-left font-mono text-xs font-medium text-[var(--ink)] disabled:opacity-50"
              >
                Query URL: /api/revalidate-feed/query?region=cn&amp;v=1
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-sm border border-[var(--border)] bg-[var(--bg)] p-4">
            <div>
              <span className="rounded-xs border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-800">
                2 · POST /__esa_revalidate
              </span>
              <label className="mt-3 block">
                <span className="font-mono text-[11px] text-[var(--ink-muted)]">x-revalidate-token</span>
                <input
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-xs text-[var(--ink)]"
                />
              </label>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'ep-batch-tags',
                    '/__esa_revalidate { tags: [rev-group-a, rev-group-b] }',
                    '/__esa_revalidate',
                    { tags: ['rev-group-a', 'rev-group-b'] },
                    { 'x-revalidate-token': token }
                  )
                }
                className="w-full cursor-pointer rounded-sm bg-amber-700 px-3 py-1.5 text-left font-mono text-xs font-medium text-white disabled:opacity-50"
              >
                &#123; tags: [&apos;rev-group-a&apos;, &apos;rev-group-b&apos;] &#125;
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() =>
                  void triggerRevalidate(
                    'ep-batch-paths',
                    '/__esa_revalidate { paths: [alpha, beta] }',
                    '/__esa_revalidate',
                    { paths: ['/revalidate/alpha', '/revalidate/beta'] },
                    { 'x-revalidate-token': token }
                  )
                }
                className="w-full cursor-pointer rounded-sm border border-amber-200 bg-amber-50 px-3 py-1.5 text-left font-mono text-xs font-medium text-amber-900 disabled:opacity-50"
              >
                &#123; paths: [&apos;/revalidate/alpha&apos;, &apos;/revalidate/beta&apos;] &#125;
              </button>
            </div>
          </div>
        </div>

        {latest && (
          <div className="border-t border-[var(--border)] px-5 py-4">
            <div className="font-mono text-xs font-semibold text-[var(--ink)]">
              HTTP {latest.status} · {latest.label} ({latest.latencyMs} ms)
            </div>
            <pre className="mt-2 overflow-x-auto rounded-sm border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px]">
              {JSON.stringify(latest.payload, null, 2)}
            </pre>
          </div>
        )}
      </section>

      <IsrHeadersInspector />
    </div>
  );
}
