/* テーマカラー: システム監視（THEME）で決めた色に、画面の色を置き換える（Cloudflare Pages の Functions） */
const THEME_APP = 'contract-creation';
// [元の色, 新しい色の作り方]。0 はそのまま、正の数は白に、負の数は黒に寄せる割合
const THEME_FROM = [['#2586EB', 0], ['#E9F3FD', 0.9], ['#1C65B0', -0.25]];
let themeCache = { at: 0, color: '', tile: null };
async function themeColor(env) {
  if (!env.THEME) return '';
  if (Date.now() - themeCache.at < 60000) return themeCache.color;
  themeCache.at = Date.now();
  try {
    const r = await env.THEME.fetch('https://internal/internal/theme');
    if (r.ok) {
      const j = await r.json();
      themeCache.color = (j.apps || {})[THEME_APP] || '';
      // パターンB（システム監視のアイコンの形）のときだけ、このアプリの淡い地・線・枠の色を覚える
      const t = j.iconStyle === 'B' && (j.tiles || {})[THEME_APP];
      themeCache.tile = t && t.bg && t.fg && t.border ? t : null;
    }
  } catch (e) {}
  return themeCache.color;
}
// パターンBのアイコン: 大きい角丸の四角を淡い地と枠に描き直し、白い絵をテーマ色にする（system-monitor の tileIcon と同じ）
function tileIcon(icon, t) {
  if (!t || !icon.startsWith('data:image/svg+xml,')) return icon;
  let svg = decodeURIComponent(icon.slice(19));
  svg = svg.replace(/<rect\b[^>]*\bwidth=(["'])(24|32|36)\1[^>]*\/>/, (m, q, w) => {
    const n = +w, rx = +((m.match(/\brx=["']([\d.]+)/) || [])[1] || n * 0.22), sw = n / 24;
    return `<rect x="${sw / 2}" y="${sw / 2}" width="${n - sw}" height="${n - sw}" rx="${Math.max(0, rx - sw / 2)}" fill="${t.bg}" stroke="${t.border}" stroke-width="${sw}"/>`;
  });
  svg = svg.replace(/\b(stroke|fill)=(["'])(white|#fff|#ffffff)\2/gi, `$1=$2${t.fg}$2`).replace(/\b(stroke|fill)\s*:\s*(white|#fff|#ffffff)\b/gi, `$1:${t.fg}`);
  return `data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}`;
}
function applyIconB(text, t) {
  text = text.replace(/(<link\b[^>]*\brel="(?:icon|shortcut icon|apple-touch-icon)"[^>]*\bhref=")(data:image\/svg\+xml,[^"]*)"/g, (m, a, href) => a + tileIcon(href, t) + '"');
  const css = `<style>.logo-badge{background:${t.bg}!important;color:${t.fg}!important;box-shadow:inset 0 0 0 1px ${t.border}!important}</style>`;
  return text.replace('</head>', css + '</head>');
}
function themeMix(c, t) {
  if (!t) return c;
  const to = t > 0 ? 255 : 0, k = Math.abs(t);
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('').toUpperCase();
}
// ポータルに出す名前をこのアプリの名前にそろえるため、<title> をシステム監視に知らせる（動き始めに1回だけ。書くのは変わったときだけ）
let toldName = '';
function tellName(context, text) {
  const name = (text.match(/<title>([^<]{1,60})<\/title>/) || [])[1];
  if (!context.env.THEME || !name || name === toldName) return;
  toldName = name;
  context.waitUntil(context.env.THEME.fetch('https://internal/internal/app-name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: THEME_APP, name }) }).catch(() => { toldName = ''; }));
}
export async function onRequest(context) {
  const res = await context.next();
  if (!res.body || !/text\/html/.test(res.headers.get('content-type') || '')) return res;
  const color = await themeColor(context.env);
  const tile = themeCache.tile;
  const recolor = /^#[0-9A-F]{6}$/i.test(color) && color.toUpperCase() !== THEME_FROM[0][0];
  if (!recolor && !tile && !context.env.THEME) return res;
  let text = await res.text();
  tellName(context, text);
  if (recolor) {
    const map = new Map(THEME_FROM.map(([hex, t]) => [hex.slice(1).toUpperCase(), themeMix(color.toUpperCase(), t).slice(1)]));
    const re = new RegExp('(#|%23)(' + [...map.keys()].join('|') + ')(?![0-9A-Fa-f])', 'gi');
    text = text.replace(re, (m, p, h) => p + map.get(h.toUpperCase()));
  }
  if (tile) text = applyIconB(text, tile);
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(text, { status: res.status, statusText: res.statusText, headers });
}
