# Uji offline plugin MeioNovel

Suite ini menguji `plugins/indonesian/meionovel.ts` terhadap **situs tiruan di
memori** (`mock-site.js`), tanpa koneksi internet.

> **Batas yang perlu diketahui.** Situs tiruan dibangun dari apa yang
> diharapkan kode plugin. Suite ini membuktikan _logika_ plugin (parsing,
> paginasi, dekode teks chapter, pemetaan error, tidak menyentuh tautan
> jebakan), tetapi **bukan** bukti bahwa `meionovels.com` yang asli memang
> berstruktur seperti itu. Pengujian ke situs asli tetap harus dijalankan dari
> jaringan yang bisa mengakses situs tersebut (lihat bagian terakhir).

## Menjalankan

Dari root repo, setelah `npm ci`:

```bash
# 1. Source TypeScript (18 tes)
npm run test:meionovel

# 2. Hasil build minified yang diunduh aplikasi (18 tes x 2 mode host)
npm run build:full
npm run test:meionovel:compiled
```

Mode `test:meionovel:compiled` memuat `.js/plugins/indonesian/meionovel.js`
persis seperti `pluginManager` aplikasi LN Reader (`new Function('require',
'module', kode)`), dua kali:

- **host baru**: aplikasi menyediakan modul `@libs/pluginError`;
- **host lama** (`--legacy-host`): aplikasi tidak mengenal `@libs/pluginError`,
  sehingga fallback yang disisipkan `scripts/terser.js` ke dalam build yang
  dipakai.

Harness live-check bawaan repo juga bisa diarahkan ke situs tiruan:

```bash
node --import ./scripts/meionovel-mocktest/preload.js \
  scripts/live-check-plugin.js plugins/indonesian/meionovel.ts
```

## Yang diperiksa

- Metadata plugin (id tetap `meionovel`, versi mayor naik, path ikon).
- Daftar populer / terbaru / berfilter dan pencarian (`/jelajahi`): judul,
  sampul, path berbentuk lama, tautan non-novel dilewati, halaman setelah yang
  terakhir menghasilkan daftar kosong.
- Detail novel (judul, sampul, penulis, artis, genre, status, rating, jumlah
  rating, sinopsis, `totalPages`).
- Daftar chapter dari `/baca/daftar`: judul "Volume N Chapter M - judul", waktu
  rilis, tag halaman, header CSRF/Referer, paginasi lewat `parsePage`, dan
  tautan jebakan `.trap-link` tidak ikut serta dan tidak pernah diminta
  (dicek sepanjang seluruh pengujian).
- Path lama `novel/<slug>/…` dari versi Madara tetap terbaca (dengan atau tanpa
  garis miring di awal/akhir).
- Isi chapter dari `/baca/isi`: dekode XOR yang tepat, termasuk karakter
  multibyte yang terbelah antar bagian dan bagian yang datang tidak berurutan.
- Pemetaan error: tantangan Cloudflare (`Captcha`), blokir aktivitas otomatis
  situs (`kode: "diblokir"`, dilaporkan, tidak diakali), chapter tanpa token
  konten dan respons 403 dari endpoint konten (`AuthRequired`, tanpa percobaan
  ulang), sesi kedaluwarsa (HTTP 419), dan novel 404 (`NovelNotFound`).
- `resolveUrl` membentuk URL absolut dari path tersimpan.

## Menguji ke situs asli

```bash
npm run check:plugin -- plugins/indonesian/meionovel.ts
```

Jalankan dari jaringan yang dapat membuka `meionovels.com`. `FAIL` perlu
diselidiki; `INCONCLUSIVE` biasanya berarti situs sedang memblokir atau down.

Catatan: harness ini berjalan di Node dan tidak menyimpan cookie antar
permintaan, sedangkan aplikasi LN Reader memakai `fetch` React Native yang
menyimpan cookie sesi (bersama WebView). Jika situs mengikat token `/baca/*`
ke sesi, harness bisa melaporkan "session expired" padahal di aplikasi
berhasil. Pengujian paling meyakinkan tetap membuka novel dan chapter-nya
langsung di aplikasi.
