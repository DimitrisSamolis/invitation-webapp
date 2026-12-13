/**
 * Link previews for shared invitations (Viber, WhatsApp, Messenger, Telegram, ...).
 *
 * The app is a single-page app, so link-preview crawlers only see the empty index.html.
 * For crawler requests to /invitation/:id this function fetches a small summary from the API
 * and adds Open Graph tags (title, date, venue, picture). Normal visitors are passed straight
 * through to the app, so guests never wait on this.
 *
 * Optional Netlify environment variables:
 *   API_URL    API base URL (default: https://invitation-webapp.onrender.com/api)
 *   TIME_ZONE  Time zone used to show the event date (default: Europe/Athens)
 */

const CRAWLERS = /facebookexternalhit|facebot|whatsapp|viber|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|pinterest|redditbot|embedly|vkshare|applebot|googlebot|bingbot|snapchat|line\//i;

const DEFAULT_API = 'https://invitation-webapp.onrender.com/api';

const TEXT = {
  en: { hostedBy: (name) => `Hosted by ${name}`, invited: "You're invited!", locale: 'en-US', ogLocale: 'en_US' },
  el: { hostedBy: (name) => `Διοργάνωση: ${name}`, invited: 'Είστε καλεσμένοι!', locale: 'el-GR', ogLocale: 'el_GR' }
};

function env(name) {
  try {
    return globalThis.Netlify?.env?.get(name) || '';
  } catch {
    return '';
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function formatDate(value, text) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat(text.locale, {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      timeZone: env('TIME_ZONE') || 'Europe/Athens'
    }).format(new Date(value));
  } catch {
    return '';
  }
}

export default async (request, context) => {
  const userAgent = request.headers.get('user-agent') || '';
  if (!CRAWLERS.test(userAgent)) {
    return context.next();
  }

  const url = new URL(request.url);
  const id = url.pathname.split('/')[2] || '';
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return context.next();
  }

  const api = (env('API_URL') || DEFAULT_API).replace(/\/+$/, '');

  let invitation;
  try {
    // The API may be waking up (Render free tier); give up after 8s and serve the plain page
    const res = await fetch(`${api}/invitations/${id}/preview`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return context.next();
    invitation = await res.json();
  } catch {
    return context.next();
  }

  const page = await context.next();
  const contentType = page.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return page;
  }

  const text = invitation.language === 'el' ? TEXT.el : TEXT.en;
  const title = invitation.title || text.invited;
  const description = [
    invitation.hostName ? text.hostedBy(invitation.hostName) : '',
    formatDate(invitation.eventDate, text),
    invitation.eventTime,
    invitation.venue
  ].filter(Boolean).join(' · ');
  const pageUrl = `${url.origin}${url.pathname}`;
  const image = invitation.hasImage ? `${api}/invitations/${id}/image` : '';

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}">`,
    `<meta property="og:locale" content="${text.ogLocale}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    image ? `<meta name="twitter:image" content="${escapeHtml(image)}">` : ''
  ].filter(Boolean).join('\n  ');

  let html = await page.text();
  html = html.replace(/<title>[\s\S]*?<\/title>/i, '');
  html = html.replace(/<html lang="[^"]*"/i, `<html lang="${invitation.language === 'el' ? 'el' : 'en'}"`);
  html = html.replace(/<\/head>/i, `  ${tags}\n</head>`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  // This HTML differs for crawlers, so shared caches must not reuse it for visitors
  headers.set('vary', 'User-Agent');
  return new Response(html, { status: page.status, headers });
};

export const config = {
  path: '/invitation/*'
};
