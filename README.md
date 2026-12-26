# Sigap · Asisten WhatsApp AI untuk toko online

> **Toko tutup, chat tetap dibalas. Pesanan tetap masuk.**

Sigap adalah demo asisten WhatsApp untuk toko online. Pelanggan bertanya soal stok, warna, dan ongkir, lalu memesan sampai tagihan QRIS keluar, semuanya di dalam chat. Di sebelahnya ada dashboard pemilik yang memperlihatkan chat, pesanan, dan stok bergerak secara langsung.

**Demo:** https://sigap.adfastones.com (mode AI aktif, otomatis pindah ke mode cepat saat kuota AI habis)

Tokonya, **Rinai Hijab** (Malang), adalah toko fiktif. Produk, pelanggan, dan pesanannya juga fiktif. Asistennya sungguhan dan bisa langsung dicoba.

![Sigap: simulasi WhatsApp dan dashboard pemilik](docs/screenshots/01_desktop.png)

## 🇬🇧 In English

Sigap is a WhatsApp AI assistant demo for online shops. Customers ask about stock, colours and shipping, then order all the way to a QRIS invoice inside the chat, while the owner dashboard shows chats, orders and stock update live. The shop (Rinai Hijab, Malang) is fictional; the assistant is real. The AI only proposes actions; prices, stock, shipping and totals are always computed by the shop engine. Without an API key it runs in a rule-based quick mode. ENG | ID toggle in the top bar.

## Yang bisa dicoba

| Di HP (pelanggan) | Di dashboard (pemilik) |
| --- | --- |
| “Pashmina sage masih ada?” → kartu produk dengan stok tiap warna | Inbox semua chat, termasuk yang masuk semalam |
| “Mau 2 ya kak, sama inner hitam 1” → masuk keranjang | Pesanan baru muncul seketika, lengkap dengan status |
| “Ongkir ke Medan?” → ongkir per kg dan estimasi hari | Klik **Kemas** / **Kirim + resi** → pelanggan langsung dapat kabar |
| Checkout → nama → alamat → QRIS / transfer (kode unik) / COD | Stok berkurang otomatis, bisa diubah, dan langsung dipakai bot |
| “Saya mau komplain” → diteruskan ke admin | **Ambil alih chat** dan balas sebagai admin |
| Bahasa Inggris juga dipahami | Atur COD, gratis ongkir, dan harga reseller tanpa ubah kode |

Tombol **Putar skenario** memainkan satu alur lengkap (cek stok → order → bayar → dikemas → dikirim) dalam sekitar satu menit.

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
- **Selalu ada jalan ke manusia.** Komplain, pesanan custom, dan permintaan bicara dengan admin langsung ditandai di dashboard.
- **Tetap jalan saat AI sibuk.** Kalau semua model terkena batas pemakaian, mode cepat menjawab tanpa jeda. Satu pesan = satu permintaan ke model, dengan urutan cadangan `gpt-oss-120b` → `gpt-oss-20b` → `qwen3.8-27b`.
- **Tidak ada data yang disimpan di server.** Percakapan, pesanan, dan stok demo tinggal di browser pengunjung (`localStorage`). Server hanya mencatat mode dan model yang menjawab, bukan isi chat.

## Struktur

```
src/
  data/catalog.ts     katalog: 9 produk, varian warna/ukuran, stok awal
  data/store.ts       jam admin, zona ongkir, pembayaran, FAQ
  lib/nlu.ts          membaca produk, warna, ukuran, jumlah, kota
  lib/engine.ts       aturan toko: harga, stok, checkout, status pesanan
  lib/quick.ts        mode cepat + penggabungan balasan AI dengan mesin
  lib/ai.ts           prompt, schema JSON, validasi aksi, panggilan Groq
  lib/seed.ts         chat "semalam" untuk isi dashboard
  app/api/chat        endpoint AI (cek Origin + batas 30 pesan / 10 menit)
  components/         Phone (simulasi WhatsApp), Console (dashboard)
tests/                38 tes (node:test)
```

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 38 tes
npm run typecheck
```

Mode AI bersifat opsional. Salin `.env.example` menjadi `.env.local` lalu isi `GROQ_API_KEY` (kunci gratis dari [console.groq.com](https://console.groq.com/keys)). Tanpa kunci, demo tetap berjalan penuh dengan mode cepat.

## Versi nyata

Demo ini sengaja berjalan di browser. Untuk toko sungguhan, bagian yang diganti:

- **Kanal:** WhatsApp Business Platform (Cloud API) dengan nomor toko sendiri, pesan status memakai template resmi.
- **Data:** stok dan pesanan dari Google Sheets, sistem kasir, atau database toko.
- **Pembayaran:** QRIS dan virtual account lewat payment gateway, konfirmasi lewat webhook.

QRIS dan nomor VA di demo ini hanya gambar contoh dan tidak bisa dipakai membayar.

## Lisensi

Hak cipta dilindungi, bukan open source. Lihat [LICENSE](LICENSE). Proyek konsep oleh [ADFA STONES](https://adfastones.com/?ref=sigap-wa).
