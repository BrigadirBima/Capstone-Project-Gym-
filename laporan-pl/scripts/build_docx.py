"""Generator naskah Laporan PL bagian Bima Rizqy Prasurya (Front-End & UI/UX).
Jalankan: python laporan-pl/scripts/build_docx.py
Output : laporan-pl/Naskah_PL_Bima_Rizqy_Prasurya.docx
"""
import os
import re

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

BASE = os.path.join(os.path.dirname(__file__), "..")
IMG = os.path.join(BASE, "gambar")
OUT = os.path.join(BASE, "Naskah_PL_Bima_Rizqy_Prasurya.docx")

doc = Document()

# ------------------------------------------------------------------ format dasar
for s in doc.sections:
    s.page_height, s.page_width = Cm(29.7), Cm(21.0)
    s.top_margin, s.bottom_margin = Cm(3), Cm(3)
    s.left_margin, s.right_margin = Cm(4), Cm(3)

st = doc.styles["Normal"]
st.font.name = "Times New Roman"
st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
st.paragraph_format.line_spacing = 1.5
st.paragraph_format.space_after = Pt(0)

for lvl, size in ((1, 14), (2, 12), (3, 12)):
    hs = doc.styles[f"Heading {lvl}"]
    hs.font.name = "Times New Roman"
    hs.element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    hs.font.size = Pt(size)
    hs.font.bold = True
    hs.font.color.rgb = RGBColor(0, 0, 0)
    hs.paragraph_format.space_before = Pt(12)
    hs.paragraph_format.space_after = Pt(6)

TOKEN = re.compile(r"(\*\*[^*]+\*\*|\*[^*]+\*)")


def runs(p, text, size=None, color=None):
    for part in TOKEN.split(text):
        if not part:
            continue
        if part.startswith("**"):
            r = p.add_run(part[2:-2]); r.bold = True
        elif part.startswith("*"):
            r = p.add_run(part[1:-1]); r.italic = True
        else:
            r = p.add_run(part)
        if size:
            r.font.size = Pt(size)
        if color:
            r.font.color.rgb = color
    return p


def H(text, lvl=2):
    return doc.add_heading(text, level=lvl)


def P(text, indent=True, align=WD_ALIGN_PARAGRAPH.JUSTIFY):
    p = doc.add_paragraph()
    p.alignment = align
    if indent:
        p.paragraph_format.first_line_indent = Cm(1.25)
    return runs(p, text)


def SUB(text):
    """Sub-judul poin (a., b., 1., dst.)."""
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    return runs(p, f"**{text}**")


def LI(items, numbered=False):
    for i, t in enumerate(items, 1):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(1.0)
        p.paragraph_format.first_line_indent = Cm(-0.6)
        runs(p, (f"{i}. " if numbered else "•  ") + t)


def NOTE(text):
    """Catatan kerja (stabilo kuning) — HAPUS sebelum merge final."""
    p = doc.add_paragraph()
    r = p.add_run("[CATATAN] " + text)
    r.font.size = Pt(10)
    r.font.highlight_color = WD_COLOR_INDEX.YELLOW
    return p


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), hexcolor)
    tcPr.append(shd)


def CAPTION(text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(6)
    return runs(p, text, size=11)


def TABLE(caption, header, rows, widths=None, size=10):
    CAPTION(caption)  # judul tabel di ATAS tabel
    t = doc.add_table(rows=1, cols=len(header))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, h in enumerate(header):
        c = t.rows[0].cells[i]
        c.text = ""
        runs(c.paragraphs[0], f"**{h}**", size=size)
        c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        c.paragraphs[0].paragraph_format.line_spacing = 1.0
        shade(c, "E7D3DE")
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ""
            pp = cells[i].paragraphs[0]
            pp.paragraph_format.line_spacing = 1.0
            runs(pp, str(v), size=size)
    if widths:
        for row in t.rows:
            for i, w in enumerate(widths):
                row.cells[i].width = Cm(w)
    doc.add_paragraph()
    return t


def FIG(path, caption, width=14.0):
    if path and os.path.exists(path):
        doc.add_picture(path, width=Cm(width))
        doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
    else:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(f"[SISIPKAN TANGKAPAN LAYAR: {path}]")
        r.font.size = Pt(10); r.font.highlight_color = WD_COLOR_INDEX.YELLOW
    CAPTION(caption)  # judul gambar di BAWAH gambar


# ================================================================== HALAMAN AWAL
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
runs(p, "**NASKAH BAGIAN LAPORAN PRAKTEK LABORATORIUM (PL)**", size=14)
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
runs(p, "Aisyah Gym Management & Smart Reminder System — Tim Capstone A26-CS067")
p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
runs(p, "Penulis bagian: **Bima Rizqy Prasurya (24081010307)** — *Full-Stack / Front-End & UI/UX*")
doc.add_paragraph()
TABLE("Cakupan naskah ini (sesuai Panduan Tugas PL)",
      ["Lokasi di Laporan PL.docx", "Isi pada naskah ini"],
      [["BAB III — 3.2.1", "Tinjauan Pustaka porsi UI/UX & Figma, Front-End, UML (Use Case & Flowchart), Black-Box Testing"],
       ["BAB III — 3.2.2", "Gambar 3.2 Alur Bisnis, Gambar 3.3 Use Case, Tabel 3.1 FR, Tabel 3.2 BR, Desain UI/UX Figma, Katalog Produk"],
       ["BAB IV — 4.1", "Gambar 4.1 s.d. 4.9 tampilan antarmuka web + penjelasan fungsi halaman"],
       ["BAB IV — 4.1.1", "Keputusan Desain Antarmuka Ramah Pengelola UMKM Gym + Tabel 4.1 (porsi UI/UX)"],
       ["BAB IV — 4.2.3 & 4.3", "Tabel pengujian Black-Box sisi antarmuka + Hambatan & Solusi Front-End"],
       ["LAMPIRAN 4", "Ringkasan Panduan Penggunaan Aplikasi + Log Book pribadi + Daftar Pustaka porsi Bima"]],
      widths=[4.5, 9.5])
NOTE("Teks berstabilo kuning adalah catatan kerja/placeholder. Hapus semua catatan sebelum diserahkan ke Agus untuk merge. "
     "Kolom 'Hasil Aktual' dan 'Status' pada tabel Black-Box WAJIB diisi dari hasil uji nyata di browser (aturan anti-overclaim).")
doc.add_page_break()

# ================================================================== 3.2.1
H("3.2.1 Tinjauan Pustaka (Porsi UI/UX, Front-End, dan Pengujian Antarmuka)", 2)
NOTE("Sisipkan sub-bagian di bawah ini setelah porsi Data/EDA milik Agnesia (poin 1–3), lanjutkan penomoran mulai poin 4.")

SUB("4. Perancangan Antarmuka Pengguna (UI) dan Pengalaman Pengguna (UX)")
P("*User Interface* (UI) merupakan lapisan visual tempat pengguna berinteraksi dengan sistem, meliputi tata letak, warna, "
  "tipografi, ikon, dan komponen masukan. Adapun *User Experience* (UX) mencakup keseluruhan persepsi dan respons pengguna "
  "ketika menggunakan suatu produk, termasuk kemudahan, efisiensi, dan kepuasan. Garrett (2011) membagi perancangan UX ke dalam "
  "lima lapisan, yaitu *strategy*, *scope*, *structure*, *skeleton*, dan *surface*, sehingga keputusan visual selalu berangkat "
  "dari kebutuhan pengguna dan tujuan bisnis.")
P("Norman (2013) menekankan prinsip *visibility*, *feedback*, *affordance*, *mapping*, dan *consistency* agar pengguna dapat "
  "memahami cara kerja sistem tanpa instruksi panjang. Sejalan dengan itu, Nielsen (1993) merumuskan heuristik kegunaan "
  "(*usability heuristics*) seperti visibilitas status sistem, kesesuaian dengan bahasa pengguna, pencegahan kesalahan, serta "
  "pengenalan alih-alih mengingat (*recognition rather than recall*). Krug (2014) menambahkan bahwa antarmuka yang baik adalah "
  "antarmuka yang tidak membuat pengguna berpikir keras untuk menemukan informasi atau tombol aksi.")
P("Pada proyek Aisyah Gym, prinsip-prinsip tersebut digunakan sebagai acuan agar dasbor manajemen dapat dioperasikan oleh "
  "pengelola UMKM (Umi selaku pemilik dan Kak Meri selaku trainer) yang tidak berlatar belakang teknologi informasi: label "
  "berbahasa Indonesia, status keanggotaan yang ditandai warna, serta tombol aksi utama yang selalu terlihat.")

SUB("5. Figma sebagai Alat Perancangan dan Prototipe")
P("Figma adalah perangkat lunak desain antarmuka berbasis peramban yang mendukung kolaborasi waktu nyata (*real-time "
  "collaboration*), pembuatan komponen yang dapat digunakan ulang, *auto layout*, serta *interactive prototype* (Figma, n.d.). "
  "Tahapan perancangan umumnya dimulai dari *wireframe* (kerangka tata letak berfidelitas rendah), dilanjutkan *high-fidelity "
  "mockup* yang memuat warna dan tipografi final, kemudian *prototype* yang dapat diklik untuk divalidasi bersama pengguna "
  "sebelum diimplementasikan menjadi kode.")
P("Dalam proyek ini, Figma digunakan untuk merancang halaman publik (beranda, paket membership, katalog produk, jadwal PT) "
  "dan halaman admin (*dashboard*, data member, paket layanan, pengingat WhatsApp, laporan), sekaligus menjadi acuan *design "
  "system* yang kemudian diterjemahkan ke dalam konfigurasi Tailwind CSS.")

SUB("6. Pengembangan Front-End Berbasis Komponen (React, Vite, dan Tailwind CSS)")
P("React adalah pustaka JavaScript untuk membangun antarmuka pengguna berbasis komponen yang bersifat deklaratif; setiap "
  "komponen mengelola tampilannya berdasarkan *state* dan *props* sehingga perubahan data otomatis tercermin pada tampilan "
  "(Meta Open Source, n.d.). Untuk navigasi antarhalaman pada *Single Page Application* (SPA), digunakan React Router yang "
  "memetakan URL ke komponen halaman serta mendukung rute bersarang dan proteksi rute (Remix Software, n.d.).")
P("Vite merupakan *build tool* modern yang menyediakan *development server* dengan *Hot Module Replacement* (HMR) yang cepat "
  "dan proses *bundling* produksi yang teroptimasi (Vite, n.d.). Sementara itu, Tailwind CSS adalah kerangka kerja CSS "
  "bergaya *utility-first* yang memungkinkan penataan gaya langsung melalui kelas utilitas, sehingga konsistensi warna, jarak, "
  "dan tipografi dapat dijaga melalui satu berkas konfigurasi tema (Tailwind Labs, n.d.). Prinsip *responsive web design* "
  "(Marcotte, 2011) diterapkan melalui *breakpoint* agar tampilan tetap nyaman di ponsel, tablet, maupun desktop.")

SUB("7. Unified Modeling Language (UML): Use Case Diagram dan Flowchart")
P("*Unified Modeling Language* (UML) adalah bahasa pemodelan standar untuk menspesifikasikan, memvisualisasikan, dan "
  "mendokumentasikan artefak perangkat lunak (Rumbaugh et al., 2005). *Use case diagram* menggambarkan interaksi antara "
  "aktor (pengguna atau sistem eksternal) dengan fungsionalitas sistem di dalam batas sistem (*system boundary*), termasuk "
  "relasi *include*, *extend*, dan generalisasi (Fowler, 2004). Diagram ini membantu tim menyepakati ruang lingkup fitur "
  "sebelum implementasi.")
P("*Flowchart* atau diagram alir menggambarkan urutan langkah suatu proses menggunakan simbol standar seperti terminal, "
  "proses, keputusan, dan panah alir. Dalam bentuk *swimlane*, setiap lajur menunjukkan pihak yang bertanggung jawab atas "
  "langkah tertentu sehingga alur bisnis lintas peran lebih mudah dipahami (Pressman & Maxim, 2020).")

SUB("8. Kebutuhan Fungsional dan Aturan Bisnis")
P("Kebutuhan fungsional (*functional requirement*/FR) adalah pernyataan layanan yang harus disediakan sistem, bagaimana sistem "
  "bereaksi terhadap masukan tertentu, dan bagaimana sistem berperilaku pada situasi tertentu (Sommerville, 2016). Aturan "
  "bisnis (*business rule*/BR) adalah kebijakan atau batasan operasional organisasi yang harus ditegakkan oleh sistem, "
  "misalnya ketentuan masa aktif keanggotaan atau syarat pemesanan sesi. Pemisahan FR dan BR memudahkan penelusuran "
  "(*traceability*) dari kebutuhan hingga skenario pengujian.")

SUB("9. Pengujian Black-Box (Black-Box Testing)")
P("Pengujian *black-box* adalah teknik pengujian fungsional yang memeriksa keluaran sistem berdasarkan masukan tertentu tanpa "
  "memperhatikan struktur kode internal (Myers et al., 2012). Teknik yang umum digunakan antara lain *equivalence "
  "partitioning* (membagi masukan ke kelas valid dan tidak valid), *boundary value analysis* (menguji nilai batas), serta "
  "pengujian berbasis skenario *use case*. Setiap kasus uji minimal memuat identitas uji, skenario atau data masukan, hasil "
  "yang diharapkan, hasil aktual, dan status lulus/gagal (Pressman & Maxim, 2020). Pada proyek ini, pengujian *black-box* "
  "difokuskan pada sisi antarmuka: formulir login dan registrasi, pengelolaan data member, filter status dan risiko, katalog "
  "produk, serta pemicuan pesan pengingat WhatsApp.")

# ================================================================== 3.2.2
doc.add_page_break()
H("3.2.2 Pelaksanaan PL (Porsi Front-End & UI/UX)", 2)
NOTE("Sisipkan setelah porsi Agnesia (Digitalisasi & SSOT) dan sebelum porsi Davi (Sequence, Arsitektur, ERD). "
     "Nomor tabel di template lama melompat dari 3.1 ke 3.3 — mohon Agus merapikan menjadi Tabel 3.1 (FR) dan Tabel 3.2 (BR).")

SUB("A. Analisis Alur Bisnis Aisyah Gym")
P("Berdasarkan wawancara dengan pengelola Aisyah Gym, alur bisnis sebelum digitalisasi berjalan secara manual: calon member "
  "mendaftar dan mengonfirmasi pembayaran melalui WhatsApp, pengelola mencatat data di buku besar, lalu masa aktif harus "
  "diperiksa satu per satu untuk mengetahui siapa yang perlu diingatkan. Alur tersebut kemudian dipetakan ulang menjadi alur "
  "digital yang dilayani aplikasi web, seperti ditunjukkan pada Gambar 3.2.")
FIG(os.path.join(IMG, "gambar_3_2_alur_bisnis.png"), "Gambar 3.2  Alur Bisnis Aisyah Gym Management & Smart Reminder System", 14.5)
P("Alur pada Gambar 3.2 dibagi ke dalam empat lajur. (1) Pengunjung membuka situs dan dapat langsung memesan produk melalui "
  "tombol *Beli via WhatsApp* pada katalog, atau mendaftar sebagai member menggunakan nomor WhatsApp. (2) Member memilih paket "
  "(paket *bundling*, gym reguler, atau *top-up* token PT); sistem mencatat transaksi, mengaktifkan atau memperpanjang masa aktif "
  "secara akumulatif, dan menambahkan token sesuai paket. (3) Member memesan sesi *Private* PT melalui kalender dengan memotong "
  "satu token, lalu admin/staf memperbarui status kehadiran sesi. (4) Sistem menghitung status masa aktif (Aktif, Akan habis "
  "≤ 7 hari, Kedaluwarsa) beserta skor risiko keterlambatan perpanjangan; member yang memenuhi kriteria masuk ke antrean Pusat "
  "Pengingat WhatsApp untuk ditindaklanjuti, dan member yang menerima pengingat dapat langsung memperpanjang paket.")

SUB("B. Use Case Diagram")
P("Interaksi aktor dengan sistem dimodelkan dalam *use case diagram* pada Gambar 3.3. Terdapat lima aktor, yaitu Pengunjung, "
  "Member, Admin/Owner (Umi), Trainer/Staf (Kak Meri), dan Sistem Otomatis (Scheduler & AI). Member merupakan generalisasi dari "
  "Pengunjung sehingga mewarisi seluruh *use case* milik Pengunjung.")
FIG(os.path.join(IMG, "gambar_3_3_use_case.png"), "Gambar 3.3  Use Case Diagram Aisyah Gym Management & Smart Reminder System", 14.5)
TABLE("Tabel 3.x  Deskripsi Aktor pada Use Case Diagram",
      ["Aktor", "Deskripsi", "Hak Akses Utama"],
      [["Pengunjung", "Calon member atau masyarakat umum yang membuka situs", "Melihat beranda, paket, katalog produk; memesan produk via WhatsApp; registrasi"],
       ["Member", "Pelanggan terdaftar (login dengan nomor HP)", "Membeli/memperpanjang paket, booking sesi PT, memakai token harian, melihat dasbor member"],
       ["Admin / Owner (Umi)", "Pemilik sekaligus pengelola utama Aisyah Gym", "Seluruh menu admin: dashboard, member & token, paket, trainer & jadwal, booking, transaksi, pengingat WA & risiko, laporan"],
       ["Trainer / Staf (Kak Meri)", "Pelatih yang mendampingi sesi PT", "Melihat jadwal sesi hari ini dan memperbarui kehadiran booking PT"],
       ["Sistem Otomatis", "Komponen *back-end* (Scheduler, WA Gateway) dan layanan AI (FastAPI)", "Menghitung status & risiko, menjadwalkan pengingat H-7/H-5/H-2/H-0, membuat draf pesan GenAI, memprediksi kelas risiko"]],
      widths=[3.2, 4.8, 6.0])
NOTE("Pada MVP front-end saat ini hanya ada satu peran login admin (role ADMIN). Trainer/Staf memakai akun admin untuk "
     "memperbarui kehadiran. Jika tim ingin role terpisah, catat sebagai saran pengembangan (Bab 4.4/5.2).")

SUB("C. Daftar Kebutuhan Fungsional (FR)")
P("Kebutuhan fungsional disusun berdasarkan fitur yang benar-benar tersedia pada aplikasi web MVP Aisyah Gym. Kolom status "
  "menunjukkan apakah kebutuhan sudah terimplementasi pada antarmuka atau masih dalam tahap integrasi dengan layanan "
  "*back-end*/AI. Rincian kebutuhan disajikan pada Tabel 3.1.")
FR = [
    ["FR-01", "Publik", "Sistem menampilkan beranda berisi profil Aisyah Gym, fasilitas, kategori latihan, paket membership, dan ajakan bergabung.", "Terimplementasi"],
    ["FR-02", "Publik", "Sistem menampilkan katalog produk dengan filter kategori (Semua, Suplemen, Vitamin, Perlengkapan) dan navigasi *carousel* (tombol, titik halaman, papan ketik, geser).", "Terimplementasi"],
    ["FR-03", "Publik", "Tombol *Beli via WhatsApp* membuka percakapan wa.me ke nomor admin dengan pesan otomatis berisi nama produk.", "Terimplementasi"],
    ["FR-04", "Member", "Pengunjung dapat mendaftar akun dengan nama, nomor WhatsApp, dan *password* beserta validasi masukan.", "Terimplementasi"],
    ["FR-05", "Member", "Member dapat login menggunakan nomor HP dan *password*; format +62/62 dinormalisasi otomatis.", "Terimplementasi"],
    ["FR-06", "Member", "Member dapat memilih paket *bundling*, akses gym reguler, dan *top-up* token PT, memilih metode pembayaran, serta melihat ringkasan total.", "Terimplementasi (pembayaran simulasi)"],
    ["FR-07", "Member", "Sistem mencatat transaksi, memperpanjang masa aktif, dan menambah token PT/token harian sesuai paket yang dibeli.", "Terimplementasi"],
    ["FR-08", "Member", "Member dapat memesan sesi *Private* PT (90 menit) melalui kalender dengan memilih trainer dan slot yang tersedia.", "Terimplementasi"],
    ["FR-09", "Member", "Member dapat memakai token akses gym harian untuk tanggal tertentu.", "Terimplementasi"],
    ["FR-10", "Member", "Member dapat melihat dasbor berisi status dan sisa masa aktif, saldo token, riwayat booking dan pembayaran, serta membatalkan booking.", "Terimplementasi"],
    ["FR-11", "Admin", "Admin dapat login ke *admin space*; seluruh rute /admin terlindungi dan mengarahkan ke halaman login bila belum masuk.", "Terimplementasi"],
    ["FR-12", "Admin", "Dashboard menampilkan KPI (member aktif, sesi PT hari ini, akan habis ≤ 7 hari, kedaluwarsa, pendapatan bulan ini), grafik pendapatan 14 hari, *donut* status membership, prioritas tindak lanjut, sesi PT hari ini, dan aktivitas terbaru.", "Terimplementasi"],
    ["FR-13", "Admin", "Admin dapat mencari member (nama/nomor HP), memfilter status, mengurutkan kolom, dan membuka detail member.", "Terimplementasi"],
    ["FR-14", "Admin", "Admin dapat menyesuaikan saldo token PT disertai alasan; setiap penyesuaian tercatat sebagai jejak audit.", "Terimplementasi"],
    ["FR-15", "Admin", "Admin dapat menambah, mengubah, serta mengaktifkan/menonaktifkan paket layanan pada tiga kategori.", "Terimplementasi"],
    ["FR-16", "Admin", "Admin dapat mengaktifkan/menonaktifkan trainer dan slot jadwal serta menambah slot baru.", "Terimplementasi"],
    ["FR-17", "Admin/Staf", "Admin/staf dapat memfilter booking PT (tanggal, trainer, status) dan memperbarui status menjadi Selesai, Tidak hadir, atau Dibatalkan + *refund* token.", "Terimplementasi"],
    ["FR-18", "Admin", "Admin dapat memantau transaksi, mencari berdasarkan member/*order ID*/paket, dan melihat *payload* *webhook* *payment gateway*.", "Terimplementasi (*payload* simulasi)"],
    ["FR-19", "Admin", "Pusat Pengingat WA menampilkan antrean member akan habis/kedaluwarsa, skor risiko, pratinjau pesan, serta aksi Kirim dan Tandai gagal dengan status SCHEDULED/SENT/FAILED.", "Terimplementasi (pengiriman simulasi)"],
    ["FR-20", "Admin", "Halaman laporan menampilkan pendapatan 6 bulan, komposisi pendapatan per kategori, rekap sesi PT per trainer, dan unduh CSV.", "Terimplementasi"],
    ["FR-21", "Admin", "Admin dapat mencari halaman/member secara cepat (Ctrl + K) dan melihat notifikasi member yang perlu ditindaklanjuti.", "Terimplementasi"],
    ["FR-22", "Sistem", "Skor risiko diperoleh dari model klasifikasi risiko (XGBoost) melalui REST API FastAPI.", "Tahap integrasi"],
    ["FR-23", "Sistem", "Pengingat WA dikirim otomatis oleh Scheduler (H-7, H-5, H-2, H-0) melalui WA Gateway dengan draf pesan GenAI.", "Tahap integrasi"],
]
TABLE("Tabel 3.1  Daftar Kebutuhan Fungsional Aplikasi (FR-01 s.d. FR-23)",
      ["Kode", "Aktor", "Deskripsi Kebutuhan", "Status"], FR, widths=[1.4, 1.8, 8.3, 2.5], size=9.5)
NOTE("Status FR-22 dan FR-23 harap dikonfirmasi ke Davi & Naufal. Jika integrasi sudah selesai sebelum laporan dikumpulkan, "
     "ubah status menjadi 'Terimplementasi' dan perbarui deskripsi Gambar 4.6–4.7.")

SUB("D. Daftar Aturan Bisnis (BR)")
P("Aturan bisnis diturunkan dari kebijakan operasional Aisyah Gym dan diterapkan secara konsisten pada sisi member maupun "
  "admin. Daftar aturan bisnis disajikan pada Tabel 3.2.")
BR = [
    ["BR-01", "Status keanggotaan ditentukan dari tanggal berakhir: Belum berlangganan (belum punya paket), Aktif (sisa > 7 hari), Akan habis (sisa 1–7 hari), dan Kedaluwarsa (sisa ≤ 0 hari)."],
    ["BR-02", "Perpanjangan saat masa aktif masih berjalan ditambahkan dari tanggal berakhir lama (akumulatif); jika sudah kedaluwarsa, masa aktif baru dihitung dari tanggal pembayaran."],
    ["BR-03", "Booking sesi *Private* PT mensyaratkan member sudah login, membership aktif, dan saldo token PT minimal 1; satu booking memotong satu token untuk sesi 90 menit."],
    ["BR-04", "Booking hanya dapat dilakukan untuk tanggal mulai H+1 (sesi hari ini tidak dapat dipesan) dan tidak melebihi tanggal berakhir membership."],
    ["BR-05", "Satu slot trainer pada tanggal dan jam yang sama hanya boleh memiliki satu booking yang tidak dibatalkan."],
    ["BR-06", "Pembatalan booking berstatus Terjadwal yang dibayar dengan token mengembalikan 1 token PT; status Tidak hadir (*no-show*) membuat token hangus."],
    ["BR-07", "Token akses harian dipakai satu kali per tanggal; tanggal yang sama tidak dapat dipakai dua kali, dan paket *unlimited* tidak memotong token harian."],
    ["BR-08", "Nomor HP bersifat unik per akun, dinormalisasi (+62/62 menjadi 0), dan harus berformat 08 diikuti 7–11 digit."],
    ["BR-09", "Nama lengkap minimal 3 karakter, *password* minimal 8 karakter, dan konfirmasi *password* harus sama."],
    ["BR-10", "Paket layanan wajib memiliki nama dan harga lebih dari 0; paket nonaktif tidak ditampilkan pada halaman pembelian member."],
    ["BR-11", "Trainer atau slot yang dinonaktifkan tidak tampil pada jadwal member; jam slot pada trainer yang sama tidak boleh duplikat."],
    ["BR-12", "Skor risiko MVP (heuristik): +60 jika kedaluwarsa, +30 jika akan habis, +20 jika belum berlangganan, +15 per *no-show*, +10 jika belum pernah booking (maksimum 100). Level: Tinggi ≥ 70, Sedang 40–69, Rendah < 40."],
    ["BR-13", "Pengingat WhatsApp ditujukan kepada member berstatus Akan habis (H-7 s.d. H-1) dan Kedaluwarsa; status pengingat berubah dari SCHEDULED menjadi SENT atau FAILED."],
    ["BR-14", "Penyesuaian token PT oleh admin wajib menyertakan alasan, dicatat beserta nama admin dan waktu, dan saldo token tidak boleh negatif."],
    ["BR-15", "Pendapatan pada dashboard dan laporan hanya dihitung dari transaksi berstatus lunas (PAID)."],
]
TABLE("Tabel 3.2  Daftar Aturan Bisnis Sistem (BR-01 s.d. BR-15)", ["Kode", "Aturan Bisnis"], BR, widths=[1.6, 12.4], size=9.5)
NOTE("BR-12 adalah logika heuristik di front-end (frontend/src/lib/schedule.js). Bila skor dari model ML Naufal sudah "
     "terhubung, ganti BR-12 dengan ambang model: Rendah ≤ 0,35; Sedang 0,35–0,65; Tinggi > 0,65 (model_metadata.json).")

SUB("E. Perancangan Desain UI/UX Menggunakan Figma")
P("Perancangan antarmuka dilakukan melalui tiga tahap. Pertama, *wireframe* disusun untuk memetakan struktur informasi setiap "
  "halaman berdasarkan *use case* pada Gambar 3.3, misalnya penempatan kartu KPI di bagian atas dashboard dan tabel prioritas "
  "tindak lanjut di bawahnya. Kedua, *high-fidelity mockup* dibuat dengan identitas visual Aisyah Gym. Ketiga, *prototype* "
  "interaktif dihubungkan antarhalaman untuk ditinjau tim sebelum diimplementasikan menggunakan React dan Tailwind CSS.")
P("*Design system* yang digunakan terdiri atas palet warna utama *maroon* (#2E0E22 dan #4F1B37) sebagai warna identitas dan "
  "*sidebar* admin, *pink* (#EE2D84) sebagai warna aksi utama, *blush* (#FAF5F8) sebagai latar, serta *mint* (#1F7A4D) untuk "
  "status positif. Tipografi menggunakan keluarga huruf Inter. Komponen yang dapat digunakan ulang meliputi kartu statistik "
  "(*stat card*), *badge* status, *segmented control* untuk filter, *toggle* aktif/nonaktif, *drawer* detail member, *modal* "
  "konfirmasi, dan *toast* notifikasi.")
FIG(os.path.join(IMG, "gambar_3_x_figma_overview.png"), "Gambar 3.x  Ikhtisar keseluruhan rancangan antarmuka Aisyah Gym pada Figma", 14.5)
FIG(os.path.join(IMG, "gambar_3_x_figma_beranda.png"), "Gambar 3.x  Detail rancangan high-fidelity halaman beranda pada Figma", 14.5)
NOTE("Jika tim hanya ingin satu gambar Figma di Bab 3.2.2, pilih salah satu di atas dan pindahkan sisanya ke Lampiran.")

SUB("F. Perancangan Katalog Produk dan Penyelarasan Skema Data")
P("Katalog produk dirancang sebagai etalase digital (*showcase*) pada halaman beranda yang dapat diakses tanpa login. Setiap "
  "produk direpresentasikan dengan atribut yang sama, yaitu kode produk, kategori, nama, harga, label promosi (*badge*), "
  "deskripsi singkat, dan gambar/ikon. Produk dikelompokkan ke dalam tiga kategori (Suplemen, Vitamin, dan Perlengkapan) "
  "sehingga pengunjung dapat memfilter produk dengan satu klik. Pembelian tidak diproses di dalam aplikasi; tombol *Beli via "
  "WhatsApp* mengarahkan pengunjung ke percakapan admin dengan pesan otomatis yang memuat nama produk, sesuai kebiasaan "
  "transaksi Aisyah Gym yang selama ini berlangsung melalui WhatsApp.")
TABLE("Tabel 3.x  Struktur Atribut Data Produk pada Katalog",
      ["Atribut", "Tipe", "Keterangan", "Contoh"],
      [["id", "teks", "Kode unik produk", "evowhey"],
       ["category", "teks (enum)", "Suplemen / Vitamin / Perlengkapan", "Suplemen"],
       ["name", "teks", "Nama produk", "Evowhey Chocolate Hazelnut"],
       ["price", "bilangan bulat (Rp)", "Harga jual", "265000"],
       ["badge", "teks, opsional", "Label promosi", "Terlaris / Baru / Hemat"],
       ["desc", "teks", "Deskripsi manfaat produk", "Protein whey untuk pemulihan otot"],
       ["image / icon", "berkas / nama ikon", "Gambar produk atau ikon pengganti", "evowhey.png / Pill"]],
      widths=[2.4, 3.0, 4.6, 4.0], size=9.5)
P("Struktur atribut tersebut diselaraskan dengan tim *back-end* agar dapat dipetakan ke tabel produk pada basis data ketika "
  "katalog dipindahkan dari data statis ke API.")
NOTE("PERLU DIKONFIRMASI: (1) Katalog di kode saat ini berisi 12 produk (4 Suplemen, 4 Vitamin, 4 Perlengkapan) — bukan 20 "
     "seperti di panduan. Tambahkan 8 produk di frontend/src/lib/data.js, ATAU ubah angka di laporan menjadi 12. "
     "(2) ERD 14 tabel (backend/database/schema.sql) belum memiliki tabel produk — koordinasikan dengan Davi.")

# ================================================================== 4.1
doc.add_page_break()
H("4.1 Hasil Pengerjaan (Tampilan Antarmuka Web)", 2)
P("Hasil pengerjaan sisi antarmuka berupa aplikasi web *Single Page Application* yang dibangun dengan React 18, Vite 5, "
  "Tailwind CSS 3, dan React Router 6. Aplikasi terbagi menjadi area publik/member (beranda, registrasi, login, paket "
  "membership, jadwal PT, dasbor member) dan *admin space* yang memiliki *sidebar* tersendiri dengan delapan menu. "
  "Tangkapan layar halaman utama disajikan pada Gambar 4.1 sampai Gambar 4.9.")
NOTE("Ambil screenshot dari URL deployment aktual (atau `npm run dev` di folder frontend). Gunakan data seed/demo — jangan "
     "menampilkan nomor HP asli member. Login admin demo: admin / admin123. Gunakan lebar layar 1440 px untuk desktop.")

SHOTS = [
    ("Gambar 4.1  Halaman Beranda Aisyah Gym Muslimah (profil, fasilitas, dan paket membership)", "gambar_4_1_beranda.png",
     "Halaman beranda merupakan pintu masuk pengunjung. Bagian *hero* menampilkan identitas Aisyah Gym Muslimah beserta tombol "
     "ajakan untuk mendaftar, diikuti informasi fasilitas (area strength, area cardio, ruang luas), kategori latihan, dan "
     "ringkasan paket membership. Tombol WhatsApp disediakan agar pengunjung dapat langsung bertanya kepada admin."),
    ("Gambar 4.2  Halaman Masuk (Login) Admin Aisyah Gym", "gambar_4_2_admin_login.png",
     "Halaman login admin menggunakan tata letak terbagi: panel kiri berisi identitas *admin space* dan ringkasan manfaat, "
     "panel kanan berisi formulir username dan kata sandi dengan tombol tampilkan/sembunyikan kata sandi. Pesan kesalahan "
     "ditampilkan dalam bahasa Indonesia (misalnya \"Password admin salah.\"), dan seluruh rute /admin otomatis diarahkan ke "
     "halaman ini apabila admin belum login."),
    ("Gambar 4.3  Halaman Dashboard Admin (ringkasan member aktif, pendapatan, dan prioritas tindak lanjut)", "gambar_4_3_dashboard.png",
     "Dashboard menyapa admin sesuai waktu (selamat pagi/siang/sore/malam) dan menampilkan lima kartu KPI: member aktif, sesi "
     "PT hari ini, member akan habis (≤ 7 hari), member kedaluwarsa, dan pendapatan bulan ini. Di bawahnya terdapat grafik "
     "batang pendapatan 14 hari terakhir, diagram *donut* status membership, tabel prioritas tindak lanjut dengan tombol "
     "*Kirim WA*, jadwal sesi PT hari ini, serta aktivitas terbaru. Setiap kartu dan segmen *donut* dapat diklik untuk "
     "membuka daftar member yang telah terfilter."),
    ("Gambar 4.4  Halaman Manajemen Data Member & Token beserta Pencarian dan Filter Status", "gambar_4_4_members.png",
     "Halaman ini menampilkan tabel seluruh member dengan kolom paket, sisa masa aktif, saldo token PT, skor risiko, dan status. "
     "Admin dapat mencari berdasarkan nama atau nomor HP, memfilter status (Semua, Aktif, Akan habis, Kedaluwarsa, Belum "
     "langganan), serta mengurutkan kolom. Klik pada baris membuka *drawer* detail berisi saldo token, masa aktif, form "
     "penyesuaian token PT beserta alasan, riwayat booking, dan jejak audit token."),
    ("Gambar 4.5  Halaman Kelola Paket Layanan dan Formulir Editor Paket", "gambar_4_5_plans.png",
     "Admin mengelola paket pada tiga kategori: Paket Bundling, Gym Reguler, dan Topup Token PT. Setiap kartu paket memuat "
     "harga, durasi masa aktif, kuota akses gym, dan jumlah sesi PT, serta *toggle* untuk menampilkan/menyembunyikan paket "
     "dari halaman member. Formulir editor digunakan untuk menambah atau mengubah nama, harga, durasi, token PT, token harian, "
     "kategori, dan deskripsi paket."),
    ("Gambar 4.6  Halaman Pemantauan Risiko Keterlambatan Perpanjangan (skor risiko seluruh member)", "gambar_4_6_risiko.png",
     "Bagian ini menampilkan skor risiko setiap member dalam bentuk batang progres berwarna (merah muda tua = Tinggi, kuning = "
     "Sedang, hijau = Rendah) lengkap dengan persentase dan *badge* level. Pada MVP, skor dihitung dengan heuristik dari status "
     "masa aktif dan riwayat *no-show* (BR-12) dan dirancang agar dapat digantikan oleh keluaran model klasifikasi risiko "
     "melalui FastAPI."),
    ("Gambar 4.7  Panel Pusat Pengingat WhatsApp (antrean, pratinjau pesan, dan status pengiriman)", "gambar_4_7_reminders.png",
     "Panel ini memuat antrean member yang akan habis atau sudah kedaluwarsa beserta sisa hari, skor risiko, dan status WA "
     "(SCHEDULED, SENT, FAILED). Saat baris dipilih, panel kanan menampilkan pratinjau pesan yang dipersonalisasi dengan nama "
     "member, nama paket, dan tanggal berakhir. Admin dapat menekan *Kirim pesan* atau *Tandai gagal*; status langsung "
     "diperbarui dan jumlah antrean tampil sebagai *badge* pada menu dan ikon lonceng."),
    ("Gambar 4.8  Katalog Produk Showcase Aisyah Gym dengan Filter Kategori dan Tombol Beli via WhatsApp", "gambar_4_8_katalog.png",
     "Katalog menampilkan kartu produk berisi gambar/ikon, kategori, harga, label promosi, dan deskripsi. Pengunjung dapat "
     "memfilter kategori, menggeser *carousel* dengan tombol panah, titik halaman, papan ketik, atau gestur geser di ponsel, "
     "serta melihat keterangan jumlah produk yang ditampilkan (12 produk pada versi MVP). Tombol *Beli via WhatsApp* membuka "
     "percakapan admin dengan pesan otomatis berisi nama produk."),
    ("Gambar 4.9  Halaman Laporan dan Rekap Pendapatan", "gambar_4_9_reports.png",
     "Halaman laporan menyajikan grafik pendapatan bulanan enam bulan terakhir, komposisi pendapatan per kategori paket, dan "
     "rekap sesi *Private* PT per trainer (selesai, terjadwal, tidak hadir, batal). Tombol *Unduh CSV* menghasilkan berkas "
     "laporan transaksi yang dapat dibuka di Microsoft Excel untuk arsip pengelola."),
]
for cap, fname, desc in SHOTS:
    FIG(os.path.join(IMG, fname), cap)
    P(desc)
NOTE("Gambar 4.10 (Swagger UI FastAPI /docs) adalah bagian Naufal — jangan dikerjakan. Halaman lain yang juga tersedia dan "
     "bisa ditambahkan bila diperlukan (konsultasikan penomoran dengan Agus): Registrasi (/register), Login member (/login), "
     "Pembelian paket (/#membership), Kalender PT & token (/#jadwal), Dasbor member (/#member), Trainer & Jadwal "
     "(/admin/trainers), Booking PT (/admin/bookings), Transaksi (/admin/payments), tampilan mobile 375 px.")
NOTE("Sesuai panduan, judul 'Halaman Kelola Katalog 20 Produk' TIDAK dipakai karena aplikasi belum punya halaman admin untuk "
     "CRUD produk (produk dikelola di frontend/src/lib/data.js). Gambar 4.8 diisi katalog publik agar tidak overclaim.")

# ================================================================== 4.1.1
H("4.1.1 Keputusan Desain Antarmuka Ramah Pengelola UMKM Gym dan Trade-Off Arsitektur", 3)
P("Pengguna utama *admin space* adalah pengelola UMKM yang mengoperasikan aplikasi di sela kegiatan melatih, sehingga "
  "antarmuka dirancang agar informasi terpenting dapat dipahami dalam sekali lihat dan tindakan utama dapat diselesaikan "
  "dengan sedikit klik. Beberapa keputusan desain yang diambil adalah sebagai berikut.")
LI([
    "**Tata letak berpusat pada tindak lanjut.** Dashboard menempatkan kartu KPI di baris teratas dan tabel *Prioritas tindak "
    "lanjut* tepat di bawahnya, sehingga member yang perlu dihubungi langsung terlihat tanpa membuka menu lain.",
    "**Kode warna status yang konsisten.** Status dan risiko selalu menggunakan warna yang sama di seluruh halaman (hijau = "
    "aman/lunas, kuning = akan habis/sedang, merah = kedaluwarsa/tinggi) disertai teks label agar tidak bergantung pada "
    "warna saja.",
    "**Label dan pesan berbahasa Indonesia sehari-hari.** Istilah teknis diganti dengan istilah operasional gym (\"Akan habis\", "
    "\"Token PT\", \"Tandai gagal\"), dan setiap aksi memberi umpan balik berupa *toast* yang menjelaskan hasilnya.",
    "**Penyederhanaan alur klik.** Kartu KPI dan diagram *donut* dapat diklik untuk langsung membuka daftar member terfilter, "
    "tombol *Kirim WA* tersedia langsung di tabel, dan pencarian cepat Ctrl + K membuka halaman atau profil member.",
    "**Pencegahan kesalahan.** Aksi berisiko seperti pembatalan booking dengan *refund* dan *reset* data demo meminta "
    "konfirmasi; formulir memvalidasi masukan sebelum disimpan.",
    "**Login dengan nomor WhatsApp.** Member login memakai nomor HP yang sudah dikenal pengelola sehingga identitas member "
    "konsisten dengan kontak WhatsApp yang digunakan untuk pengingat.",
    "**Responsif.** *Sidebar* admin berubah menjadi menu *hamburger* pada layar kecil dan tabel lebar dapat digeser "
    "horizontal agar dasbor tetap dapat dibuka dari ponsel.",
])
TABLE("Tabel 4.1  Keputusan Desain UI/UX dan Trade-Off Arsitektur",
      ["No", "Keputusan", "Alasan", "Trade-Off"],
      [["1", "SPA React + Vite dengan Tailwind CSS", "Pengembangan cepat berbasis komponen, HMR, konsistensi tema dari satu konfigurasi", "Kelas utilitas membuat JSX panjang; perlu disiplin penamaan komponen"],
       ["2", "State terpusat (React Context) + localStorage pada MVP", "UI dapat dikembangkan dan diuji paralel tanpa menunggu API; data sinkron antartab (member–admin)", "Data hanya tersimpan di peramban; wajib diganti panggilan REST API ke *back-end* sebelum produksi"],
       ["3", "Logika status & risiko dalam satu modul bersama (schedule.js)", "Satu sumber kebenaran sehingga dashboard, data member, dan pengingat selalu konsisten", "Skor masih heuristik; perlu adaptor saat skor model ML tersedia"],
       ["4", "Katalog produk statis dengan redirect WhatsApp", "Sesuai kebiasaan transaksi mitra; tidak perlu modul *checkout* dan stok", "Penambahan produk memerlukan perubahan kode; belum ada CRUD produk oleh admin"],
       ["5", "Pengiriman WA sebagai simulasi berlabel jelas di MVP", "Alur kerja admin dapat divalidasi lebih awal tanpa biaya *gateway*", "Belum mengirim pesan sungguhan sampai Scheduler & WA Gateway terhubung"],
       ["6", "Satu peran admin (role ADMIN)", "Sederhana untuk UMKM dengan sedikit staf", "Belum ada pembatasan akses khusus trainer"],
       ["7–n", "[Diisi Davi: trade-off arsitektur *back-end*, basis data, Scheduler, WA Gateway]", "", ""]],
      widths=[1.0, 3.8, 4.8, 4.4], size=9.5)

# ================================================================== 4.2.3
doc.add_page_break()
H("4.2.3 Pengujian Black-Box Sisi Antarmuka", 3)
P("Pengujian *black-box* sisi antarmuka dilakukan langsung melalui peramban pada lingkungan *development server* lokal "
  "(http://localhost:5173 menggunakan Vite 5.4.21 dan data *seed* demo). Setiap skenario disusun dari kebutuhan fungsional "
  "(Tabel 3.1) dan aturan bisnis (Tabel 3.2) menggunakan teknik *equivalence partitioning* dan *boundary value analysis*. "
  "Hasil pengujian aktual disajikan pada Tabel 4.6.")
NOTE("Jika aplikasi sudah di-deploy ke server produksi sebelum dikumpulkan, ulangi pengujian pada URL produksi dan perbarui "
     "keterangan lingkungan di atas. Skenario API/DB/Scheduler/WA milik Davi digabung setelah tabel ini.")
BB = [
    ["BB-01", "Login Admin", "Username *admin*, kata sandi *admin123*", "Masuk ke /admin, muncul *toast* \"Login admin berhasil.\"", "Masuk ke /admin dan muncul *toast* \"Login admin berhasil.\"", "Lulus"],
    ["BB-02", "Login Admin", "Username benar, kata sandi salah", "Muncul pesan \"Password admin salah.\", tetap di halaman login", "Muncul pesan \"Password admin salah.\" dan tetap di /admin/login", "Lulus"],
    ["BB-03", "Login Admin", "Username dan kata sandi dikosongkan", "Muncul pesan \"Username dan password admin wajib diisi.\"", "Muncul pesan \"Username dan password admin wajib diisi.\"", "Lulus"],
    ["BB-04", "Proteksi Rute", "Membuka /admin/members tanpa login", "Diarahkan otomatis ke /admin/login", "Diarahkan otomatis ke /admin/login", "Lulus"],
    ["BB-05", "Registrasi", "Nama 2 huruf, nomor 0812, *password* 5 karakter, konfirmasi berbeda", "Muncul pesan validasi pada keempat kolom; akun tidak dibuat", "Muncul validasi pada keempat kolom; akun tidak dibuat", "Lulus"],
    ["BB-06", "Registrasi", "Data valid dengan nomor HP yang sudah terdaftar", "Muncul pesan \"Nomor HP sudah terdaftar. Silakan login.\"", "Muncul pesan \"Nomor HP sudah terdaftar. Silakan login.\"", "Lulus"],
    ["BB-07", "Login Member", "Nomor ditulis +62 812 0000 0001 dan *password* benar", "Nomor dinormalisasi, login berhasil", "Login berhasil sebagai Member Baru, diarahkan ke /#membership", "Lulus"],
    ["BB-08", "Login Member", "Nomor HP belum terdaftar", "Muncul pesan \"Nomor HP belum terdaftar. Silakan daftar member dulu.\"", "Muncul pesan \"Nomor HP belum terdaftar. Silakan daftar member dulu.\"", "Lulus"],
    ["BB-09", "Katalog Produk", "Klik filter *Vitamin*", "Hanya produk kategori Vitamin yang tampil; keterangan jumlah produk menyesuaikan", "Tampil 4 produk Vitamin; teks menjadi \"Menampilkan 1–3 dari 4 produk\"", "Lulus"],
    ["BB-10", "Katalog Produk", "Klik *Beli via WhatsApp* pada salah satu produk", "Tab baru wa.me terbuka dengan pesan berisi nama produk", "Tautan mengarah ke https://wa.me/6281234567890?text=... dengan nama produk", "Lulus"],
    ["BB-11", "Pembelian Paket", "Klik bayar tanpa login", "Muncul *toast* \"Login dulu untuk membeli membership.\" dan diarahkan ke /login", "Tombol paket *disabled*; ringkasan menampilkan tombol \"Login untuk membeli\" yang langsung ke /login tanpa *toast*", "Gagal"],
    ["BB-12", "Pembelian Paket", "Member login membeli Paket A", "Transaksi tercatat PAID, masa aktif +30 hari, token PT +3", "Modal berhasil tampil, status Aktif (+30 hari), token +3, transaksi PAID tercatat", "Lulus"],
    ["BB-13", "Booking PT", "Member dengan token PT 0 mencoba booking", "Tombol nonaktif bertuliskan \"Token PT Kosong — Beli Paket Dulu\"", "Menu Jadwal PT dan seksi #jadwal tidak dirender saat login sebagai member", "Gagal"],
    ["BB-14", "Booking PT", "Member aktif dengan token memilih slot tersedia H+1", "Booking berstatus Terjadwal, token berkurang 1", "Seksi #jadwal tidak dirender saat login (baru tampil setelah logout)", "Gagal"],
    ["BB-15", "Data Member", "Ketik \"Siti\" pada kolom pencarian", "Tabel hanya menampilkan member yang namanya mengandung \"Siti\"", "Tabel memfilter dan hanya menampilkan \"Siti Rahmawati\"", "Lulus"],
    ["BB-16", "Filter Status", "Klik kartu KPI \"Akan habis (≤ 7 hari)\" di dashboard", "Terbuka /admin/members?status=AKAN_HABIS dengan filter aktif", "Terbuka /admin/members?status=AKAN_HABIS menampilkan 2 member", "Lulus"],
    ["BB-17", "Penyesuaian Token", "Tambah +2 token dengan alasan \"Promo member\"", "Saldo bertambah 2 dan jejak audit mencatat admin, alasan, waktu", "Saldo naik 2 → 4; jejak audit \"+2 token • Promo member\" tercatat", "Lulus"],
    ["BB-18", "Paket Layanan", "Simpan paket baru dengan nama kosong", "Muncul *toast* \"Nama dan harga paket wajib diisi.\"; paket tidak tersimpan", "Muncul *toast* \"Nama dan harga paket wajib diisi.\"; tidak tersimpan", "Lulus"],
    ["BB-19", "Paket Layanan", "Nonaktifkan *toggle* sebuah paket", "Paket tidak lagi tampil pada halaman pembelian member", "Toggle Paket D nonaktif; kartu Paket D tidak tampil di /#membership", "Lulus"],
    ["BB-20", "Trainer & Jadwal", "Tambah slot dengan jam yang sudah ada", "Muncul *toast* \"Jam tersebut sudah ada.\"", "Muncul *toast* \"Jam tersebut sudah ada.\"", "Lulus"],
    ["BB-21", "Booking PT (Admin)", "Klik *Batalkan + refund token* lalu konfirmasi", "Status menjadi Dibatalkan dan saldo token member +1", "Status menjadi Dibatalkan dan saldo token Nadia Putri naik 0 → 1", "Lulus"],
    ["BB-22", "Risiko", "Buka menu Pengingat WA & Risiko", "Skor dan level risiko tampil untuk semua member sesuai BR-12", "Skor & level risiko seluruh 6 member tampil sesuai BR-12", "Lulus"],
    ["BB-23", "Pengingat WA", "Pilih member lalu klik *Kirim pesan*", "Status WA menjadi SENT dan muncul *toast* konfirmasi", "Status WA Siti Rahmawati berubah menjadi SENT + *toast* tampil", "Lulus"],
    ["BB-24", "Pengingat WA", "Klik *Tandai gagal*", "Status WA menjadi FAILED", "Status WA Nadia Putri berubah menjadi FAILED + *toast* tampil", "Lulus"],
    ["BB-25", "Laporan", "Klik *Unduh CSV*", "Berkas laporan-aisyah-gym-[tanggal].csv terunduh dan dapat dibuka", "Berkas laporan-aisyah-gym-2026-12-13.csv (664 B) terunduh", "Lulus"],
    ["BB-26", "Responsif", "Buka dashboard pada lebar 375 px", "*Sidebar* menjadi menu *hamburger*, tabel dapat digeser horizontal", "*Sidebar* menjadi tombol *hamburger*; kontainer tabel dapat digeser horizontal", "Lulus"],
]
TABLE("Tabel 4.6  Hasil Pengujian Black-Box Sisi Antarmuka (BB-01 s.d. BB-26)",
      ["ID Uji", "Fitur / Halaman", "Skenario / Input", "Hasil Diharapkan", "Hasil Aktual", "Status"],
      BB, widths=[1.3, 2.2, 3.2, 3.8, 2.5, 1.0], size=8.5)
P("Berdasarkan Tabel 4.6, dari 26 skenario pengujian antarmuka diperoleh **23 skenario lulus** dan **3 skenario gagal** "
  "(BB-11, BB-13, dan BB-14). Kegagalan pada BB-11 disebabkan tombol pemilihan paket sengaja dinonaktifkan ketika pengguna "
  "belum login dan diganti dengan tombol *Login untuk membeli* tanpa *toast* peringatan. Adapun kegagalan pada BB-13 dan "
  "BB-14 menunjukkan temuan nyata pada kode halaman beranda (Home.jsx), yakni seksi kalender jadwal PT (#jadwal) hanya "
  "dirender saat pengguna belum login sehingga member yang sudah login tidak dapat mengakses kalender booking dari beranda; "
  "temuan ini dicatat untuk perbaikan integrasi.")
NOTE("Untuk Tabel 4.3 (sembilan indikator validasi utama), sumbangkan baris berikut dari sisi UI: login & proteksi rute "
     "(BB-01–04), validasi formulir (BB-05–08), katalog & redirect WA (BB-09–10), filter risiko (BB-22), pemicuan pengingat "
     "WA (BB-23–24).")

# ================================================================== 4.3
H("4.3 Hambatan dan Solusi (Porsi Front-End)", 2)
NOTE("Sisipkan setelah poin hambatan porsi Data (Agnesia), lanjutkan penomoran.")
HS = [
    ("Pengembangan antarmuka berjalan paralel dengan *back-end*",
     "API *back-end* baru tersedia untuk autentikasi ketika sebagian besar halaman sudah perlu diuji, sehingga antarmuka tidak "
     "dapat menunggu seluruh *endpoint* selesai.",
     "Data dikelola dalam satu *store* terpusat (React Context) yang disimpan di localStorage dengan struktur mengikuti entitas "
     "basis data (users, memberships, bookings, payments, reminders). Dengan begitu, seluruh alur dapat diuji lebih awal, data "
     "tersinkron antara tab member dan admin, dan fungsi-fungsi *store* tinggal diganti dengan pemanggilan REST API saat "
     "integrasi."),
    ("Konsistensi perhitungan status masa aktif di banyak halaman",
     "Status member (Aktif, Akan habis, Kedaluwarsa) dan skor risiko ditampilkan di dashboard, data member, notifikasi, dan "
     "pengingat; perhitungan terpisah berisiko menghasilkan angka berbeda.",
     "Logika dipusatkan pada satu modul bersama (memberState dan riskOf) yang dipakai seluruh halaman sehingga hasilnya selalu "
     "sama dan mudah diganti dengan skor model ML."),
    ("Format nomor WhatsApp yang beragam",
     "Pengguna menulis nomor dengan format 08…, 62…, +62…, atau menggunakan spasi/strip sehingga login sering gagal.",
     "Dibuat fungsi normalisasi nomor (mengubah +62/62 menjadi 0 dan menghapus karakter selain angka) serta validasi pola "
     "08xxxxxxxxx, kemudian login member diubah dari *username* menjadi nomor HP."),
    ("Tampilan katalog dan tabel pada layar kecil",
     "Jumlah produk dan kolom tabel admin cukup banyak sehingga halaman menjadi panjang dan tabel terpotong di ponsel.",
     "Katalog dibuat dalam bentuk *carousel* dengan filter kategori, navigasi tombol, papan ketik, dan gestur geser; tabel "
     "admin diberi lebar minimum dengan *scroll* horizontal, dan *sidebar* berubah menjadi *drawer* pada layar kecil."),
    ("Layanan ML dan WhatsApp Gateway belum terhubung ke antarmuka",
     "Skor risiko dari model ML dan pengiriman WhatsApp otomatis dikembangkan oleh anggota tim lain dan belum siap saat "
     "antarmuka diuji.",
     "Antarmuka disiapkan dengan skor heuristik dan aksi kirim simulasi yang diberi label jelas \"simulasi\" agar tidak "
     "menyesatkan pengguna, sehingga komponen tampilan siap menerima data sungguhan saat integrasi."),
]
for i, (judul, hambatan, solusi) in enumerate(HS, 1):
    SUB(f"{i}. {judul}")
    P(f"**Hambatan:** {hambatan}")
    P(f"**Solusi:** {solusi}")
NOTE("Gambar 4.14 lama ('formulir pre-order /pesan') dihapus sesuai panduan. Tambahkan screenshot bukti perbaikan bug UI di sini "
     "bila melakukan perbaikan atas temuan BB-13/BB-14.")

# ================================================================== LAMPIRAN 4
doc.add_page_break()
H("Lampiran 4. Ringkasan Panduan Penggunaan Aplikasi", 2)
P("Panduan berikut ditujukan bagi pengelola Aisyah Gym (admin/owner dan staf) untuk mengoperasikan aplikasi web Aisyah Gym "
  "Management & Smart Reminder System dalam kegiatan sehari-hari.", indent=False)
NOTE("Ganti [URL aplikasi] dengan alamat deployment. Akun demo admin/admin123 hanya untuk demo — jangan dicantumkan bila "
     "aplikasi sudah dipakai mitra dengan akun sungguhan.")
SUB("A. Cara Login Admin")
LI(["Buka [URL aplikasi]/admin/login melalui peramban (Google Chrome disarankan).",
    "Isi *Username admin* dan *Kata sandi*, lalu klik **Masuk ke admin space**.",
    "Jika berhasil, halaman Dashboard akan terbuka. Untuk keluar, klik ikon keluar di bagian bawah *sidebar*."], True)
SUB("B. Cara Menambah dan Memperbarui Data Member")
LI(["Member baru mendaftar melalui menu **Daftar** di situs ([URL aplikasi]/register) dengan mengisi nama, nomor WhatsApp, dan "
    "*password*. Admin dapat membantu calon member mengisi formulir ini di meja resepsionis.",
    "Setelah login, member memilih paket di bagian **Paket Membership**, memilih metode pembayaran, lalu menyelesaikan "
    "pembayaran; masa aktif dan token otomatis bertambah.",
    "Admin membuka menu **Member & Token** untuk melihat seluruh member. Gunakan kolom pencarian (nama/nomor HP) atau filter "
    "status untuk menemukan member.",
    "Klik nama member untuk membuka detail. Untuk mengoreksi token PT, atur jumlah dengan tombol − / +, pilih alasan, lalu "
    "klik **Simpan penyesuaian**. Perubahan tercatat pada *Jejak audit token*."], True)
SUB("C. Cara Mengecek Member Berisiko dan Mengirim Pengingat WhatsApp")
LI(["Di **Dashboard**, perhatikan kartu *Akan habis (≤ 7 hari)* dan *Sudah kedaluwarsa*, atau tabel *Prioritas tindak lanjut*.",
    "Buka menu **Pengingat WA & Risiko** (atau klik ikon lonceng lalu *Buka pusat pengingat*).",
    "Klik baris member pada *Antrian pengingat & risiko* untuk melihat sisa hari, level risiko, dan pratinjau pesan.",
    "Klik **Kirim pesan** untuk mengirim pengingat; status berubah menjadi SENT. Jika pesan tidak sampai, klik **Tandai "
    "gagal** agar member tetap terpantau.",
    "Prioritaskan member dengan *badge* risiko **TINGGI**, lalu SEDANG, kemudian RENDAH."], True)
SUB("D. Cara Mengelola Katalog Produk dan Paket Layanan")
LI(["Katalog produk tampil otomatis di bagian **Produk** pada beranda; pengunjung memesan melalui tombol *Beli via WhatsApp* "
    "sehingga pesanan masuk ke WhatsApp admin.",
    "Untuk menambah, mengubah harga, atau menghapus produk, sampaikan data produk (nama, kategori, harga, deskripsi, foto) "
    "kepada tim pengembang karena pada versi MVP katalog dikelola melalui berkas konfigurasi.",
    "Untuk paket membership, buka menu **Paket Layanan**, pilih kategori, lalu klik **Tambah Paket Baru** atau **Edit "
    "paket**. Isi nama, harga, durasi, dan jumlah sesi PT, kemudian klik **Simpan perubahan paket**.",
    "Gunakan *toggle* pada kartu paket untuk menampilkan atau menyembunyikan paket dari halaman member."], True)
SUB("E. Cara Memperbarui Kehadiran Sesi PT (untuk Trainer/Staf)")
LI(["Buka menu **Booking Private PT**, pilih tanggal (default hari ini) dan nama trainer.",
    "Setelah sesi berlangsung, klik **Selesai**; jika member tidak datang, klik **Tidak hadir**.",
    "Untuk membatalkan sesi, klik **Batalkan + refund token** lalu konfirmasi; 1 token PT otomatis dikembalikan."], True)
NOTE("Jika tim menambahkan halaman admin untuk CRUD produk sebelum laporan dikumpulkan, perbarui poin D.2 dan Gambar 4.8.")

# ================================================================== LOG BOOK
H("Log Book Kegiatan Pribadi — Bima Rizqy Prasurya", 2)
NOTE("Baris di bawah diisi dari riwayat commit Git yang terlihat di repositori. Lengkapi/ubah sesuai kegiatan nyata "
     "(rapat, perancangan Figma, mentoring) — jangan mengarang aktivitas.")
TABLE("Tabel L.x  Log Book Kegiatan Bima Rizqy Prasurya",
      ["Minggu / Tanggal", "Kegiatan", "Hasil / Bukti"],
      [["Minggu 1 (19–25 Nov 2026)", "[Wawancara kebutuhan mitra, analisis alur bisnis]", "[Notulen / dokumen kebutuhan]"],
       ["Minggu 2 (26 Nov–2 Des 2026)", "[Perancangan wireframe & high-fidelity Figma, penyusunan Use Case, FR, BR]", "[Tautan Figma]"],
       ["3 Des 2026", "Membuat repositori GitHub proyek (*initial commit*)", "Commit \"Initial commit\""],
       ["5 Des 2026", "Meninjau dan menggabungkan *pull request* dokumentasi Data Science", "Merge PR #1"],
       ["9 Des 2026", "Meninjau dan menggabungkan *pull request* *back-end starter*", "Merge PR #2"],
       ["10 Des 2026", "Menambahkan *carousel* katalog produk dan login member dengan nomor telepon; menggabungkan cabang *backend* dan Data-Science", "Commit 56b02d2, bcaca2a, 2851e69"],
       ["Minggu 4 (10–16 Des 2026)", "[Pengujian Black-Box antarmuka, perbaikan bug, deployment]", "[Tabel 4.6, URL deployment]"],
       ["Minggu 5 (17–20 Des 2026)", "[Penyusunan laporan PL & panduan penggunaan]", "[Naskah laporan]"]],
      widths=[3.6, 6.6, 3.8], size=9.5)

# ================================================================== DAFTAR PUSTAKA
H("Daftar Pustaka (Porsi Bima — untuk di-merge Agus)", 2)
REFS = [
    "Figma. (n.d.). *Figma Help Center*. Diakses 13 Desember 2026, dari https://help.figma.com",
    "Fowler, M. (2004). *UML distilled: A brief guide to the standard object modeling language* (3rd ed.). Addison-Wesley.",
    "Garrett, J. J. (2011). *The elements of user experience: User-centered design for the web and beyond* (2nd ed.). New Riders.",
    "Krug, S. (2014). *Don't make me think, revisited: A common sense approach to web usability* (3rd ed.). New Riders.",
    "Marcotte, E. (2011). *Responsive web design*. A Book Apart.",
    "Meta Open Source. (n.d.). *React documentation*. Diakses 13 Desember 2026, dari https://react.dev",
    "Myers, G. J., Sandler, C., & Badgett, T. (2012). *The art of software testing* (3rd ed.). John Wiley & Sons.",
    "Nielsen, J. (1993). *Usability engineering*. Academic Press.",
    "Norman, D. A. (2013). *The design of everyday things* (Revised and expanded ed.). Basic Books.",
    "Pressman, R. S., & Maxim, B. R. (2020). *Software engineering: A practitioner's approach* (9th ed.). McGraw-Hill Education.",
    "Remix Software. (n.d.). *React Router documentation*. Diakses 13 Desember 2026, dari https://reactrouter.com",
    "Rumbaugh, J., Jacobson, I., & Booch, G. (2005). *The unified modeling language reference manual* (2nd ed.). Addison-Wesley.",
    "Sommerville, I. (2016). *Software engineering* (10th ed.). Pearson.",
    "Tailwind Labs. (n.d.). *Tailwind CSS documentation*. Diakses 13 Desember 2026, dari https://tailwindcss.com/docs",
    "Vite. (n.d.). *Vite documentation*. Diakses 13 Desember 2026, dari https://vite.dev/guide",
]
for ref in REFS:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.left_indent = Cm(1.25)
    p.paragraph_format.first_line_indent = Cm(-1.25)
    runs(p, ref)

# ================================================================== CATATAN KOORDINASI
doc.add_page_break()
H("Catatan Koordinasi & Temuan Ketidaksesuaian (HAPUS sebelum merge)", 2)
TABLE("Temuan dari pemeriksaan kode repositori vs. panduan/template",
      ["No", "Temuan", "Kepada", "Usulan tindakan"],
      [["1", "Katalog di kode berisi 12 produk, panduan menyebut 20 produk showcase", "Bima / Agus", "Tambah 8 produk di data.js atau ubah angka di laporan menjadi 12"],
       ["2", "Tidak ada halaman admin 'Kelola Produk'", "Bima", "Gambar 4.8 memakai katalog publik; atau buat halaman CRUD produk"],
       ["3", "Front-end masih memakai localStorage; belum memanggil API (Axios belum terpasang), padahal Abstrak menyebut Axios", "Davi / Agus", "Integrasikan API atau sesuaikan klaim di Abstrak & Bab 1"],
       ["4", "Skor risiko di UI = heuristik (schedule.js), bukan model XGBoost", "Naufal", "Hubungkan endpoint FastAPI; selaraskan Gambar 4.6 dengan output model"],
       ["5", "Pengingat WA di UI = simulasi template, bukan draf GenAI / WA Gateway", "Davi / Naufal", "Hubungkan Scheduler + WA Gateway; selaraskan Gambar 4.7"],
       ["6", "Seed member di aplikasi = 6 akun demo; dataset sintetis users.csv = 652 baris; angka '210 member' tidak ditemukan di repo", "Agnesia / Agus", "Pastikan sumber angka 210 sebelum dipakai di laporan"],
       ["7", "Trainer di aplikasi: Umi Aisyah, Kak Nadia, Kak Fitri; teks member menyebut Kak Hotija – Kak Meri", "Bima", "Samakan nama trainer dengan data mitra"],
       ["8", "ERD 14 tabel tidak memuat tabel produk", "Davi", "Tambahkan tabel products atau jelaskan katalog statis"],
       ["9", "Platform hosting/URL deployment belum diketahui", "Tim", "Isi di 4.2.3 dan Lampiran 4"]],
      widths=[0.8, 6.0, 2.4, 4.8], size=9)

doc.save(OUT)
print("OK ->", os.path.abspath(OUT))
