const SITE = 'https://pelakauto.ir';
const codePattern = /^[A-Za-z0-9_-]{21}[AQgw]$/;

export function listingIdFromShareCode(code) {
  // A full 128-bit UUID encoded as 22 unpadded base64url characters.
  // Limit the last character to canonical encodings (four unused bits).
  if (typeof code !== 'string' || !codePattern.test(code)) return null;
  try {
    const bytes = atob(code.replace(/-/g, '+').replace(/_/g, '/') + '==');
    if (bytes.length !== 16) return null;
    const hex = Array.from(bytes, c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
  } catch {
    return null;
  }
}

function redirect({params}) {
  const id = listingIdFromShareCode(params.code);
  const headers = {'Cache-Control':'no-store'};
  if (!id) return new Response(null, {status:404, headers:{...headers,'X-Robots-Tag':'noindex'}});
  // The public app checks publication and expiry, and its root handler serves listing-specific OG metadata.
  // Never forward untrusted query parameters or open the SEO-only intermediate page.
  headers.Location = SITE + '/?listing=' + id + '&src=share';
  return new Response(null, {status:302, headers});
}

export const onRequestGet = redirect;
export const onRequestHead = redirect;
