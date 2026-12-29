/* 右下の AI Assistant の窓を、このサイトのログインのまま出す（/_assistant/* を aix-assistant へ取り次ぐ。Pages のサービスバインディング ASSISTANT） */
const ASSISTANT_BASE = '/_assistant';
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  // バインディングが無いときは、窓が AI Assistant を直接開き直す印を返す
  if (!env.ASSISTANT) return new Response('<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="aix-proxy-deny" content="1"></head><body></body></html>', { status: 404, headers: { 'Content-Type': 'text/html; charset=UTF-8' } });
  const headers = new Headers();
  for (const k of ['content-type', 'accept', 'cookie', 'cf-access-jwt-assertion', 'cf-access-authenticated-user-email']) { const v = request.headers.get(k); if (v) headers.set(k, v); }
  headers.set('X-Assistant-Proxy', '1');
  headers.set('X-Assistant-Base', ASSISTANT_BASE);
  const path = url.pathname.slice(ASSISTANT_BASE.length) || '/';
  return env.ASSISTANT.fetch(new Request('https://internal' + path + url.search, { method: request.method, headers, body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body, redirect: 'manual' }));
}
