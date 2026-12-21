import { COOKIE } from './_auth.js';

export async function GET() {
  return new Response(null, {
    status: 302,
    headers: {
      location: '/usa/login.html',
      'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
    },
  });
}
