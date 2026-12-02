// Offline tests for plugins/indonesian/meionovel.ts against an in-memory mock
// of meionovels.com (see mock-site.js for what the mock does and does not prove).
//
//   node scripts/meionovel-mocktest/unit.js                 TypeScript source
//   node scripts/meionovel-mocktest/unit.js --compiled      minified build output
//   node scripts/meionovel-mocktest/unit.js --compiled --legacy-host
//       same, but the host app has no `@libs/pluginError` module, so the
//       fallback that scripts/terser.js injects into the build is exercised
//
// The compiled modes load .js/plugins/indonesian/meionovel.js (the file the app
// downloads) the same way the app does, so run `npm run build:full` first.
import { createRequire } from 'module';
import assert from 'node:assert/strict';
import path from 'path';
import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { installMock, requests, CHAPTER_TEXT, SITE } from './mock-site.js';

const COMPILED = process.argv.includes('--compiled');
const LEGACY_HOST = process.argv.includes('--legacy-host');
const REPO =
  process.env.REPO ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(REPO, 'package.json'));
const esbuild = require('esbuild');
const alias = {
  '@libs': path.join(REPO, 'src/libs'),
  '@': path.join(REPO, 'src'),
};
const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  write: false,
  logLevel: 'silent',
  alias,
};

async function load(buildOptions) {
  const out = await esbuild.build({ ...common, ...buildOptions });
  const file = path.join(
    os.tmpdir(),
    `meio-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`,
  );
  await fs.writeFile(file, out.outputFiles[0].text);
  try {
    return require(file);
  } finally {
    await fs.unlink(file).catch(() => undefined);
  }
}

// Libraries the host app hands to plugins through `require`.
const hostLibs = await load({
  stdin: {
    contents: [
      "export { PluginError } from './src/types/constants';",
      "export { NovelStatus } from './src/libs/novelStatus';",
      "export { FilterTypes } from './src/libs/filterInputs';",
      "export * as pluginErrorLib from './src/libs/pluginError';",
    ].join('\n'),
    resolveDir: REPO,
    loader: 'ts',
  },
});
const { PluginError, NovelStatus } = hostLibs;

/** Loads the minified build output the way the app's pluginManager does. */
function loadCompiledPlugin() {
  const file = path.join(REPO, '.js/plugins/indonesian/meionovel.js');
  if (!fsSync.existsSync(file)) {
    throw new Error(`${file} not found - run "npm run build:full" first`);
  }
  const hostRequire = name => {
    switch (name) {
      case 'cheerio':
        return require('cheerio');
      case '@libs/fetch':
        return { fetchApi: (url, init) => globalThis.fetch(url, init) };
      case '@libs/novelStatus':
        return { NovelStatus: hostLibs.NovelStatus };
      case '@libs/filterInputs':
        return { FilterTypes: hostLibs.FilterTypes };
      case '@libs/pluginError':
        // Older app versions return undefined for modules they do not know.
        return LEGACY_HOST ? undefined : hostLibs.pluginErrorLib;
      default:
        return undefined;
    }
  };
  return Function(
    'require',
    'module',
    `const exports = module.exports = {};\n${fsSync.readFileSync(file, 'utf8')};\nreturn exports.default`,
  )(hostRequire, {});
}

const plugin = COMPILED
  ? loadCompiledPlugin()
  : (
      await load({
        entryPoints: [path.join(REPO, 'plugins/indonesian/meionovel.ts')],
      })
    ).default;

installMock();
const realLog = console.log;
console.log = () => undefined; // fetchApi logs every request
realLog(
  `Target: ${
    COMPILED
      ? 'compiled build output' +
        (LEGACY_HOST ? ' (host without @libs/pluginError)' : '')
      : 'TypeScript source'
  }\n`,
);

const defaults = () =>
  Object.fromEntries(
    Object.entries(plugin.filters).map(([k, f]) => [
      k,
      { value: Array.isArray(f.value) ? [...f.value] : f.value, type: f.type },
    ]),
  );
const lastReq = () => requests[requests.length - 1];
const reqsSince = n => requests.slice(n);

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    realLog(`PASS  ${name}`);
  } catch (e) {
    failed++;
    realLog(
      `FAIL  ${name}\n      ${String(e.message).split('\n').join('\n      ')}`,
    );
  }
}
async function rejects(promise, code, messagePart) {
  let err;
  try {
    await promise;
  } catch (e) {
    err = e;
  }
  assert.ok(err, 'expected a rejection');
  assert.equal(err.code, code, `error code was: ${err.code} / ${err.message}`);
  if (messagePart) assert.match(err.message, messagePart);
  return err;
}

// ---------------------------------------------------------------- listing
await test('metadata: id kept, major version bumped, icon path', () => {
  assert.equal(plugin.id, 'meionovel');
  assert.equal(plugin.version, '3.0.0');
  assert.equal(plugin.icon, 'src/id/meionovel/icon.png');
  assert.equal(plugin.site, `${SITE}/`);
});

await test('popularNovels page 1: titles, covers, legacy-shaped paths, non-novel links skipped', async () => {
  const before = requests.length;
  const novels = await plugin.popularNovels(1, { filters: defaults() });
  assert.deepEqual(novels, [
    {
      name: 'Slime Reborn',
      path: 'novel/slime/',
      cover: 'https://cdn.example/c1.jpg',
    },
    {
      name: 'Hero Quest',
      path: 'novel/hero-quest/',
      cover: 'https://cdn.example/c2.jpg',
    },
  ]);
  assert.equal(requests[before].url, `${SITE}/jelajahi?sort=populer&page=1`);
});

await test('popularNovels past the last page returns [] (pagination stops cleanly)', async () => {
  assert.deepEqual(await plugin.popularNovels(2, { filters: defaults() }), []);
  assert.match(lastReq().url, /page=2$/);
});

await test('popularNovels latest toggle uses sort=terbaru', async () => {
  await plugin.popularNovels(1, {
    filters: defaults(),
    showLatestNovels: true,
  });
  assert.match(lastReq().url, /sort=terbaru&page=1$/);
});

await test('filters: type/status/genres/mode are forwarded', async () => {
  const f = defaults();
  f.type.value = 'light_novel_jepang';
  f.status.value = 'ongoing';
  f.genres.value = ['action', 'fantasy'];
  f.genreMode.value = 'atau';
  await plugin.popularNovels(1, { filters: f });
  const url = lastReq().url;
  for (const part of [
    'type=light_novel_jepang',
    'status=ongoing',
    'genre%5B%5D=action',
    'genre%5B%5D=fantasy',
    'op=atau',
  ])
    assert.ok(url.includes(part), `${part} missing in ${url}`);
});

await test('searchNovels: query encoded, page forwarded, results parsed', async () => {
  const r = await plugin.searchNovels('Slime', 1);
  assert.equal(r.length, 1);
  assert.equal(lastReq().url, `${SITE}/jelajahi?q=Slime&page=1`);
  await plugin.searchNovels('  Re: Zero & more ', 3);
  assert.equal(
    lastReq().url,
    `${SITE}/jelajahi?q=Re%3A%20Zero%20%26%20more&page=3`,
  );
});

// ------------------------------------------------------------ novel detail
await test('parseNovel: metadata, status, rating, chapters (honeypot skipped), totalPages', async () => {
  const before = requests.length;
  const n = await plugin.parseNovel('novel/slime/');
  assert.equal(n.path, 'novel/slime/');
  assert.equal(n.name, 'Slime Reborn');
  assert.equal(n.cover, 'https://cdn.example/cover1.jpg');
  assert.equal(n.author, 'Jane');
  assert.equal(n.artist, 'Ken');
  assert.equal(n.genres, 'Action,Fantasy');
  assert.equal(n.summary, 'Ringkasan paragraf satu.\n\nParagraf dua.');
  assert.equal(n.status, NovelStatus.Ongoing);
  assert.equal(n.rating, 4.5);
  assert.equal(n.ratingCount, 1234);
  assert.equal(n.totalPages, 3);
  assert.equal(n.chapters.length, 2);
  assert.equal(n.chapters[0].name, 'Volume 1 Chapter 1 - Judul 1');
  assert.equal(n.chapters[0].path, 'novel/slime/volume-1-bab-1/');
  assert.equal(n.chapters[0].page, '1');
  assert.equal(n.chapters[0].releaseTime, '2026-11-21T10:00:00Z');
  const calls = reqsSince(before);
  assert.deepEqual(
    calls.map(c => c.method + ' ' + new URL(c.url).pathname),
    ['GET /novel/slime/', 'POST /baca/daftar'],
  );
  assert.equal(calls[1].headers['x-csrf-token'], 'CSRF123');
  assert.equal(calls[1].headers['referer'], `${SITE}/novel/slime/`);
  assert.deepEqual(calls[1].body, { novel: 11, token: 'TOK-LIST', params: {} });
});

await test('parseNovel: legacy path shapes from the old Madara plugin still resolve', async () => {
  for (const p of ['novel/slime', '/novel/slime/', 'novel/slime/']) {
    const n = await plugin.parseNovel(p);
    assert.equal(n.path, 'novel/slime/');
    assert.equal(n.name, 'Slime Reborn');
    assert.equal(n.chapters.length, 2);
  }
});

await test('parsePage: later pages send params.page and tag chapters with the page', async () => {
  const p2 = await plugin.parsePage('novel/slime/', '2');
  assert.deepEqual(lastReq().body.params, { page: '2' });
  assert.deepEqual(
    p2.chapters.map(c => [c.path, c.page]),
    [
      ['novel/slime/volume-1-bab-3/', '2'],
      ['novel/slime/volume-1-bab-4/', '2'],
    ],
  );
});

// ----------------------------------------------------------------- chapter
await test('parseChapter: decoded text is exact (multi-byte chars split across parts, parts out of order)', async () => {
  const before = requests.length;
  const text = await plugin.parseChapter('novel/slime/volume-1-bab-1/');
  assert.equal(text, CHAPTER_TEXT);
  const post = reqsSince(before).find(r => r.method === 'POST');
  assert.equal(new URL(post.url).pathname, '/baca/isi');
  assert.equal(post.headers['x-csrf-token'], 'CSRF456');
  assert.equal(post.headers['content-type'], 'application/json');
  assert.equal(post.headers['origin'], SITE);
  assert.equal(post.headers['referer'], `${SITE}/novel/slime/volume-1-bab-1/`);
  assert.deepEqual(post.body, { chapter: 7, token: 'TOK-CONTENT' });
});

await test('parseChapter: page without content token is reported as locked, no content request made', async () => {
  const before = requests.length;
  await rejects(
    plugin.parseChapter('novel/slime/bab-terkunci/'),
    PluginError.AuthRequired,
    /locked|not available/i,
  );
  assert.ok(
    !reqsSince(before).some(r => r.method === 'POST'),
    'must not POST /baca/isi',
  );
});

await test('parseChapter: 403 from the content endpoint is reported as locked (not retried/evaded)', async () => {
  const before = requests.length;
  await rejects(
    plugin.parseChapter('novel/slime/bab-403/'),
    PluginError.AuthRequired,
  );
  assert.equal(reqsSince(before).filter(r => r.method === 'POST').length, 1);
});

await test('parseChapter: expired session (419) tells the user to open WebView', async () => {
  await rejects(
    plugin.parseChapter('novel/slime/bab-419/'),
    PluginError.InvalidResponse,
    /session expired/i,
  );
});

// ------------------------------------------------------------ error mapping
await test("site's own block (403 kode=diblokir) is surfaced, not bypassed", async () => {
  await rejects(
    plugin.parseNovel('novel/blocked/'),
    PluginError.RateLimited,
    /temporarily blocked/i,
  );
});

await test('Cloudflare challenge page is reported as Captcha (open in WebView)', async () => {
  await rejects(plugin.parseNovel('novel/cf/'), PluginError.Captcha);
});

await test('404 novel maps to NovelNotFound', async () => {
  await rejects(plugin.parseNovel('novel/missing/'), PluginError.NovelNotFound);
});

// ------------------------------------------------------------------ safety
await test('honeypot URLs (baca/arsip) were never requested during the whole run', () => {
  const bad = requests.filter(r => /\/baca\/arsip\//.test(r.url));
  assert.equal(bad.length, 0, bad.map(r => r.url).join(', '));
});

await test('resolveUrl builds absolute URLs from stored paths', () => {
  assert.equal(plugin.resolveUrl('novel/slime/'), `${SITE}/novel/slime/`);
  assert.equal(
    plugin.resolveUrl('/novel/slime/bab-1/'),
    `${SITE}/novel/slime/bab-1/`,
  );
});

realLog(
  `\n${passed} passed, ${failed} failed (${requests.length} mock requests served)`,
);
process.exitCode = failed ? 1 : 0;
