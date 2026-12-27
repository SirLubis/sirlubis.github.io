# Website Portofolio

Website portofolio bergaya desktop komputer lama (Frutiger Aero), dalam tujuh bahasa: Indonesia, Inggris, Jepang, Mandarin, Spanyol, Portugis, dan Hindi. Dibuat dengan [Astro](https://astro.build/), tanpa pelacak, iklan, atau database.

Setiap bahasa punya dua tampilan:

- **Desktop** di `/id/`: nyalakan komputer, masuk, lalu buka jendelanya.
- **Versi ringkas** di `/id/ringkas/`: satu halaman biasa, terbaca juga tanpa JavaScript.

## Menjalankan di komputer

Butuh [Node.js](https://nodejs.org/) versi 26. Di folder ini, jalankan:

| Perintah | Gunanya |
| --- | --- |
| `npm install` | Memasang yang dibutuhkan. Cukup sekali. |
| `npm run dev` | Melihat website sambil mengubah isinya. Buka alamat yang muncul. |
| `npm test` | Tes cepat. Jalankan sebelum menerbitkan. |
| `npm run test:e2e` | Tes lengkap di browser. Butuh Microsoft Edge. |
| `npm run build` | Membuat website jadi di folder `dist`. |

## Mengubah isi

Cara menambah karya, foto, CV, dan kontak ada di [TAMBAH-KARYA.md](TAMBAH-KARYA.md).

| Yang diubah | Tempatnya |
| --- | --- |
| Karya dan profil | `src/content/` |
| Teks tombol dan menu tiap bahasa | `src/i18n/ui/` |
| Warna dan tampilan | `src/styles/aero.css` |
| Foto latar dan ikon | `scripts/`, asalnya di [docs/kredit-foto.md](docs/kredit-foto.md) |

## Menerbitkan ke GitHub Pages

**Baca dulu:** semua isi repository publik bisa dilihat siapa saja, termasuk karya yang masih draf, file yang sudah dihapus, dan alamat email di setiap commit.

Sekali di awal:

1. Di GitHub, buat repository baru bernama `NAMA-AKUN.github.io`, dengan nama akun GitHub. Pilih **Public**, dan jangan centang pilihan menambah README.
2. Buka **Settings > Pages**. Di bagian **Source**, pilih **GitHub Actions**.
3. Unggah branch `main`. Ganti `NAMA-AKUN` dengan nama akun GitHub:

   ```sh
   git remote add origin https://github.com/NAMA-AKUN/NAMA-AKUN.github.io.git
   git push -u origin main
   ```

4. Buka tab **Actions** dan tunggu tanda centang hijau. Websitenya ada di `https://NAMA-AKUN.github.io/`.

Setelah itu, setiap perubahan yang di-push ke `main` terbit sendiri. Tes dijalankan dulu. Jika ada yang gagal, website lama tetap tampil.

Alamat website mengikuti nama akun dan nama repository. Repository dengan nama lain, misalnya `portofolio`, tampil di `https://NAMA-AKUN.github.io/portofolio/`. Jika websitenya memakai alamat lain, isi variabel `SITE_URL` di **Settings > Secrets and variables > Actions > Variables**, misalnya `https://nama.github.io`, tanpa nama folder.

### Kalau gagal

- **Tanda silang di langkah "Tes, lalu buat website":** buka langkah itu. Pesannya menyebut file dan bagian yang salah.
- **Tanda silang di langkah "Terbitkan":** biasanya langkah 2 belum dilakukan. Lakukan, lalu tekan **Re-run all jobs**.
