# Sigap · Asisten WhatsApp AI untuk toko online

> **Toko tutup, chat tetap dibalas. Pesanan tetap masuk.**

Sigap adalah demo asisten WhatsApp untuk toko online. Pelanggan bertanya soal stok, warna, dan ongkir, memesan, lalu membayar dari tagihan, semuanya di dalam chat. Di sebelahnya ada dashboard pemilik yang memperlihatkan chat, pesanan, pembayaran, dan stok bergerak secara langsung.

**Demo:** https://sigap.adfastones.com (mode AI aktif, otomatis pindah ke mode cepat saat kuota AI habis)

Tokonya, **Rinai Hijab** (Malang), adalah toko fiktif. Produk, pelanggan, dan pesanannya juga fiktif. Asistennya sungguhan dan bisa langsung dicoba.

![Sigap: simulasi WhatsApp dan dashboard pemilik](docs/screenshots/01_desktop.png)

## 🇬🇧 In English

Sigap is a WhatsApp AI assistant demo for online shops. Customers ask about stock, colours and shipping, order, and pay from the invoice inside the chat, while the owner dashboard shows chats, orders, payments and stock update live. A one-minute guided demo plays the whole journey in five parts, and every part can also be tried by hand. The shop (Rinai Hijab, Malang) is fictional; the assistant is real. The AI only proposes actions; prices, stock, shipping and totals are always computed by the shop engine, and an order only turns to paid when the (simulated) payment gateway reports the money. Without an API key it runs in a rule-based quick mode. ENG | ID toggle in the top bar.

## Yang bisa dicoba

| Di HP (pelanggan) | Di dashboard (pemilik) |
| --- | --- |
| “Pashmina sage masih ada?” → kartu produk dengan foto dan stok tiap warna | **Ringkasan:** antrean “Perlu ditangani”, angka hari ini, dan aktivitas langsung |
| “Mau 2 ya kak, sama inner hitam 1” → masuk keranjang | **Inbox:** semua chat, termasuk yang masuk semalam, dengan langkah Sigap di balik tiap balasan |
| “Ongkir ke Medan?” → ongkir per kg dan estimasi hari | **Pesanan:** detail, alamat, riwayat status, dan label kirim |
| Checkout → nama → alamat → QRIS / transfer / COD | **Kemas** dan **Kirim** → pelanggan langsung dapat kabar dan nomor resi |
| **Bayar sekarang** di tagihan → simulasi payment gateway → status Lunas | Ingatkan pelanggan, tandai lunas manual, atau batalkan (stok kembali) |
| “Sudah bayar kak” tanpa membayar → dicek, tidak langsung dipercaya | **Stok:** ubah angka, lalu tanyakan lagi di chat |
| “Saya mau komplain” → diteruskan ke admin | **Ambil alih chat**, balas sebagai admin, lalu kembalikan ke Sigap |
| Bahasa Inggris juga dipahami | **Aturan:** COD, gratis ongkir, dan harga reseller, masing-masing dengan tombol uji |

<img src="docs/screenshots/02_mobile.png" width="300" alt="Sigap di HP: kartu produk dengan stok tiap warna">

Tombol **Putar demo 1 menit** memainkan seluruh alur dalam lima bagian: tanya stok, pesan, bayar, kemas dan kirim, lalu saat chat butuh manusia. Setiap bagian bisa diputar sendiri, dan semuanya juga bisa dicoba dengan mengetik.

Di bawah demo ada tiga bagian penjelasan yang ikut interaktif: **Di balik satu pesan** (dari pesan pelanggan, ke aksi, ke jawaban sistem toko), **Pengaman** dengan tombol uji, dan perbandingan demo dengan toko sungguhan.

## Cara kerjanya

```
pesan pelanggan
   │
   ├─ mode AI (Groq, kalau GROQ_API_KEY diisi)
   │     model membaca katalog + stok + aturan toko,
   │     menulis balasan dan MENGUSULKAN aksi (JSON schema ketat)
   │
   └─ mode cepat (tanpa kunci / saat AI sibuk)
         aturan kata kunci bahasa Indonesia dan Inggris
   │
   ▼
mesin toko (src/lib/engine.ts)
   memeriksa dan menjalankan aksi: keranjang, stok, ongkir,
   checkout, pembayaran, serah ke admin
   │
   ▼
balasan + kartu (produk, keranjang, ongkir, tagihan, status)
```

Prinsip yang dipegang:

- **Angka tidak dikarang.** Model hanya mengusulkan aksi. Harga, stok, ongkir, diskon, dan total selalu dihitung oleh mesin toko. Kalau aksi gagal (misalnya stok habis), kalimat dari mesin menggantikan janji model.
- **Lunas hanya jika dana masuk.** Pelanggan yang menulis “sudah bayar” tidak mengubah status. Status berubah saat payment gateway (di demo ini simulasinya) melaporkan pembayaran.
- **Selalu ada jalan ke manusia.** Komplain, pesanan custom, dan permintaan bicara dengan admin langsung ditandai di dashboard.
- **Tetap jalan saat AI sibuk.** Kalau semua model terkena batas pemakaian, mode cepat menjawab tanpa jeda. Satu pesan = satu permintaan ke model, dengan urutan cadangan `gpt-oss-120b` → `gpt-oss-20b` → `qwen3.8-27b`.
- **Tidak ada data yang disimpan di server.** Percakapan, pesanan, dan stok demo tinggal di browser pengunjung (`localStorage`). Server hanya mencatat mode dan model yang menjawab, bukan isi chat.

## Struktur

```
src/
  data/catalog.ts     katalog: 9 produk, varian warna/ukuran, stok awal
  data/store.ts       jam admin, zona ongkir, pembayaran, FAQ
  lib/nlu.ts          membaca produk, warna, ukuran, jumlah, kota
  lib/engine.ts       aturan toko: harga, stok, checkout, pembayaran, status pesanan
  lib/quick.ts        mode cepat + penggabungan balasan AI dengan mesin
  lib/ai.ts           prompt, schema JSON, validasi aksi, panggilan Groq
  lib/notify.ts       kabar status dan pengingat untuk pelanggan
  lib/trace.ts        langkah di balik satu balasan, dalam bahasa manusia
  lib/log.ts          catatan aktivitas untuk dashboard
  lib/tour.ts         naskah demo satu menit (ID dan EN)
  lib/seed.ts         chat "semalam" untuk isi dashboard
  app/api/chat        endpoint AI (cek Origin + batas 30 pesan / 10 menit)
  components/         Phone (simulasi WhatsApp), ChatCards, Tour, Sections
  components/console  dashboard: Ringkasan, Inbox, Pesanan, Stok, Aturan
public/products/      foto produk (640 px dan 200 px per warna)
tests/                43 tes (node:test)
```

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 43 tes
npm run typecheck
```

Mode AI bersifat opsional. Salin `.env.example` menjadi `.env.local` lalu isi `GROQ_API_KEY` (kunci gratis dari [console.groq.com](https://console.groq.com/keys)). Tanpa kunci, demo tetap berjalan penuh dengan mode cepat.

## Versi nyata

Demo ini sengaja berjalan di browser. Untuk toko sungguhan, bagian yang diganti:

- **Kanal:** WhatsApp Business Platform (Cloud API) dengan nomor toko sendiri, pesan status memakai template resmi.
- **Data:** stok dan pesanan dari Google Sheets, sistem kasir, atau database toko.
- **Pembayaran:** QRIS dan virtual account lewat payment gateway, konfirmasi lewat webhook.

QRIS, nomor VA, dan dompet di demo ini hanya contoh. Tidak ada uang yang berpindah.

## Aset

- **Foto produk** dirender dari scan kain [Poly Haven](https://polyhaven.com) (CC0): crepe georgette, cotton jersey, bi-stretch, stretch poplin, terlenka, crepe satin, rough linen, dan knitted fleece.
- **Font:** [Archivo](https://github.com/Omnibus-Type/Archivo) dan [IBM Plex Mono](https://github.com/IBM/plex), keduanya SIL Open Font License 1.1. Di dalam simulasi WhatsApp dipakai font sistem, seperti aplikasi aslinya.

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE). Proyek konsep oleh [ADFA STONES](https://adfastones.com/?ref=sigap-wa).
