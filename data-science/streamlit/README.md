# Prototipe Dasbor Analitik Bisnis (Streamlit) & Strategi Integrasi Native

**Proyek:** Aisyah GYM Muslimah — Management, Token & Smart Reminder System (Tim Capstone A26-CS067)  
**Lokasi File:** `data-science/streamlit/dashboard_app.py`  
**Peran:** Prototipe analitik, eksplorasi KPI, dan acuan spesifikasi dasbor bisnis dari Divisi Data Science untuk integrasi *native* ke aplikasi web produksi bersama tim Full-Stack.

---

## 1. Fitur Utama Prototipe (`dashboard_app.py`)

Prototipe ini dibangun menggunakan **Streamlit + Plotly** dan telah mencakup seluruh kebutuhan analitik bisnis UMKM Aisyah Gym:
1. **Indikator Bisnis (5 Kartu KPI Utama):** Total Member, Membership Aktif, Akan Habis (*Follow-up*), Pendapatan Lunas (`PAID`), dan Risiko Tinggi (*Aktif* vs *Total Historis*).
2. **Filter Bisnis Interaktif (*Sidebar*):** Rentang Tanggal, Kategori Paket (`BUNDLING`, `GYM_REGULER`, `PT_TOPUP`), Status Membership, Level Risiko Renewal (`RENDAH`, `SEDANG`, `TINGGI`), dan Status Booking PT.
3. **Pembaruan Data Dinamis:** Mendukung **Unggah File (CSV / Excel)** untuk memperbarui tabel operasional tertentu serta **Koneksi Langsung ke Database PostgreSQL** (`psycopg2`).
4. **Prioritas Data UMKM & Anti-PII:** Memprioritaskan data primer UMKM (via koneksi PostgreSQL atau unggahan file) dengan *fallback* dataset sintetis terkalibrasi di `data/cleaned/*.csv`, serta penyamaran nomor telepon (`mask_phone`) dan penggunaan `user_ref` saat ekspor CSV.

---

## 2. Mengapa Streamlit Tidak Disematkan Langsung (`<iframe>`) ke Website?

Meskipun prototipe Streamlit ini berjalan penuh dan interaktif, tim Data Science dan Full-Stack menyepakati untuk **tidak menempelkan Streamlit secara langsung via `<iframe>`** ke dalam aplikasi web utama, melainkan mengintegrasikan seluruh metrik dan visualisasinya secara **native** di antarmuka **React.js + Express.js + PostgreSQL**. Keputusan arsitektur ini didasarkan pada tiga alasan teknis dan operasional:

1. **Ketergantungan Layanan & Port Aktif (`8501`):** Penyematan `<iframe>` mewajibkan *server* dan *port* Streamlit selalu menyala secara terpisah di luar *server* aplikasi utama. Pada layanan *hosting* gratis (seperti Streamlit Community Cloud), aplikasi yang tidak diakses dalam beberapa waktu otomatis masuk ke mode *sleep* (*cold-start*), sehingga berisiko menyebabkan dasbor gagal termuat atau *loading* sangat lama saat dibutuhkan.
2. **Menghindari Redundansi & Masalah UX:** Seluruh indikator bisnis utama telah dibangun secara *native* di halaman Admin React.js. Memaksakan *embed* Streamlit akan menimbulkan tampilan ganda yang redundan, inkonsistensi gaya visual, serta *double scrollbar* saat dibuka di layar ponsel.
3. **Kenyamanan Operasional UMKM & Sinkronisasi *Real-Time*:** Admin Aisyah Gym cukup login di satu aplikasi web terpadu yang ringan, responsif, selalu aktif 24/7 bersama layanan utama, dan membaca perubahan transaksi, saldo token, serta hasil prediksi risiko AI langsung dari 14 tabel PostgreSQL secara *real-time*.

---

## 3. Matriks Keterlacakan: Prototipe Streamlit → Web Admin React.js

Tabel berikut membuktikan keselarasan 1-ke-1 antara spesifikasi KPI yang dirancang pada `dashboard_app.py` dan implementasi *native* oleh tim Full-Stack:

| Komponen Prototipe Streamlit (`dashboard_app.py`) | Implementasi Native di Web Produksi (`frontend/` & `backend/`) | Keselarasan Logika & Sumber Data |
| :--- | :--- | :--- |
| **5 Kartu KPI Utama** (Total Member, Membership Aktif, Akan Habis, Pendapatan Lunas, Risiko Tinggi) | `DashboardPage` (`frontend/src/admin/AdminPages.jsx`) & `GET /api/v1/admin/dashboard` (`backend/src/modules/admin/admin.repository.js`) | Sama-sama menghitung `AKTIF + AKAN_HABIS`, `status = 'PAID'`, dan `role = 'USER'` dari 14 tabel PostgreSQL. |
| **Tab 1 — Tren Pendapatan, Komposisi Kategori & Metode Bayar** | `DashboardPage` (Grafik Batang 14 hari), `ReportsPage` (Grafik Batang 6 bulan & Komposisi Kategori), `PaymentsPage` (Metode Bayar & Log Midtrans) | Agregasi nominal `payments` / `orders` berstatus `PAID` berdasarkan `category` paket dan metode *Payment Gateway*. |
| **Tab 2 — Status Membership, Risiko AI & Daftar Prioritas Follow-up** (+ Ekspor CSV) | `DashboardPage` (*Donut Chart* Status Membership interaktif + Tabel Prioritas ber-*badge* `risk.level` & `score%`), `MembersPage`, `RemindersPage`, serta `GET /api/v1/admin/risk-monitor` | Menggunakan ENUM baku yang sama (`AKTIF`, `AKAN_HABIS`, `KEDALUWARSA` dan `RENDAH`, `SEDANG`, `TINGGI`) beserta pengurutan prioritas. |
| **Tab 3 — Rekap Sesi Private PT per Trainer** (*Grouped Bar Chart*) | `ReportsPage` (Grafik Batang Bertumpuk per Trainer) & `BookingsPage` (Filter tanggal, trainer, status) | Mengelompokkan `pt_bookings` per pelatih wanita pada 4 status: `COMPLETED`, `BOOKED`, `NO_SHOW`, `CANCELLED`. |
| **Pembaruan Data & Ekspor CSV** (Koneksi PostgreSQL + Unduh CSV) | Koneksi *live* Express.js ↔ PostgreSQL di seluruh halaman Admin + tombol **Unduh CSV** di `ReportsPage` | Sumber data tunggal (SSOT `data/sql/schema.sql`) sehingga setiap pembaruan transaksi langsung memperbarui grafik. |

---

## 4. Perbandingan Visual (*Side-by-Side*)

*(Opsional: tambahkan tangkapan layar `preview_streamlit.png` dan `web_admin_integrated.png` di folder ini agar bukti penyelarasan langsung terlihat di GitHub.)*

| Prototipe Analitik Data Science (Streamlit) | Implementasi Native Web Admin (React.js + PostgreSQL) |
| :---: | :---: |
| ![Prototipe Streamlit](preview_streamlit.png) | ![Dasbor Web Admin](web_admin_integrated.png) |
| *Eksplorasi KPI, filter bisnis, unggah CSV/Excel, dan koneksi DB lokal.* | *Integrasi native pada `DashboardPage` & `ReportsPage`.* |

---

## 5. Cara Menjalankan Prototipe Secara Lokal

1. Pastikan berada di direktori `data-science/` dan dependensi sudah terpasang:
   ```bash
   cd data-science
   pip install -r requirements.txt
   ```
   *(Pastikan `streamlit`, `pandas`, `plotly`, `openpyxl`, dan `psycopg2-binary` terpasang.)*

2. Jalankan aplikasi Streamlit:
   ```bash
   streamlit run streamlit/dashboard_app.py
   ```
   > **Catatan Path:** Karena `dashboard_app.py` berada di dalam subfolder `streamlit/`, pastikan baris `BASE_DIR` pada file tersebut menggunakan `Path(__file__).resolve().parent.parent` agar folder `data/cleaned/` dan `backend/.env` tetap terbaca otomatis.