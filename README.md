# LNReader Plugins — edisi perbaikan MeioNovel

Salinan lengkap [LNReader/lnreader-plugins](https://github.com/LNReader/lnreader-plugins)
(dasar: commit `9be1056`, 28 Nov 2026) yang sudah memuat **perbaikan sumber
MeioNovel**. Semua plugin lain dan seluruh tooling tetap sama dengan upstream.

Aplikasi [LN Reader](https://github.com/LNReader/lnreader) tidak menyimpan
plugin di dalam APK-nya: plugin diunduh dari sebuah _repositori plugin_ (URL
`plugins.min.json`). Karena itu perbaikan ini ada di repositori ini, dan aplikasi
cukup diarahkan ke sini — **APK tidak perlu dibangun ulang**.

## Apa yang diperbaiki

`meionovels.com` mengganti situs WordPress/Madara-nya dengan aplikasi Laravel
buatan sendiri, sehingga plugin lama (turunan template Madara) menampilkan
chapter kosong ([#2947](https://github.com/LNReader/lnreader-plugins/issues/2947)).
Plugin ditulis ulang menjadi plugin mandiri `plugins/indonesian/meionovel.ts`
(id tetap `meionovel`, versi **3.0.0**, sebelumnya 2.4.2):

| Fitur               | Cara kerja                                                                                                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daftar & pencarian  | `/jelajahi` (urutan, tipe, status, jalur, genre), tampil langsung di aplikasi                                                                                                   |
| Detail novel        | judul, sampul, penulis, artis, genre, status, rating, sinopsis                                                                                                                  |
| Daftar chapter      | permintaan `/baca/daftar` seperti skrip halaman situs; dibagi per halaman (`parsePage`); tautan jebakan `.trap-link` dilewati dan tidak pernah diminta                          |
| Isi chapter         | `/baca/isi`, didekode seperti skrip pembaca situs; tampil di pembaca bawaan aplikasi                                                                                            |
| Terkunci / diblokir | chapter yang tidak ditawarkan ke pembaca anonim (koin/Premium), blokir aktivitas otomatis dari situs, dan tantangan Cloudflare **dilaporkan dengan pesan jelas**, tidak diakali |
| Data lama           | path `novel/<slug>/…` tetap berlaku, jadi library dan riwayat baca yang tersimpan tetap terbuka                                                                                 |

Perubahan berkas: `plugins/indonesian/meionovel.ts` (baru); entri MeioNovel dan
filternya dihapus dari `plugins/multisrc/madara/`; ikon dipindah ke
`public/static/src/id/meionovel/`. Ditambahkan juga suite tes offline di
`scripts/meionovel-mocktest/` dan dua skrip npm (`test:meionovel`,
`test:meionovel:compiled`).

## Build

Prasyarat: Node.js ≥ 22 dan Git.

```bash
npm ci
npm run build:full   # .js/ (plugin terkompilasi) dan .dist/ (plugins.json, plugins.min.json)
```

- Build manifest membaca remote `origin` untuk membentuk URL hasil build, jadi
  `origin` harus berupa URL GitHub dengan nama repo **tanpa titik**. ZIP lengkap
  yang berisi `.git` dikirim dengan `origin` placeholder; ganti dengan repo Anda
  (lihat _Publikasi_ di bawah). Repo yang di-clone dari GitHub sudah benar.
- Jika `npm ci` gagal mengunduh dari `registry.npmmirror.com` (dua entri
  `package-lock.json` upstream menunjuk ke sana), jalankan
  `npm ci --replace-registry-host=always`. Lockfile tidak berubah dan integritas
  paket tetap diverifikasi.
- Playground web untuk mencoba plugin di browser: `npm run dev:start`, lalu
  buka <http://localhost:3000> (lihat `docs/website-tutorial.md`).

## Pengujian

```bash
npm run test:meionovel                                  # 18 tes offline pada source TypeScript
npm run build:full && npm run test:meionovel:compiled   # tes yang sama pada hasil build yang diunduh aplikasi
npx eslint plugins/indonesian/meionovel.ts
npx prettier --check plugins/indonesian/meionovel.ts
npm run check:plugin -- plugins/indonesian/meionovel.ts # uji ke situs asli (perlu akses ke meionovels.com)
```

Rincian tes dan batasannya ada di
[`scripts/meionovel-mocktest/README.md`](scripts/meionovel-mocktest/README.md).

## Publikasi dan memakainya di aplikasi LN Reader

Plugin hasil build diterbitkan ke branch `plugins/v3.0.0` (nama diambil dari
`version` di `package.json`). Ada dua cara; hasilnya sama.

### Cara A: dari HP, tanpa komputer (GitHub Actions)

Memakai [`docs/publish-from-github.yml`](docs/publish-from-github.yml). Workflow
ini hanya membutuhkan `GITHUB_TOKEN` bawaan GitHub, tanpa secret atau token
pribadi.

1. Buat repositori GitHub kosong. Agar aplikasi bisa mengunduh plugin dari
   `raw.githubusercontent.com`, repositori harus **Public**.
2. Di browser HP: **Add file → Upload files**, pilih `source.zip` (isi repo ini
   tanpa `.git` dan tanpa `.github/workflows`; browser membatasi 25 MiB per
   berkas; nama berkas bebas asalkan berakhiran `.zip`), lalu **Commit changes**
   langsung ke branch `main`.
3. **Add file → Create new file**, beri nama
   `.github/workflows/import-and-publish.yml`, tempel seluruh isi
   `docs/publish-from-github.yml`, lalu **Commit changes**.
4. Buka tab **Actions** dan tunggu run _Import source and publish plugins_
   selesai (beberapa menit). Run itu mengekstrak `source.zip` ke `main`,
   membangun plugin, menerbitkan `plugins/v3.0.0`, lalu menampilkan URL
   repositori plugin di ringkasan run. Jika gagal dengan "Permission denied",
   buka **Settings → Actions → General → Workflow permissions**, pilih **Read
   and write permissions**, lalu jalankan ulang run tersebut. Jika log menyebut
   `GH013` atau _secret_, GitHub menandai kunci API publik milik upstream di
   `plugins/english/wtrlab.ts`: buka URL `unblock-secret` yang tertera di log,
   izinkan, lalu jalankan ulang run tersebut.

`source.zip` dibuat dari repo ini dengan:

```bash
git archive --format=zip --prefix=lnreader-plugins-meionovel/ -9 \
  -o source.zip HEAD -- . ':!.github/workflows'
```

`GITHUB_TOKEN` tidak boleh membuat berkas di `.github/workflows`, karena itu
workflow dibuat manual pada langkah 3 dan tidak ikut di `source.zip`. Repo hasil
impor berisi satu commit tanpa riwayat upstream. Untuk menerbitkan ulang tanpa
perubahan, buka **Actions**, pilih workflow itu, lalu **Run workflow**.

### Cara B: dari komputer

1. Buat repositori **kosong** di GitHub (misalnya `lnreader-plugins-meionovel`,
   tanpa README/lisensi awal), lalu hubungkan dan unggah:

   ```bash
   git remote set-url origin https://github.com/<USERNAME>/<REPO>.git
   git push -u origin main
   ```

2. Terbitkan plugin hasil build ke branch `plugins/v3.0.0`. Skrip ini membangun,
   membuat branch itu, `push -f` ke `origin`, lalu kembali ke `main`. **Commit
   dulu semua perubahan lokal**, karena skrip memakai `checkout -f`.

   ```bash
   npm run publish:plugins
   ```

   Workflow bawaan upstream `.github/workflows/publish-plugins.yml` hanya
   berjalan untuk push ke branch `master` dan memerlukan secret
   `REPO_SCOPED_TOKEN`, jadi tidak aktif di sini. Untuk otomatisasi, salin
   `docs/publish-from-github.yml` ke `.github/workflows/` (Cara A, langkah 3);
   mendorong berkas workflow dari git memerlukan token dengan hak `workflow`.

### Memakainya di aplikasi

1. Di aplikasi LN Reader: **Settings → Repositories** (atau tab **Browse** →
   menu → **Repositories**) → **Add repository** → isi **Repo URL**:

   ```
   https://raw.githubusercontent.com/<USERNAME>/<REPO>/plugins/v3.0.0/.dist/plugins.min.json
   ```

2. Di tab **Browse**, pasang atau perbarui **MeioNovel** (versi 3.0.0). Jika
   repositori resmi juga terdaftar, aplikasi memakai plugin dari repositori yang
   **ditambahkan paling akhir** untuk id yang sama, jadi tambahkan repositori
   ini setelah yang resmi. Plugin lain di repositori ini berasal dari snapshot
   upstream 28 Nov 2026, jadi versinya bisa lebih lama daripada repositori
   resmi.

## Menyinkronkan dengan upstream

Repo dari ZIP lengkap (folder `.git` ikut) punya remote `upstream` yang menunjuk
ke repositori asli:

```bash
git fetch upstream
git merge upstream/master
```

Repo yang dibuat lewat Cara A tidak punya riwayat upstream. Tanpa commit induk
bersama, `git merge --allow-unrelated-histories upstream/master` menghasilkan
konflik di setiap berkas yang berbeda, jadi lebih mudah menerapkan ulang
perbaikan MeioNovel ke upstream terbaru lalu membuat `source.zip` baru.

## Yang sudah dan belum diverifikasi

Sudah (di lingkungan build, tanpa akses ke situs asli):

- `npm run build:full` sukses. Dari 374 plugin hanya `meionovel` yang berubah
  (2.4.2 → 3.0.0); 373 lainnya identik byte-per-byte dengan build upstream.
- 18 tes offline lulus pada source TypeScript, pada hasil build minified, dan
  pada hasil build minified dengan host aplikasi tanpa `@libs/pluginError`.
  Harness `check:plugin` bawaan repo lulus 4/4 terhadap situs tiruan.
- ESLint, Prettier, dan `vite build` (playground) bersih untuk berkas yang
  diubah; temuan lint/format di seluruh repo identik dengan upstream (semuanya
  di berkas lain).
- Modul yang di-`require` plugin (`cheerio`, `@libs/fetch`, `@libs/novelStatus`,
  `@libs/filterInputs`, `@libs/pluginError`) tersedia di host aplikasi LN Reader
  terbaru, dan aplikasi mendukung daftar chapter berhalaman.
- Workflow `docs/publish-from-github.yml` disimulasikan langkah demi langkah
  terhadap remote git lokal dalam tiga urutan (ZIP dulu, workflow dulu, dan edit
  setelah selesai): `source.zip` diekstrak ke `main`, `npm ci --omit=dev`,
  `npm run publish:plugins`, lalu hasilnya diperiksa. Isi `main` identik dengan
  repo ini (di luar `.github/workflows`), dan branch `plugins/v3.0.0` memuat 374
  plugin dengan hanya `meionovel` yang berbeda dari build upstream.

Belum (tidak bisa dilakukan dari lingkungan build):

- **Workflow di GitHub sungguhan.** Simulasi tidak mencakup `actions/checkout`,
  `actions/setup-node`, izin `GITHUB_TOKEN`, dan perlindungan push GitHub
  terhadap rahasia. Jika run pertama gagal, buka langkah yang bertanda merah di
  log dan baca pesannya.

- **Uji ke `meionovels.com` yang asli.** Situs itu tidak dapat dijangkau dari
  lingkungan build. Selektor HTML dan format respons `/baca/*` berasal dari
  pekerjaan penulisan plugin sebelumnya (dicatat di komentar kepala
  `meionovel.ts`) dan belum dicek ulang terhadap situs. Jalankan
  `npm run check:plugin -- plugins/indonesian/meionovel.ts` dari jaringan Anda,
  lalu buka satu novel dan satu chapter di aplikasi.
- **Chapter terkunci** (koin/Premium): tidak ada contoh nyata, jadi jalur ini
  hanya diuji dengan tiruan.
- **Tanpa WebView.** Plugin tidak memerlukan WebView selama situs melayani
  aplikasi secara normal. Jika situs menampilkan tantangan Cloudflare atau
  memblokir aktivitas otomatis, plugin melaporkannya dan situs perlu dibuka
  sekali lewat WebView (cookie dipakai bersama aplikasi). Plugin sengaja tidak
  mencoba melewati tantangan atau blokir itu.

---

_README upstream di bawah ini tidak diubah._

# LNReader Plugins

<p>
<img alt="Total number of available plugins" src="https://raw.githubusercontent.com/LNReader/lnreader-plugins/plugins/v3.0.0/total.svg">
<img alt="Open plugin requests" src="https://img.shields.io/github/issues/lnreader/lnreader-plugins/plugin%20request?color=success&label=plugin%20requests">
<img alt="Open bug reports" src="https://img.shields.io/github/issues/lnreader/lnreader-plugins/bug?color=red&label=bugs">
</p>

Community-driven plugin repository for [LNReader](https://github.com/LNReader/lnreader). This repository hosts plugins and manages related issues and requests.

## Quick Start

**Prerequisites:** Node.js >= 22

```bash
npm install
npm run dev:start
```

## Documentation

- **[Quick Start Guide](./docs/quickstart.md)** - Create your first plugin
- **[Plugin Development](./docs/docs.md)** - Complete API reference
- **[Testing Guide](./docs/website-tutorial.md)** - Test plugins using the web interface
- **[Live Check](./docs/testing.md)** - Required `npm run check:plugin` check before opening a PR
- **[Komga Plugin](./docs/komga-plugin.md)** - Self-hosted server integration

## Testing Methods

### Web Interface

```bash
npm run dev:start
```

Open [localhost:3000](http://localhost:3000) to test plugins interactively. See the [testing guide](./docs/website-tutorial.md) for details.

The issue-report panel uses `VITE_ISSUE_INDEX_URL` when set. Add it to `.env.local` to use another index URL:

```env
VITE_ISSUE_INDEX_URL=https://example.com/issue-index.min.json
```

If unset, the playground uses `https://raw.githubusercontent.com/LNReader/lnreader-plugins/issue-index/issue-index.min.json`.

Request or validation failures show an error with a Retry action. The playground does not use a bundled local snapshot.

### Mobile App

**From GitHub (Automated):**

Push your changes to the `master` branch. The [GitHub Action](./.github/workflows/publish-plugins.yml) automatically builds and publishes plugins to the `plugins` branch.

Add your repository URL to the app:

```
https://raw.githubusercontent.com/<username>/<repo>/plugins/<tag>/.dist/plugins.min.json
```

**From Localhost:**

```bash
npm run serve:dev
```

Add `http://10.0.2.2/.dist/plugins.min.json` (Android emulator) to the app. Requires `.env` configuration (see `.env.template`).

## Disclaimer

The developers are not affiliated with any content providers. If you are a non-aggregator website owner, you may request plugin removal via [Discord](https://discord.gg/QdcWN4MD63) or by [creating an issue](https://github.com/LNReader/lnreader-plugins/issues/new). Removed sites are added to the [blacklist](BLACKLIST.json).
