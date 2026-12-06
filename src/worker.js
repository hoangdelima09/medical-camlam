// Điểm vào của Cloudflare Worker: /api/chat do mã này xử lý, mọi đường dẫn khác là web tĩnh trong public/.
import { handleChat } from './chat.js';

const json = (body, status) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/chat') {
      if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      return handleChat(request, env);
    }
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
