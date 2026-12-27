# Menambah, menyembunyikan, dan menghapus karya

Satu karya = satu file di folder `src/content`. Setelah mengubah file, jalankan `npm run dev` dan buka alamat yang muncul di terminal untuk melihat hasilnya.

| Yang diisi | Tempatnya |
| --- | --- |
| Proyek | `src/content/projects/` |
| Karya visual untuk Galeri | `src/content/gallery/` |
| Profil, pendidikan, keahlian, pengalaman, sertifikat, kontak | `src/content/profile/profile.yaml` |
| Semua gambar | `src/content/gambar/` |
| CV untuk pengunjung (PDF) | `public/` |

## Menambah proyek

1. Simpan gambarnya di `src/content/gambar/`, misalnya `peta-sungai.png`.
2. Buat file baru di `src/content/projects/`, misalnya `peta-sungai.yaml`. Nama file menjadi alamat halamannya: `/id/proyek/peta-sungai/`. Pakai huruf kecil dan tanda hubung, tanpa spasi.
3. Salin isi berikut, lalu ganti teksnya:

```yaml
title:
  id: "Peta Sungai"
  en: "River Map"
goal:
  id: "Masalah yang ingin diselesaikan."
role:
  id: "Bagian yang Anda kerjakan."
result:
  id: "Hasil akhirnya."
challenge:
  id: "Kendala dan cara Anda menyelesaikannya."
tools: ["QGIS"]
images:
  - src: "../gambar/peta-sungai.png"
    alt:
      id: "Apa yang terlihat di gambar, untuk orang yang tidak bisa melihatnya"
demoUrl: "https://example.com/"
repoUrl: "https://github.com/nama/proyek"
kind: peta
location:
  place:
    id: "Bogor"
  lat: -6.6
  lon: 106.8
featuredOrder: 2
published: true
group: false
```

- Teks `id` (bahasa Indonesia) wajib diisi. Bahasa lain (`en`, `ja`, `zh`, `es`, `pt`, `hi`) boleh menyusul. Selama kosong, pengunjung melihat teks Inggris, lalu Indonesia.
- Hapus baris `demoUrl`, `repoUrl`, `kind`, `location`, atau `featuredOrder` jika tidak dipakai.
- `summary` (opsional) adalah keterangan pendek di menu Start, paling enak kalau di bawah 30 huruf, misalnya `summary:` lalu `id: "Peta sungai Ciliwung"`. Tanpa `summary`, yang tampil jenis karyanya.
- `kind` adalah jenis karya di panel kiri jendela: `website`, `game`, atau `peta`. Jenis yang belum ada karyanya tidak tampil.
- `location` menaruh titik merah di bola dunia pada desktop. Tanpa `location`, karyanya tidak ada di bola dunia. `lat` adalah lintang (selatan memakai tanda minus) dan `lon` adalah bujur. Cara mendapatkannya: klik kanan sebuah titik di Google Maps, dua angka teratas adalah lintang dan bujur.
- `icon` (opsional) adalah gambar kecil untuk pintasan di desktop dan panel bawah Karya Unggulan, misalnya `icon: "../gambar/ikon-sungai.png"`. Pakai gambar persegi berlatar transparan, minimal 192 x 192 piksel. Tanpa `icon`, karyanya tidak punya pintasan di desktop, dan panel bawahnya memakai gambar folder.
- Tiga proyek dengan `featuredOrder` terkecil masuk Karya Unggulan.
- Gambar pertama menjadi gambar pratinjau saat tautannya dibagikan.

### Supaya proyeknya bercerita lebih banyak

Empat bagian ini opsional, dan ditulis di file proyek yang sama. Isi hanya yang benar dan bisa Anda buktikan.

```yaml
figures:
  - value: 97
    label:
      id: "kos terdata"
features:
  - title:
      id: "Cek tanjakan"
    note:
      id: "Grafik ketinggian tiap rute."
steps:
  - id: "Langkah pertama yang Anda kerjakan."
  - id: "Langkah berikutnya."
findings:
  - title:
      id: "Jaraknya sama, waktunya beda lima menit"
    note:
      id: "Satu atau dua kalimat, dengan angka dari datamu sendiri."
```

- `figures` adalah angka di bawah gambar. Tiga atau empat angka sudah cukup.
- `features` adalah daftar "Yang bisa dilakukan".
- `steps` adalah urutan "Cara kerjanya".
- `findings` adalah "Yang ditemukan". Temuan pertama juga tampil di versi ringkas, menggantikan `result`.

### Gambar tambahan

Gambar pertama di `images` adalah gambar utama. Gambar berikutnya harus diberi tahu letaknya, dengan `step`, `place`, atau keduanya:

```yaml
images:
  - src: "../gambar/peta-sungai.png"
    alt:
      id: "Gambar utama"
  - src: "../gambar/peta-sungai-survei.png"
    step: 1
    place: ringkas
    alt:
      id: "Apa yang terlihat di gambar"
    caption:
      id: "Keterangan pendek"
```

- `step: 1` menaruh gambarnya di samping langkah pertama pada `steps`, sebagai buktinya. Satu langkah satu gambar.
- `place` menentukan tempat yang memakai gambar itu: `unggulan` (jendela Karya Unggulan), `ringkas` (versi ringkas dan posternya), atau `gadget` (bilah kanan desktop). Tempat yang tidak punya gambar khusus memakai gambar utama.
- Pakai gambar 16:9, minimal 1600 x 900 piksel.

Peta dan grafik Kost For You digambar dari datanya sendiri dengan `node scripts/peta-kos.mjs`, Peta Batimetri dengan `node scripts/peta-batimetri.mjs "<folder data praktikumnya>"`, Peta Rawan Banjir dengan `node scripts/peta-banjir.mjs`, dan Jangkauan Mal Slawi dengan `node scripts/mal-slawi.mjs` (dua yang terakhir perlu QGIS dan Excel; caranya di awal filenya).

## Menambah karya ke Galeri

Buat file baru di `src/content/gallery/`:

```yaml
category: peta
title:
  id: "Judul karya"
alt:
  id: "Apa yang terlihat di gambar"
src: "../gambar/nama-gambar.png"
published: true
group: false
```

Pilihan `category`: `website`, `game`, `peta`, `foto-udara`, `lapangan`, `poster`, `desain`.

- `note` (opsional) adalah keterangan di bawah judulnya, misalnya untuk siapa dan tahun berapa.
- Urutan tampilnya mengikuti nama filenya, jadi beri nomor: `desain-13-nama.yaml`.
- Gambarnya boleh tegak atau mendatar. Lebar 1080 piksel sudah cukup.

## Karya kelompok

Tulis `group: true`. Karya tetap tersembunyi sampai Anda menambahkan `groupPermission: true`. Lakukan itu setelah teman sekelompok mengizinkan. Pengunjung akan melihat tanda "Karya kelompok".

## Menyembunyikan dan menghapus

- **Menyembunyikan:** ubah `published: true` menjadi `published: false`.
- **Menghapus:** hapus file `.yaml`-nya. Hapus juga gambarnya jika tidak dipakai karya lain.

Karya yang disembunyikan tidak tampil di website, tetapi filenya tetap terlihat jika kode ini disimpan di repository GitHub publik. Riwayat Git juga menyimpan file yang sudah dihapus. Jangan menaruh sesuatu yang rahasia di sini.

## Mengisi profil

Buka `src/content/profile/profile.yaml`. Contoh satu pengalaman:

```yaml
experience:
  - organization: "Nama organisasi"
    about:
      id: "Kepanjangan atau penjelasan singkatnya."
    roles:
      - period: "2025"
        title:
          id: "Ketua"
        unit: "Divisi Acara"
        description:
          id: "Apa yang Anda kerjakan."
```

Tulis perannya dari yang terbaru. `about`, `unit`, dan `description` boleh dihapus. Di desktop, pengalaman tampil di jendela Tentang Saya.

`seeking` adalah bidang magang yang dicari. Tampil di Tentang Saya, Kontak, kepala versi ringkas, dan balon kecil di desktop. Hapus bagiannya di `profile.yaml` kalau sudah tidak mencari.

Contoh satu keahlian:

```yaml
skills:
  - name:
      id: "Pemetaan web"
    note:
      id: "Apa yang bisa Anda buat dengan keahlian ini."
    tools: ["Leaflet", "MapLibre"]
    works: ["kost-for-you"]
    picture: "../gambar/kost-for-you-zona.jpg"
```

`works` adalah nama file proyek yang membuktikannya, tanpa `.yaml`. Kalimat pembuka di atas daftar keahlian diambil dari `method`.

Contoh satu pendidikan:

```yaml
education:
  - institution: "Nama kampus atau sekolah"
    program:
      id: "Nama jurusan"
    period:
      id: "2024 - sekarang"
    note:
      id: "Fakultas, kegiatan, atau perkiraan lulus."
```

Tulis dari yang terbaru. `program`, `period`, dan `note` boleh dihapus. Tempat kuliah muncul di bola dunia kalau pendidikannya punya `location`, dengan cara tulis yang sama seperti pada proyek.

`apps` adalah aplikasi yang biasa dipakai, misalnya `apps: ["Canva", "Figma"]`. Alat yang sudah ditulis di file karya tidak perlu diulang.

Folder "Yang saya buat" di Tentang Saya terisi sendiri dari karya dan Galeri.

"Sedang belajar" di Tentang Saya diambil dari `learning`. Ubah teksnya kalau yang sedang Anda pelajari berganti, atau hapus bagian itu supaya barisnya hilang.

Ikon yang isinya kosong otomatis tidak tampil. Isi yang bertanda `sample: true` hanya untuk pengujian dan tidak pernah tampil di website asli.

Untuk mengganti CV, simpan CV Word sebagai PDF, lalu timpa file di `public/` dengan nama yang sama. Setelah itu jalankan `powershell -ExecutionPolicy Bypass -File scripts/pratinjau-cv.ps1`, supaya gambar lembar CV di bagian Kontak ikut berganti. Yang dipasang harus versi tanpa nomor telepon. Versi dengan nomor telepon cukup disimpan di folder `cv/`, yang tidak ikut Git.

Jangan mencantumkan NPM, nomor telepon, atau alamat rumah, termasuk di dalam file CV.

## Kalau muncul error

Pesan error menyebut nama file dan bagian yang salah. Penyebab yang paling sering:

- Spasi di awal baris tidak sejajar. Pakai dua spasi, jangan tombol Tab.
- Tanda kutip penutup hilang.
- Nama kolom salah ketik, misalnya `publised`.
- Nama gambar tidak sama persis dengan nama filenya.
