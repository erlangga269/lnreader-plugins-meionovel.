// Offline mock of meionovels.com.
// IMPORTANT: this mock is derived from what plugins/indonesian/meionovel.ts
// expects (selectors, endpoints, payload shape). It validates the plugin's
// LOGIC (parsing, pagination, decoding, error mapping, honeypot avoidance).
// It is NOT evidence that the real site looks like this.

export const SITE = 'https://meionovels.com';
export const requests = [];

const KEY = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8');
const PARAGRAPH = i =>
  `<p>Paragraf ${i}: Halo dunia — 日本語 😀 émoji dan teks Indonesia yang cukup panjang untuk uji.</p>`;
export const CHAPTER_TEXT = Array.from({ length: 6 }, (_, i) =>
  PARAGRAPH(i + 1),
).join('');

/** Encodes like the scheme the plugin decodes: XOR with key at byte offset. */
function encodeParts(text) {
  const plain = Buffer.from(text, 'utf8');
  const cipher = Buffer.alloc(plain.length);
  for (let j = 0; j < plain.length; j++)
    cipher[j] = plain[j] ^ KEY[j % KEY.length];
  // Split INSIDE multi-byte characters on purpose (3-byte CJK, 4-byte emoji).
  const s1 = plain.indexOf(Buffer.from('日')) + 1;
  const s2 = plain.indexOf(Buffer.from('😀')) + 2;
  const parts = [
    [0, cipher.subarray(0, s1)],
    [s1, cipher.subarray(s1, s2)],
    [s2, cipher.subarray(s2)],
  ].map(([offset, bytes]) => [offset, bytes.toString('base64')]);
  // Out of order on purpose: the plugin must sort by offset.
  return { k: KEY.toString('base64'), p: [parts[2], parts[0], parts[1]] };
}

const jsLiteral = obj =>
  JSON.stringify(obj).replace(/"/g, '\\u0022').replace(/\//g, '\\/');

const card = (href, title, cover) =>
  `<article><h3><a href="${href}">${title}</a></h3><img src="${cover}"></article>`;

const listingHtml = items =>
  `<html><head><title>Jelajahi</title></head><body><main>${items.join('')}</main></body></html>`;

const novelPage = () => `<html><head><title>Slime Reborn</title>
<meta name="csrf-token" content="CSRF123"></head><body><main>
<div class="info">
  <span>Light Novel Jepang · Berjalan</span>
  <h1>Slime Reborn</h1>
  <a href="/novel-author/jane">Jane</a>
  <a href="/novel-artist/ken">Ken</a>
  <a href="/novel-genre/action/">Action</a><a href="/novel-genre/fantasy/">Fantasy</a>
  <p class="m-0 mb-3">Ringkasan paragraf satu.</p><p class="m-0 mb-3">Paragraf dua.</p>
  <span data-rating-average>4,5</span><span data-rating-total>1.234</span>
</div>
<img alt="Cover Slime Reborn" src="https://cdn.example/cover1.jpg">
</main>
<script>app.chapterList(JSON.parse('${jsLiteral({
  url: `${SITE}/baca/daftar`,
  novel: 11,
  token: 'TOK-LIST',
})}'))</script></body></html>`;

const chapterPage = withToken => `<html><head><title>Bab</title>
<meta name="csrf-token" content="CSRF456"></head><body>
<script>window.reader = { ${
  withToken ? "contentToken: 'TOK-CONTENT'," : ''
} contentUrl: '${SITE.replace(/\//g, '\\/')}\\/baca\\/isi', chapterId: 7 };</script>
</body></html>`;

const chapterListHtml = page => {
  const base = page === '1' ? 0 : (Number(page) - 1) * 2;
  const rows = [1, 2]
    .map(n => {
      const num = base + n;
      return `<a id="ch-${num}" href="${
        n === 1 ? `${SITE}/novel/slime/` : '/novel/slime/'
      }volume-1-bab-${num}/"><span>Chapter ${num}</span><span>Judul ${num}</span><time datetime="2026-11-2${n}T10:00:00Z"></time></a>`;
    })
    .join('');
  const trap =
    '<a id="ch-trap" class="trap-link" href="/baca/arsip/slime/zzz/"><span>Chapter 999</span><span>Jebakan</span></a>';
  const nav = '<nav><a href="?page=2">2</a><a href="?page=3">3</a></nav>';
  return `<h3><span>Volume 1</span></h3><div data-chapter-scroll>${rows}${trap}</div>${nav}`;
};

function res(url, status, body, type = 'text/html; charset=utf-8') {
  const r = new Response(body, { status, headers: { 'content-type': type } });
  Object.defineProperty(r, 'url', { value: url });
  return r;
}
const json = (url, status, obj) =>
  res(url, status, JSON.stringify(obj), 'application/json');

function route(method, u, headers, body) {
  const url = u.href;
  const path = u.pathname;
  if (method === 'HEAD') return res(url, 200, '');

  if (method === 'GET' && path === '/jelajahi') {
    const page = u.searchParams.get('page');
    if (page !== '1') return res(url, 200, listingHtml([]));
    if (u.searchParams.get('q')) {
      return res(
        url,
        200,
        listingHtml([
          card(
            `${SITE}/novel/slime/`,
            'Slime Reborn',
            'https://cdn.example/c1.jpg',
          ),
        ]),
      );
    }
    return res(
      url,
      200,
      listingHtml([
        card(
          `${SITE}/novel/slime/`,
          'Slime Reborn',
          'https://cdn.example/c1.jpg',
        ),
        card('/novel/hero-quest/', 'Hero Quest', 'https://cdn.example/c2.jpg'),
        card(
          `${SITE}/novel-genre/action/`,
          'Bukan novel',
          'https://cdn.example/c3.jpg',
        ),
      ]),
    );
  }
  if (method === 'GET' && path === '/novel/slime/')
    return res(url, 200, novelPage());
  if (method === 'GET' && path === '/novel/blocked/')
    return json(url, 403, {
      kode: 'diblokir',
      pesan: 'Aktivitas otomatis terdeteksi',
    });
  if (method === 'GET' && path === '/novel/cf/')
    return res(
      url,
      403,
      '<html><head><title>Just a moment...</title></head></html>',
    );
  if (method === 'GET' && path.startsWith('/novel/slime/volume-1-bab-'))
    return res(url, 200, chapterPage(true));
  if (method === 'GET' && path === '/novel/slime/bab-terkunci/')
    return res(url, 200, chapterPage(false));
  if (method === 'GET' && path === '/novel/slime/bab-403/')
    return res(
      url,
      200,
      chapterPage(true).replace('TOK-CONTENT', 'TOK-FORBIDDEN'),
    );
  if (method === 'GET' && path === '/novel/slime/bab-419/')
    return res(
      url,
      200,
      chapterPage(true).replace('TOK-CONTENT', 'TOK-EXPIRED'),
    );

  if (method === 'POST' && path === '/baca/daftar') {
    if (headers['x-csrf-token'] !== 'CSRF123' || body?.token !== 'TOK-LIST')
      return json(url, 419, { pesan: 'expired' });
    return json(url, 200, {
      html: chapterListHtml(String(body?.params?.page || '1')),
    });
  }
  if (method === 'POST' && path === '/baca/isi') {
    if (body?.token === 'TOK-FORBIDDEN')
      return json(url, 403, { pesan: 'Chapter berbayar' });
    if (body?.token === 'TOK-EXPIRED')
      return json(url, 419, { message: 'CSRF token mismatch.' });
    if (
      headers['x-csrf-token'] !== 'CSRF456' ||
      body?.token !== 'TOK-CONTENT' ||
      body?.chapter !== 7
    )
      return json(url, 419, { pesan: 'expired' });
    return json(url, 200, encodeParts(CHAPTER_TEXT));
  }
  return res(
    url,
    404,
    '<html><head><title>404</title></head><body>Not found</body></html>',
  );
}

export function installMock() {
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith(SITE)) {
      throw Object.assign(new Error(`mock: unexpected host ${url}`), {
        code: 'ENOTFOUND',
      });
    }
    const method = (init.method || 'GET').toUpperCase();
    const headers = {};
    for (const [k, v] of Object.entries(init.headers || {}))
      headers[k.toLowerCase()] = v;
    let body;
    if (typeof init.body === 'string') body = JSON.parse(init.body);
    requests.push({ method, url, headers, body });
    return route(method, new URL(url), headers, body);
  };
}
