/**
 * Serves an invitation's picture for link previews from the site's own domain:
 *   /og-image/:id  ->  API /invitations/:id/image
 *
 * Responses are cached on Netlify's CDN, so chat apps get the image quickly
 * even when the API on Render is asleep.
 */

const DEFAULT_API = 'https://invitation-webapp.onrender.com/api';

function env(name) {
  try {
    return globalThis.Netlify?.env?.get(name) || '';
  } catch {
    return '';
  }
}

export default async (request) => {
  const id = new URL(request.url).pathname.split('/')[2] || '';
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return new Response('Not found', { status: 404 });
  }

  const api = (env('API_URL') || DEFAULT_API).replace(/\/+$/, '');
  let res;
  try {
    // Follows the API's redirect when the image is an external URL
    res = await fetch(`${api}/invitations/${id}/image`, { signal: AbortSignal.timeout(20000) });
  } catch {
    return new Response('Image unavailable', { status: 504, headers: { 'cache-control': 'no-store' } });
  }

  const type = res.headers.get('content-type') || '';
  if (!res.ok || !/^image\/(jpeg|png|gif|webp)/i.test(type)) {
    return new Response('Not found', { status: 404, headers: { 'cache-control': 'public, s-maxage=300' } });
  }

  return new Response(res.body, {
    status: 200,
    headers: {
      'content-type': type,
      'x-content-type-options': 'nosniff',
      // Browsers 1 day, Netlify CDN 1 hour (a new picture shows up within the hour)
      'cache-control': 'public, max-age=86400, s-maxage=3600'
    }
  });
};

export const config = {
  path: '/og-image/*',
  cache: 'manual'
};
