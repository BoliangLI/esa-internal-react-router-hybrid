import { revalidateByPath, revalidateByTag } from '@alicloud-esa/functions';
import type { Route } from './+types/api.revalidate.functions';

export async function action({ request }: Route.ActionArgs) {
  const body = (await request.json().catch(() => ({}))) as {
    mode?: 'tag' | 'path';
    tag?: string;
    tags?: string[];
    path?: string;
    paths?: string[];
  };

  const mode = body.mode ?? 'tag';
  const tagInput =
    Array.isArray(body.tags) && body.tags.length > 0
      ? body.tags.map((item) => String(item).trim()).filter(Boolean)
      : (body.tag || 'revalidate-demo').trim();
  const pathInput =
    Array.isArray(body.paths) && body.paths.length > 0
      ? body.paths.map((item) => String(item).trim()).filter(Boolean)
      : (body.path || '/revalidate').trim();

  const result =
    mode === 'path'
      ? await revalidateByPath(pathInput)
      : await revalidateByTag(tagInput);

  return Response.json(
    {
      ok: true,
      method: '@alicloud-esa/functions',
      mode,
      target: mode === 'path' ? pathInput : tagInput,
      result,
      timestamp: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
      },
    }
  );
}
