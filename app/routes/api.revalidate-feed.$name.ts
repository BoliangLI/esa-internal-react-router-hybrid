import { randomUUID } from 'node:crypto';
import type { LoaderFunctionArgs } from 'react-router';

const FEED_TAGS: Record<string, string[]> = {
  catalog: ['rev-shared', 'rev-group-a', 'rev-data'],
  pricing: ['rev-shared', 'rev-group-b', 'rev-data'],
  query: ['rev-shared', 'rev-qs', 'rev-data'],
  control: ['rev-control'],
};

export async function loader({ params, request }: LoaderFunctionArgs) {
  const name = params.name || '';
  const tags = FEED_TAGS[name];
  if (!tags) {
    return Response.json(
      { error: `Unknown feed: ${name}` },
      { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());

  return Response.json(
    {
      feed: name,
      generationId: randomUUID().slice(0, 8),
      generatedAt: new Date().toISOString(),
      query,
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
