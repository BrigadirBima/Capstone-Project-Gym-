"""Membuat Gambar 3.2 (Alur Bisnis) dan Gambar 3.3 (Use Case) untuk Laporan PL.
Jalankan: python laporan-pl/scripts/diagrams.py
"""
import os
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Ellipse, Rectangle, Polygon

OUT = os.path.join(os.path.dirname(__file__), "..", "gambar")
os.makedirs(OUT, exist_ok=True)
plt.rcParams["font.family"] = "DejaVu Sans"

PINK = "#FCE4EF"
MAROON = "#4F1B37"
GREY = "#F3F3F3"


# ---------------------------------------------------------------- helpers
def box(ax, x, y, w, h, text, fc="white", ec=MAROON, fs=9, round_=True, bold=False):
    style = "round,pad=0.02,rounding_size=0.15" if round_ else "square,pad=0.02"
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle=style, fc=fc, ec=ec, lw=1.3))
    ax.text(x, y, text, ha="center", va="center", fontsize=fs, wrap=True,
            fontweight="bold" if bold else "normal", color="#222")


def diamond(ax, x, y, w, h, text, fs=8.5):
    pts = [(x, y + h / 2), (x + w / 2, y), (x, y - h / 2), (x - w / 2, y)]
    ax.add_patch(Polygon(pts, closed=True, fc="#FFF4D6", ec=MAROON, lw=1.3))
    ax.text(x, y, text, ha="center", va="center", fontsize=fs)


def terminal(ax, x, y, w, h, text):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h,
                                boxstyle="round,pad=0.02,rounding_size=0.35", fc=MAROON, ec=MAROON))
    ax.text(x, y, text, ha="center", va="center", fontsize=9, color="white", fontweight="bold")


def arrow(ax, x1, y1, x2, y2, label=None, lx=0, ly=0, style="-|>", ls="-"):
    ax.annotate("", xy=(x2, y2), xytext=(x1, y1),
                arrowprops=dict(arrowstyle=style, color="#333", lw=1.1, linestyle=ls, shrinkA=0, shrinkB=0))
    if label:
        ax.text((x1 + x2) / 2 + lx, (y1 + y2) / 2 + ly, label, fontsize=8, color="#333",
                ha="center", va="center", bbox=dict(fc="white", ec="none", pad=0.5))


def poly_arrow(ax, pts, label=None, lpos=None):
    for (a, b) in zip(pts[:-2], pts[1:-1]):
        ax.plot([a[0], b[0]], [a[1], b[1]], color="#333", lw=1.1)
    arrow(ax, *pts[-2], *pts[-1])
    if label and lpos:
        ax.text(*lpos, label, fontsize=8, ha="center", va="center", bbox=dict(fc="white", ec="none", pad=0.5))


# ---------------------------------------------------------------- Gambar 3.2
def alur_bisnis():
    fig, ax = plt.subplots(figsize=(12, 14.5))
    ax.set_xlim(0, 12)
    ax.set_ylim(0.0, 15)
    ax.axis("off")

    lanes = [("Pengunjung / Member", 0.0, 3.2), ("Aplikasi Web Aisyah Gym", 3.2, 6.9),
             ("Admin (Umi) & Staf", 6.9, 9.6), ("Layanan Otomatis\n(Scheduler, ML, WA)", 9.6, 12.0)]
    for i, (name, x0, x1) in enumerate(lanes):
        ax.add_patch(Rectangle((x0, 0.9), x1 - x0, 13.4, fc=GREY if i % 2 == 0 else "white", ec="#999", lw=0.8))
        ax.add_patch(Rectangle((x0, 14.3), x1 - x0, 0.7, fc=MAROON, ec="#999", lw=0.8))
        ax.text((x0 + x1) / 2, 14.65, name, ha="center", va="center", color="white", fontsize=9.5, fontweight="bold")

    A, W = 1.6, 2.8           # lajur 1
    B, WB = 5.05, 3.2         # lajur 2
    C, WC = 8.25, 2.4         # lajur 3
    D, WD = 10.8, 2.1         # lajur 4
    H = 0.75

    terminal(ax, A, 13.6, 2.2, 0.55, "Mulai")
    box(ax, A, 12.6, W, H, "Membuka website\n(beranda, fasilitas, paket)")
    diamond(ax, A, 11.25, 2.6, 1.1, "Tujuan\npengunjung?")
    box(ax, B, 11.25, WB, H, "Katalog produk: filter kategori\n& tombol \"Beli via WhatsApp\"")
    box(ax, B, 10.15, WB, 0.65, "Redirect wa.me ke admin\n(pesan otomatis nama produk)", fc=PINK)
    terminal(ax, B, 9.35, 1.8, 0.42, "Selesai")
    box(ax, A, 9.6, W, H, "Registrasi / Login\n(nomor WhatsApp + password)")
    box(ax, A, 8.35, W, H, "Memilih paket membership /\ntop-up token PT & metode bayar", fs=8.6)
    box(ax, B, 8.35, WB, 0.9, "Mencatat transaksi (PAID),\nmengaktifkan / memperpanjang\nmasa aktif & menambah token")
    box(ax, A, 7.0, W, H, "Booking sesi PT di kalender /\nmemakai token akses harian", fs=8.6)
    box(ax, B, 7.0, WB, H, "Validasi slot & saldo token,\nmenyimpan booking (−1 token)")
    box(ax, C, 7.0, WC, 0.9, "Memperbarui kehadiran:\nSelesai / Tidak hadir /\nBatal + refund")
    box(ax, B, 5.6, WB, 0.9, "Menghitung status masa aktif\n(Aktif / Akan habis ≤7 hari /\nKedaluwarsa) & skor risiko")
    box(ax, C, 5.6, WC, 0.9, "Memantau Dashboard:\nKPI, prioritas tindak\nlanjut, laporan")
    box(ax, D, 5.6, WD, 0.9, "Model klasifikasi\nrisiko (FastAPI)*", fc="#EAF4FF")
    diamond(ax, B, 4.05, 3.0, 1.15, "Masa aktif ≤ 7 hari\natau kedaluwarsa?")
    box(ax, C, 4.05, WC, 0.9, "Pusat Pengingat WA:\npratinjau pesan, Kirim /\nTandai gagal")
    box(ax, D, 4.05, WD, 0.9, "Scheduler H-7, H-5,\nH-2, H-0 + draf\nGenAI & WA Gateway*", fc="#EAF4FF")
    box(ax, B, 2.95, WB, 0.55, "Tetap dipantau di dashboard")
    terminal(ax, A, 2.95, 2.2, 0.55, "Selesai")
    box(ax, C, 1.75, WC, 0.75, "Status pengingat:\nSCHEDULED → SENT / FAILED")
    box(ax, A, 1.75, W, H, "Menerima pengingat WA\nlalu memperpanjang paket")

    r = lambda x, w: x + w / 2   # tepi kanan
    l = lambda x, w: x - w / 2   # tepi kiri
    arrow(ax, A, 13.32, A, 12.98)
    arrow(ax, A, 12.22, A, 11.8)
    arrow(ax, A + 1.3, 11.25, l(B, WB), 11.25, "Beli produk", 0, 0.25)
    arrow(ax, B, 10.87, B, 10.48)
    arrow(ax, B, 9.82, B, 9.56)
    arrow(ax, A, 10.7, A, 9.98, "Jadi member", 0.65, 0)
    arrow(ax, A, 9.22, A, 8.73)
    arrow(ax, r(A, W), 8.35, l(B, WB), 8.35)
    arrow(ax, A, 7.97, A, 7.38)
    arrow(ax, r(A, W), 7.0, l(B, WB), 7.0)
    arrow(ax, r(B, WB), 7.0, l(C, WC), 7.0)
    poly_arrow(ax, [(C, 6.55), (C, 6.3), (B, 6.3), (B, 6.05)])
    arrow(ax, r(B, WB), 5.6, l(C, WC), 5.6)
    arrow(ax, l(D, WD), 5.6, r(C, WC), 5.6, ls="--")
    arrow(ax, B, 5.15, B, 4.63)
    arrow(ax, B + 1.5, 4.05, l(C, WC), 4.05, "Ya", 0, 0.22)
    arrow(ax, r(C, WC), 4.05, l(D, WD), 4.05, ls="--")
    arrow(ax, B, 3.48, B, 3.23, "Tidak", 0.4, 0)
    arrow(ax, l(B, WB), 2.95, A + 1.1, 2.95)
    arrow(ax, C, 3.6, C, 2.13)
    arrow(ax, l(C, WC), 1.75, r(A, W), 1.75)
    poly_arrow(ax, [(l(A, W), 1.75), (0.1, 1.75), (0.1, 8.35), (l(A, W), 8.35)], "Perpanjang", (0.42, 5.0))

    ax.text(6.0, 0.55, "* Komponen layanan otomatis dikembangkan tim Back-End & ML; pada MVP front-end, skor risiko memakai "
            "heuristik dan pengiriman WA masih simulasi.", ha="center", fontsize=7.5, style="italic", color="#444")
    fig.savefig(os.path.join(OUT, "gambar_3_2_alur_bisnis.png"), dpi=200, bbox_inches="tight")
    plt.close(fig)

# ---------------------------------------------------------------- Gambar 3.3
def actor(ax, x, y, name):
    ax.add_patch(plt.Circle((x, y + 0.55), 0.18, fc="white", ec="#222", lw=1.3))
    ax.plot([x, x], [y + 0.37, y - 0.15], color="#222", lw=1.3)
    ax.plot([x - 0.3, x + 0.3], [y + 0.2, y + 0.2], color="#222", lw=1.3)
    ax.plot([x, x - 0.25], [y - 0.15, y - 0.55], color="#222", lw=1.3)
    ax.plot([x, x + 0.25], [y - 0.15, y - 0.55], color="#222", lw=1.3)
    ax.text(x, y - 0.8, name, ha="center", va="top", fontsize=9, fontweight="bold")


def usecase(ax, x, y, text, w=3.3, h=0.62, fc="white"):
    ax.add_patch(Ellipse((x, y), w, h, fc=fc, ec=MAROON, lw=1.2))
    ax.text(x, y, text, ha="center", va="center", fontsize=8.2)


def line(ax, a, b, ls="-"):
    ax.plot([a[0], b[0]], [a[1], b[1]], color="#555", lw=0.9, linestyle=ls)


def use_case():
    fig, ax = plt.subplots(figsize=(13, 15))
    ax.set_xlim(0, 13)
    ax.set_ylim(-0.4, 15.5)
    ax.axis("off")
    ax.add_patch(Rectangle((2.2, 1.2), 8.6, 13.7, fc="white", ec="#222", lw=1.4))
    ax.text(6.5, 14.6, "Aisyah Gym Management & Smart Reminder System", ha="center", fontsize=11, fontweight="bold")

    L, R = 4.45, 8.55  # kolom use case
    uc_left = {
        "beranda": (L, 13.8, "Melihat beranda, fasilitas\n& paket layanan"),
        "katalog": (L, 13.0, "Melihat katalog produk\n(filter kategori)"),
        "wa_produk": (L, 12.2, "Memesan produk\nvia WhatsApp"),
        "register": (L, 11.4, "Registrasi akun member"),
        "login": (L, 10.6, "Login (nomor HP\n+ password)"),
        "beli": (L, 9.8, "Membeli / memperpanjang\npaket membership"),
        "booking": (L, 9.0, "Booking sesi Private PT\n(kalender & token)"),
        "harian": (L, 8.2, "Memakai token\nakses gym harian"),
        "dash_member": (L, 7.4, "Melihat dasbor member\n(masa aktif, token, riwayat)"),
        "batal": (L, 6.6, "Membatalkan booking\n(+ refund token)"),
    }
    uc_right = {
        "login_admin": (R, 13.8, "Login admin"),
        "dashboard": (R, 13.0, "Memantau dashboard\nretensi & KPI"),
        "member": (R, 12.2, "Mengelola data member\n& penyesuaian token PT"),
        "paket": (R, 11.4, "Mengelola paket layanan"),
        "trainer": (R, 10.6, "Mengelola trainer\n& slot jadwal"),
        "kehadiran": (R, 9.8, "Memperbarui kehadiran\nbooking PT"),
        "transaksi": (R, 9.0, "Memantau transaksi\npembayaran"),
        "laporan": (R, 8.2, "Melihat laporan\n& unduh CSV"),
        "pengingat": (R, 7.4, "Mengirim / menandai\npengingat WhatsApp"),
        "risiko": (R, 6.6, "Memantau risiko\nketerlambatan perpanjangan"),
    }
    uc_sys = {
        "status": (6.5, 4.9, "Menghitung status masa aktif\n& skor risiko"),
        "jadwal_wa": (6.5, 3.9, "Menjadwalkan pengingat WA\nH-7, H-5, H-2, H-0*"),
        "draf": (6.5, 2.9, "Membuat draf pesan\npengingat (GenAI)*"),
        "prediksi": (6.5, 1.9, "Memprediksi kelas risiko\n(model ML via FastAPI)*"),
    }
    for d in (uc_left, uc_right, uc_sys):
        for k, (x, y, t) in d.items():
            usecase(ax, x, y, t, fc="#EAF4FF" if t.endswith("*") else "white")

    actors = {
        "Pengunjung": (0.9, 12.6),
        "Member": (0.9, 8.6),
        "Admin / Owner\n(Umi)": (12.1, 11.6),
        "Trainer / Staf\n(Kak Meri)": (12.1, 8.4),
        "Sistem Otomatis\n(Scheduler & AI)": (12.1, 3.4),
    }
    for n, (x, y) in actors.items():
        actor(ax, x, y, n)

    def edge_l(actor_pos, keys, d):
        for k in keys:
            x, y, _ = d[k]
            line(ax, (actor_pos[0] + 0.35, actor_pos[1] + 0.2), (x - 1.65, y))

    def edge_r(actor_pos, keys, d):
        for k in keys:
            x, y, _ = d[k]
            line(ax, (actor_pos[0] - 0.35, actor_pos[1] + 0.2), (x + 1.65, y))

    edge_l(actors["Pengunjung"], ["beranda", "katalog", "wa_produk", "register"], uc_left)
    edge_l(actors["Member"], ["login", "beli", "booking", "harian", "dash_member", "batal"], uc_left)
    # generalisasi Member -> Pengunjung
    ax.annotate("", xy=(0.9, 11.75), xytext=(0.9, 9.35),
                arrowprops=dict(arrowstyle="-|>", color="#222", lw=1.0, fc="white"))
    edge_r(actors["Admin / Owner\n(Umi)"], list(uc_right.keys()), uc_right)
    edge_r(actors["Trainer / Staf\n(Kak Meri)"], ["kehadiran", "dashboard"], uc_right)
    for k in uc_sys:
        x, y, _ = uc_sys[k]
        line(ax, (11.75, 3.6), (x + 1.65, y))

    # relasi include / extend
    def dep(a, b, label):
        ax.annotate("", xy=b, xytext=a, arrowprops=dict(arrowstyle="->", color="#777", lw=0.9, linestyle="--"))
        ax.text((a[0] + b[0]) / 2 + 0.15, (a[1] + b[1]) / 2, label, fontsize=7, color="#555", style="italic")

    dep((R - 0.4, 6.29), (7.4, 5.2), "«include»")
    dep((6.5, 3.6), (6.5, 3.22), "«include»")

    ax.text(6.5, 0.0, "* Use case layanan otomatis dikembangkan tim Back-End/ML dan diintegrasikan bertahap; "
            "pada MVP front-end masih berupa heuristik/simulasi.", ha="center", fontsize=7.5, style="italic", color="#444")
    fig.savefig(os.path.join(OUT, "gambar_3_3_use_case.png"), dpi=200, bbox_inches="tight")
    plt.close(fig)


if __name__ == "__main__":
    alur_bisnis()
    use_case()
    print("OK ->", os.path.abspath(OUT))
