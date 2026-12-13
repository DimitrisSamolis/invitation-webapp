/**
 * Link previews for shared invitations (Viber, WhatsApp, Messenger, Telegram, iMessage, ...).
 *
 * The app is a single-page app, so preview crawlers would only see the empty index.html.
 * This function fetches a small summary of the invitation from the API and adds
 * Open Graph / Twitter tags (title, date, venue, picture) to the HTML.
 *
 * It runs for every request, because many preview tools use ordinary browser user agents.
 * Known crawlers may wait longer for the API (it can be waking up on Render's free tier);
 * everyone else gets a short timeout, so guests are never held up.
 *
 * Optional Netlify environment variables:
 *   API_URL    API base URL (default: https://invitation-webapp.onrender.com/api)
 *   TIME_ZONE  Time zone used to show the event date (default: Europe/Athens)
 */

const CRAWLERS = /bot\b|crawler|spider|preview|facebookexternalhit|facebot|whatsapp|viber|telegram|twitterbot|slack|discord|linkedin|skypeuripreview|pinterest|embedly|vkshare|applebot|snapchat|line\/|signal|opengraph|metainspector|iframely/i;

const DEFAULT_API = 'https://invitation-webapp.onrender.com/api';

const EVENT_EMOJI = {
  wedding: '💍', baptism: '🕊️', 'wedding-baptism': '💍', birthday: '🎂', corporate: '💼', party: '🎉', other: '✉️'
};

const TEXT = {
  en: {
    invited: "You're invited!",
    siteName: 'Invitation',
    locale: 'en-US',
    ogLocale: 'en_US'
  },
  el: {
    invited: 'Είστε καλεσμένοι!',
    siteName: 'Πρόσκληση',
    locale: 'el-GR',
    ogLocale: 'el_GR'
  }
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

async function fetchPreview(api, id, timeoutMs) {
  try {
    const res = await fetch(`${api}/invitations/${id}/preview`, { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function buildTags(invitation, pageUrl, imageUrl) {
  const text = invitation.language === 'el' ? TEXT.el : TEXT.en;
  const emoji = EVENT_EMOJI[invitation.eventType] || EVENT_EMOJI.other;
  // Weddings: "💍 Μαρία & Γιώργος"; baptisms: "🕊️ Ελένη" (when the names are set)
  const type = invitation.eventType;
  let couple = '';
  if (type === 'wedding' || type === 'wedding-baptism') {
    couple = [invitation.brideName, invitation.groomName].filter(Boolean).join(' & ');
  } else if (type === 'baptism') {
    couple = invitation.childName || '';
  }
  const title = `${emoji} ${couple || invitation.title || text.invited}`;

  // e.g. "Είστε καλεσμένοι! · 📅 Παρασκευή 26 Φεβρουαρίου 2027, 18:00 · 📍 Ιερός ναός ..."
  const when = [formatDate(invitation.eventDate, text), invitation.eventTime].filter(Boolean).join(', ');
  const description = [
    couple ? invitation.title : '',
    when ? `📅 ${when}` : '',
    invitation.venue ? `📍 ${invitation.venue}` : ''
  ].filter(Boolean).join(' · ');

  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const tags = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escapeHtml(text.siteName)}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}">`,
    `<meta property="og:locale" content="${text.ogLocale}">`,
    `<meta name="twitter:card" content="${imageUrl ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`
  ];
  if (imageUrl) {
    const img = escapeHtml(imageUrl);
    tags.push(
      `<meta property="og:image" content="${img}">`,
      `<meta property="og:image:secure_url" content="${img}">`,
      `<meta property="og:image:alt" content="${t}">`,
      `<meta name="twitter:image" content="${img}">`
    );
    if (invitation.imageType) tags.push(`<meta property="og:image:type" content="${escapeHtml(invitation.imageType)}">`);
    if (invitation.imageWidth && invitation.imageHeight) {
      tags.push(
        `<meta property="og:image:width" content="${Number(invitation.imageWidth)}">`,
        `<meta property="og:image:height" content="${Number(invitation.imageHeight)}">`
      );
    }
  }
  return tags.join('\n  ');
}

export default async (request, context) => {
  const url = new URL(request.url);
  const id = url.pathname.split('/')[2] || '';
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return context.next();
  }

  const isCrawler = CRAWLERS.test(request.headers.get('user-agent') || '');
  const api = (env('API_URL') || DEFAULT_API).replace(/\/+$/, '');

  // Fetch the summary and the page in parallel
  const [invitation, page] = await Promise.all([
    fetchPreview(api, id, isCrawler ? 8000 : 1500),
    context.next()
  ]);

  const contentType = page.headers.get('content-type') || '';
  if (!invitation || !contentType.includes('text/html')) {
    return page;
  }

  const pageUrl = `${url.origin}${url.pathname}`;
  // Served through Netlify (see invitation-image.js) so the picture loads fast and is cached
  const imageUrl = invitation.hasImage ? `${url.origin}/og-image/${id}` : '';

  let html = await page.text();
  // Replace the app's generic tags with the invitation's own
  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+(?:property|name)="(?:og:[^"]*|twitter:[^"]*|description)"[^>]*>\s*/gi, '')
    .replace(/<html lang="[^"]*"/i, `<html lang="${invitation.language === 'el' ? 'el' : 'en'}"`)
    .replace(/<\/head>/i, `  ${buildTags(invitation, pageUrl, imageUrl)}\n</head>`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  return new Response(html, { status: page.status, headers });
};

export const config = {
  path: '/invitation/*',
  // If anything goes wrong here, serve the normal page instead of an error
  onError: 'bypass'
};
