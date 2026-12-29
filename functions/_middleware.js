/* テーマカラー: システム監視（THEME）で決めた色に、画面の色を置き換える（Cloudflare Pages の Functions） */
const THEME_APP = 'contract-creation';
// [元の色, 新しい色の作り方]。0 はそのまま、正の数は白に、負の数は黒に寄せる割合
const THEME_FROM = [['#2586EB', 0], ['#E9F3FD', 0.9], ['#1C65B0', -0.25]];
// 画面の背景の元の色
const THEME_PAGE_BG = '#F7F8FA';
const themeTint = (base, c, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(base.slice(i, i + 2), 16) * (1 - t) + parseInt(c.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
let themeCache = { at: 0, color: '', bg: '', strength: 0 };
async function themeColor(env) {
  if (!env.THEME) return themeCache;
  if (Date.now() - themeCache.at < 60000) return themeCache;
  themeCache.at = Date.now();
  try {
    const r = await env.THEME.fetch('https://internal/internal/theme');
    if (r.ok) {
      const j = await r.json();
      themeCache = { at: themeCache.at, color: (j.apps || {})[THEME_APP] || '', bg: (j.bgs || {})[THEME_APP] || '', strength: Number(j.bgStrength) || 0 };
    }
  } catch (e) {}
  return themeCache;
}
function themeMix(c, t) {
  if (!t) return c;
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('').toUpperCase();
}
export async function onRequest(context) {
  const res = await context.next();
  if (!res.body || !/text\/html/.test(res.headers.get('content-type') || '')) return res;
  const { color, bg, strength } = await themeColor(context.env);
  if (!/^#[0-9A-F]{6}$/i.test(color)) return res;
  const map = new Map(THEME_FROM.map(([hex, t]) => [hex.slice(1).toUpperCase(), themeMix(color.toUpperCase(), t).slice(1)]));
  // 画面の背景もテーマカラーを混ぜた色にする（色が元のままでも）
  const pageBg = THEME_PAGE_BG === '#F7F8FA' ? bg : themeTint(THEME_PAGE_BG, color.toUpperCase(), strength / 100);
  if (/^#[0-9A-F]{6}$/i.test(pageBg || '')) map.set(THEME_PAGE_BG.slice(1).toUpperCase(), pageBg.slice(1).toUpperCase());
  const re = new RegExp('(#|%23)(' + [...map.keys()].join('|') + ')(?![0-9A-Fa-f])', 'gi');
  const text = (await res.text()).replace(re, (m, p, h) => p + map.get(h.toUpperCase()));
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(text, { status: res.status, statusText: res.statusText, headers });
}
