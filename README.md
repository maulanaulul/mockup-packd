# PACK-D Frontend Mockup v5

Mockup demo frontend PACK-D untuk halaman Report dengan tambahan:

- Submenu horizontal scrollable: **Berita Acara & Invoice** dan **Pencapaian Site**.
- Tabel transaksi 1-31 Mei 2026 per site dan vendor.
- Export **BA to PDF** dengan watermark PACKD APPS.
- Format Invoice Word premium dengan halaman 1 OCR resume: Breakfast, Lunch, Dinner, Unit Price, Amount.
- Confidential OCR sheet untuk token validasi tersembunyi.
- Upload validator demo:
  - confidential token wajib terbaca;
  - tanda tangan wajib terdeteksi oleh TTD detector;
  - jika token/TTD tidak ada, upload tertolak dan alert tampil.
- Resume dashboard perbandingan Qty PACK-D Apps vs Qty Invoice OCR, termasuk achievement.
- Monitoring Upload & Approval dengan kolom View Dokumen.
- Approval Administrator JIEP memakai modal untuk menampilkan Qty Apps PACK-D sebagai pembanding, deviasi qty, achievement, lalu lanjutkan angka OCR atau edit Qty/Harga sebelum approve.
- Menu Pencapaian Site sekarang memakai **resume per site**: ASMI, ARIA, dan KPCS diringkas langsung dari seluruh vendor pada masing-masing site.
- Pada Pencapaian Site tetap ada perbandingan **Qty Total Apps PACK-D**, **Qty Total Invoice OCR**, **Gap Qty**, dan **Achievement %**.
- Detail vendor tetap tersedia sebagai drill-down di bawah resume per site.

## Cara Menjalankan

Buka `index.html` langsung di browser.

## Sample Upload

Gunakan file di folder `docs`:

- `SAMPLE_VALID_UPLOAD_SIGNED_PACKD.txt` → lolos token dan TTD detector.
- `SAMPLE_UNSIGNED_TOKEN_VALID.txt` → token valid tetapi tertolak karena belum ada tanda tangan.
- `SAMPLE_INVALID_UPLOAD.txt` → tertolak karena token confidential tidak ada.

Untuk simulasi file PDF/JPG/PNG tanpa OCR backend, nama file dapat mengandung kata `VALID` dan `SIGNED` agar demo dianggap lolos.


## Update v6
- Kartu besar ASMI/ARIA/KPCS pada menu Pencapaian Site sudah dihapus.
- Pencapaian Site menampilkan ringkasan all site, tabel resume per site, dan detail vendor sebagai drill-down.
- Styling data pada menu Berita Acara & Invoice serta Pencapaian Site dibuat lebih ringan: bold dikurangi dan warna merah pada data diminimalkan.
