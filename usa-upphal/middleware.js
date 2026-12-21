// Vercel Edge Middleware: læsir /usa og /api/usa á bak við lykilorð.
// Hefur engin áhrif á restina af ordio.is (sjá matcher neðst).
import { isAuthed } from './api/usa/_auth.js';

export const config = {
  matcher: ['/usa', '/usa/:path*', '/api/usa/:path*'],
};

const OPEN = new Set(['/usa/login.html', '/api/usa/login', '/usa/usa.css', '/usa/favicon.svg']);

export default async function middleware(request) {
  const url = new URL(request.url);
  if (OPEN.has(url.pathname)) return;
  if (await isAuthed(request)) return;
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  const login = new URL('/usa/login.html', url);
  return Response.redirect(login, 302);
}
