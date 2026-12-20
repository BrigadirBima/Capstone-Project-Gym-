# **Data Dictionary – Aisyah Gym**

## **Deskripsi**

Data Dictionary merupakan dokumentasi yang menjelaskan struktur, tipe data, nilai valid, dan fungsi setiap kolom yang digunakan dalam dataset Machine Learning pada proyek Aisyah Gym Management & Smart Reminder System.

Dataset ini digunakan untuk mendukung pengembangan model prediksi risiko keterlambatan perpanjangan keanggotaan (renewal).

## **Struktur Dataset Machine Learning**

Dataset Machine Learning terdiri dari 11 kolom. Sepuluh kolom pertama digunakan sebagai informasi fitur dan satu kolom terakhir digunakan sebagai label target pelatihan model.

| **No.** | **Nama Kolom** | **Tipe Data** | **Keterangan** |
| ------- | -------------- | ------------- | -------------- |
| 1       | member_ref     | String        | ID anonim anggota untuk pembagian dataset berdasarkan anggota. Tidak digunakan sebagai fitur model. |
| 2       |days_to_expiry  | Integer | Jumlah hari tersisa hingga masa aktif keanggotaan berakhir.
| 3       | total_due      | Integer | Total nominal pembayaran yang harus dilunasi dalam Rupiah. |
| 4       | is_paid        | Integer (Binary) | Status pembayaran: 1 jika lunas dan 0 jika belum lunas. |
| 5       | days_since_last_payment | Integer | Nullable | Jumlah hari sejak pembayaran terakhir hingga tanggal snapshot. Bernilai null jika belum lunas. |
| 6       | previous_late_payment_count | Integer | Jumlah siklus pembayaran sebelumnya yang mengalami keterlambatan. |
| 7       | renewal_count  | Integer | Jumlah siklus keanggotaan sebelumnya yang pernah dijalani anggota. |
| 8       | previous_late_renewal_count |Integer | Jumlah siklus sebelumnya yang mengalami keterlambatan perpanjangan.
| 9       | package_type   | String | Jenis paket keanggotaan, yaitu bulanan_reguler atau bulanan_pt. |
| 10      | payment_method | String | Metode pembayaran: transfer, cash, atau none. |
| 11      | renewed_after_expiry | Integer (Binary) | Label target: 1 jika terlambat memperpanjang atau tidak memperpanjang tepat waktu, dan 0 jika memperpanjang tepat waktu. |

## **Aturan Nilai Data**

Beberapa ketentuan yang digunakan dalam dataset:

- **days_to_expiry:** bernilai 7, 5, 2, atau 0.

- **total_due:** berupa nominal Rupiah tanpa simbol mata uang.

- **is_paid:** menggunakan nilai 1 atau 0.

- **days_since_last_payment:** menggunakan nilai 0 atau lebih, dan null jika anggota belum melunasi pembayaran.

- **previous_late_payment_count:** menggunakan bilangan bulat nonnegatif.

- **renewal_count:** menggunakan bilangan bulat nonnegatif.

- **previous_late_renewal_count:** menggunakan bilangan bulat nonnegatif.

- ** package_type:** menggunakan nilai bulanan_reguler atau bulanan_pt.

- **payment_method:** menggunakan nilai transfer, cash, atau none.

- **renewed_after_expiry:** menggunakan nilai 1 atau 0.

## **Ketentuan Penggunaan Data**

- **member_ref hanya** digunakan sebagai identitas anonim untuk pembagian dataset (GroupSplit) dan tidak dimasukkan sebagai fitur model.

- Kolom **renewed_after_expiry** merupakan label target pelatihan dan tidak dikirim dalam permintaan prediksi.

- Kolom **days_since_last_payment** harus bernilai null apabila anggota belum melakukan pelunasan pada tanggal snapshot.

- Jika **is_paid** bernilai 0, maka payment_method harus menggunakan nilai none.

- Data yang digunakan untuk pengembangan dan pengujian model merupakan data simulasi atau sintetis, bukan data asli anggota Aisyah Gym.

## **Catatan**

Dokumen ini menjadi acuan struktur dataset Machine Learning dan penyelarasan format data antara tim Data Science, Back-End, serta Generative AI.

Perubahan struktur atau aturan data perlu dikomunikasikan kepada anggota tim terkait agar proses integrasi tetap konsisten.
