import { type RouteConfig, index, route } from '@react-router/dev/routes';
import { flatRoutes } from '@react-router/fs-routes';

export default [
  index('routes/home.tsx'),
  route('ssg', 'routes/ssg.tsx'),
  route('isr', 'routes/isr.tsx'),
  route('revalidate', 'routes/revalidate.tsx'),
  route('revalidate/:slug', 'routes/revalidate.$slug.tsx'),
  route('ssr', 'routes/ssr.tsx'),
  route('streaming', 'routes/streaming.tsx'),
  route('api-demo', 'routes/api-demo.tsx'),
  route('actions', 'routes/actions.tsx'),
  route('client', 'routes/client.tsx'),
  ...await flatRoutes({ rootDirectory: 'file-routes' }),
  route('api/time', 'routes/api.time.ts'),
  route('api/echo', 'routes/api.echo.ts'),
  route('api/revalidate/functions', 'routes/api.revalidate.functions.ts'),
  route('api/revalidate-feed/:name', 'routes/api.revalidate-feed.$name.ts'),
] satisfies RouteConfig;
