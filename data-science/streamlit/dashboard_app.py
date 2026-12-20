"""
Aisyah GYM Muslimah — Dashboard Analitik Bisnis & Prediksi Risiko (Streamlit)

Prototipe analitik Data Science yang memenuhi parameter utama:
1. Indikator bisnis (KPI) & filter interaktif (pendapatan, membership, PT, risiko renewal).
2. Pembaruan data melalui unggahan file (CSV/Excel) dan koneksi database PostgreSQL.
3. Prioritas data UMKM Aisyah Gym (koneksi DB primer / unggahan data primer UMKM,
   dengan fallback dataset sintetis terkalibrasi anti-PII di data/cleaned/).
4. Penyelarasan metrik untuk integrasi native ke aplikasi web admin React.js bersama tim Full-Stack.

Cara menjalankan (dari folder data-science/):
    streamlit run dashboard_app.py
"""

from __future__ import annotations

import os
from pathlib import Path
import pandas as pd
import streamlit as st

try:
    import plotly.express as px
    HAS_PLOTLY = True
except ImportError:
    HAS_PLOTLY = False


BASE_DIR = Path(__file__).resolve().parent.parent
CLEANED_DIR = BASE_DIR / "data" / "cleaned"
BACKEND_ENV = BASE_DIR.parent / "backend" / ".env"

st.set_page_config(
    page_title="Aisyah Gym — Analitik Bisnis & Risiko",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)


def read_env_defaults() -> dict[str, str]:
    """Baca konfigurasi PostgreSQL dari backend/.env jika tersedia."""
    defaults = {
        "DB_HOST": os.getenv("DB_HOST", "localhost"),
        "DB_PORT": os.getenv("DB_PORT", "5432"),
        "DB_NAME": os.getenv("DB_NAME", "aisyah_gym_revision"),
        "DB_USER": os.getenv("DB_USER", "postgres"),
        "DB_PASSWORD": os.getenv("DB_PASSWORD", ""),
    }
    if BACKEND_ENV.exists():
        for raw_line in BACKEND_ENV.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k in defaults and v:
                defaults[k] = v
    return defaults


def format_rupiah(amount: float) -> str:
    return f"Rp {amount:,.0f}".replace(",", ".")


def mask_phone(phone: object) -> str:
    """Samarkan nomor telepon agar tampilan dan ekspor CSV tetap aman (anti-PII)."""
    if pd.isna(phone):
        return "-"
    s = str(phone).strip()
    if len(s) <= 6:
        return "*" * len(s)
    return f"{s[:4]}****{s[-3:]}"


def format_user_ref(user_id: object) -> str:
    """Bentuk pengenal anonim USR-XXXX sesuai kontrak Data Science & Back-End."""
    try:
        return f"USR-{int(user_id):04d}"
    except (ValueError, TypeError):
        return "-"


@st.cache_data(ttl=120)
def load_csv_bundle() -> dict[str, pd.DataFrame]:
    """Muat dataset lokal Aisyah Gym dari data/cleaned/."""
    tables = [
        "users",
        "memberships",
        "membership_plans",
        "orders",
        "payments",
        "pt_bookings",
        "risk_predictions",
        "trainers",
    ]
    bundle: dict[str, pd.DataFrame] = {}
    for name in tables:
        path = CLEANED_DIR / f"{name}.csv"
        if path.exists():
            dtype_arg = {"phone": str} if name in ("users", "trainers") else None
            bundle[name] = pd.read_csv(path, dtype=dtype_arg)
        else:
            bundle[name] = pd.DataFrame()
    return bundle


def load_postgres_bundle(
    host: str, port: str, dbname: str, user: str, password: str
) -> dict[str, pd.DataFrame]:
    """Muat data langsung dari database PostgreSQL produksi/lokal."""
    import psycopg2  # noqa: PLC0415

    conn = psycopg2.connect(
        host=host,
        port=int(port),
        dbname=dbname,
        user=user,
        password=password,
        connect_timeout=5,
    )
    try:
        queries = {
            "users": "SELECT id, name, phone, role, is_active, created_at FROM users",
            "memberships": "SELECT id, user_id, plan_id, order_id, start_date, end_date, status FROM memberships",
            "membership_plans": (
                "SELECT id, name, category, duration_days, gym_daily_token_amount, "
                "pt_token_amount, price, is_active FROM membership_plans"
            ),
            "orders": "SELECT id, user_id, plan_id, total_amount, status, expired_at, created_at FROM orders",
            "payments": "SELECT id, order_id, gateway_ref, method, amount, status, paid_at FROM payments",
            "pt_bookings": (
                "SELECT id, user_id, token_id, trainer_id, session_date, start_time, "
                "end_time, tokens_used, status, created_at FROM pt_bookings"
            ),
            "risk_predictions": "SELECT id, membership_id, risk_level, score, predicted_at FROM risk_predictions",
            "trainers": "SELECT id, name, phone, is_active FROM trainers",
        }
        return {name: pd.read_sql_query(sql, conn) for name, sql in queries.items()}
    finally:
        conn.close()


def read_uploaded_table(uploaded_file) -> pd.DataFrame:
    if uploaded_file.name.lower().endswith((".xlsx", ".xls")):
        return pd.read_excel(uploaded_file)
    return pd.read_csv(uploaded_file)


def render_chart(
    df: pd.DataFrame,
    x: str,
    y: str,
    color: str | None = None,
    title: str = "",
    kind: str = "bar",
    color_discrete_map: dict[str, str] | None = None,
) -> None:
    if df.empty:
        st.info("Tidak ada data untuk filter yang dipilih.")
        return

    if HAS_PLOTLY:
        if kind == "line":
            fig = px.line(df, x=x, y=y, color=color, markers=True, title=title)
        elif kind == "pie":
            fig = px.pie(
                df,
                names=x,
                values=y,
                title=title,
                hole=0.45,
                color=x if color_discrete_map else None,
                color_discrete_map=color_discrete_map,
            )
        else:
            fig = px.bar(
                df,
                x=x,
                y=y,
                color=color,
                title=title,
                barmode="group",
                color_discrete_map=color_discrete_map,
            )
        fig.update_layout(margin=dict(l=10, r=10, t=42, b=10), height=350)
        st.plotly_chart(fig, use_container_width=True)
    else:
        st.markdown(f"**{title}**")
        if color and color in df.columns:
            chart_df = df.pivot_table(index=x, columns=color, values=y, aggfunc="sum", fill_value=0)
        else:
            chart_df = df.set_index(x)[[y]]
        if kind == "line":
            st.line_chart(chart_df)
        else:
            st.bar_chart(chart_df)


# ==================== SIDEBAR: SUMBER DATA & FILTER ====================
st.sidebar.title("Aisyah Gym · Analitik")
st.sidebar.caption("Dashboard Data Science & Indikator Bisnis")

data_source = st.sidebar.radio(
    "Sumber Data",
    [
        "Dataset UMKM Aisyah Gym (CSV Lokal)",
        "Unggah File (CSV / Excel)",
        "Koneksi Database PostgreSQL",
    ],
)

if st.sidebar.button("Muat Ulang Data", use_container_width=True):
    st.cache_data.clear()
    st.rerun()

bundle = load_csv_bundle()
source_label = "Dataset Sintetis Terkalibrasi Anti-PII UMKM (`data/cleaned/*.csv`)"

if data_source == "Unggah File (CSV / Excel)":
    st.sidebar.markdown("---")
    target_table = st.sidebar.selectbox(
        "Tabel yang Diperbarui",
        ["payments", "memberships", "pt_bookings", "risk_predictions", "users", "orders"],
        help="Pilih tabel yang ingin diperbarui dengan file primer UMKM.",
    )
    uploaded = st.sidebar.file_uploader(
        "Unggah file CSV atau Excel",
        type=["csv", "xlsx", "xls"],
        help="Kolom akan dicocokkan dengan struktur 14 tabel ERD Aisyah Gym.",
    )
    if uploaded is not None:
        try:
            df_up = read_uploaded_table(uploaded)
            bundle = {**bundle, target_table: df_up}
            source_label = f"Data Unggahan Primer (`{uploaded.name}` → tabel `{target_table}`, {len(df_up):,} baris)"
            st.sidebar.success(f"Berhasil memuat {len(df_up):,} baris ke `{target_table}`.")
        except Exception as exc:  # noqa: BLE001
            st.sidebar.error(f"Gagal membaca file: {exc}")

elif data_source == "Koneksi Database PostgreSQL":
    st.sidebar.markdown("---")
    env_def = read_env_defaults()
    with st.sidebar.expander("Konfigurasi PostgreSQL", expanded=True):
        db_host = st.text_input("Host", value=env_def["DB_HOST"])
        db_port = st.text_input("Port", value=env_def["DB_PORT"])
        db_name = st.text_input("Database", value=env_def["DB_NAME"])
        db_user = st.text_input("User", value=env_def["DB_USER"])
        db_pass = st.text_input("Password", value=env_def["DB_PASSWORD"], type="password")
    try:
        bundle = load_postgres_bundle(db_host, db_port, db_name, db_user, db_pass)
        source_label = f"Database PostgreSQL Primer (`{db_name}@{db_host}:{db_port}`)"
        st.sidebar.success("Terhubung ke PostgreSQL.")
    except Exception as exc:  # noqa: BLE001
        st.sidebar.warning(
            f"Koneksi PostgreSQL gagal ({exc}). Menggunakan dataset CSV lokal sebagai fallback."
        )

# Ambil tabel utama
users = bundle["users"].copy()
memberships = bundle["memberships"].copy()
plans = bundle["membership_plans"].copy()
orders = bundle["orders"].copy()
payments = bundle["payments"].copy()
bookings = bundle["pt_bookings"].copy()
risks = bundle["risk_predictions"].copy()
trainers = bundle["trainers"].copy()

# Normalisasi tanggal
if not payments.empty and "paid_at" in payments.columns:
    payments["paid_at_dt"] = pd.to_datetime(payments["paid_at"], errors="coerce")
else:
    payments["paid_at_dt"] = pd.NaT

if not memberships.empty and "start_date" in memberships.columns:
    memberships["start_dt"] = pd.to_datetime(memberships["start_date"], errors="coerce")
    memberships["end_dt"] = pd.to_datetime(memberships.get("end_date"), errors="coerce")
else:
    memberships["start_dt"] = pd.NaT
    memberships["end_dt"] = pd.NaT

if not bookings.empty and "session_date" in bookings.columns:
    bookings["session_dt"] = pd.to_datetime(bookings["session_date"], errors="coerce")
else:
    bookings["session_dt"] = pd.NaT

# Gabungkan payments dengan orders & plans untuk analisis kategori
if (
    not payments.empty
    and not orders.empty
    and {"order_id"}.issubset(payments.columns)
    and {"id", "plan_id"}.issubset(orders.columns)
):
    order_cols = [c for c in ["id", "plan_id", "user_id"] if c in orders.columns]
    pay_enriched = payments.merge(
        orders[order_cols].rename(columns={"id": "order_id"}),
        on="order_id",
        how="left",
    )
else:
    pay_enriched = payments.copy()

if not pay_enriched.empty and not plans.empty and "plan_id" in pay_enriched.columns:
    plan_cols = [c for c in ["id", "name", "category"] if c in plans.columns]
    pay_enriched = pay_enriched.merge(
        plans[plan_cols].rename(columns={"id": "plan_id", "name": "plan_name"}),
        on="plan_id",
        how="left",
    )
else:
    pay_enriched["category"] = "LAINNYA"
    pay_enriched["plan_name"] = "-"

# Gabungkan memberships dengan plans, users, dan risk_predictions terbaru
mem_enriched = memberships.copy()
if not mem_enriched.empty and "user_id" in mem_enriched.columns:
    mem_enriched["user_ref"] = mem_enriched["user_id"].apply(format_user_ref)

if not mem_enriched.empty and not plans.empty and "plan_id" in mem_enriched.columns:
    plan_cols = [c for c in ["id", "name", "category"] if c in plans.columns]
    mem_enriched = mem_enriched.merge(
        plans[plan_cols].rename(columns={"id": "plan_id", "name": "plan_name"}),
        on="plan_id",
        how="left",
    )

if not mem_enriched.empty and not users.empty and "user_id" in mem_enriched.columns:
    user_cols = [c for c in ["id", "name", "phone"] if c in users.columns]
    if "id" in user_cols:
        mem_enriched = mem_enriched.merge(
            users[user_cols].rename(columns={"id": "user_id", "name": "member_name"}),
            on="user_id",
            how="left",
        )
if "phone" in mem_enriched.columns:
    mem_enriched["phone_masked"] = mem_enriched["phone"].apply(mask_phone)

if not mem_enriched.empty and not risks.empty and "membership_id" in risks.columns:
    sort_col = "predicted_at" if "predicted_at" in risks.columns else risks.columns[0]
    latest_risk = risks.sort_values(sort_col).drop_duplicates("membership_id", keep="last")
    risk_cols = [c for c in ["membership_id", "risk_level", "score"] if c in latest_risk.columns]
    mem_enriched = mem_enriched.merge(
        latest_risk[risk_cols].rename(columns={"membership_id": "id"}),
        on="id",
        how="left",
    )
else:
    mem_enriched["risk_level"] = None
    mem_enriched["score"] = None

# ==================== FILTER BISNIS (SIDEBAR) ====================
st.sidebar.markdown("---")
st.sidebar.subheader("Filter Bisnis")

valid_dates = pd.concat(
    [
        payments["paid_at_dt"].dropna(),
        memberships["start_dt"].dropna(),
        bookings["session_dt"].dropna(),
    ]
)
if not valid_dates.empty:
    min_d = valid_dates.min().date()
    max_d = valid_dates.max().date()
else:
    min_d = pd.Timestamp.today().date() - pd.Timedelta(days=180)
    max_d = pd.Timestamp.today().date()

date_range = st.sidebar.date_input(
    "Rentang Tanggal", value=(min_d, max_d), min_value=min_d, max_value=max_d
)
start_f, end_f = (
    (date_range[0], date_range[1])
    if isinstance(date_range, tuple) and len(date_range) == 2
    else (min_d, max_d)
)

cat_opts = (
    sorted(plans["category"].dropna().unique().tolist())
    if not plans.empty and "category" in plans.columns
    else []
)
sel_cats = st.sidebar.multiselect("Kategori Paket", cat_opts, default=cat_opts)

status_opts = (
    sorted(memberships["status"].dropna().unique().tolist())
    if not memberships.empty and "status" in memberships.columns
    else []
)
sel_status = st.sidebar.multiselect("Status Membership", status_opts, default=status_opts)

risk_order = ["RENDAH", "SEDANG", "TINGGI"]
raw_risk_opts = (
    mem_enriched["risk_level"].dropna().unique().tolist()
    if "risk_level" in mem_enriched.columns
    else []
)
risk_opts = [r for r in risk_order if r in raw_risk_opts] + sorted(
    [r for r in raw_risk_opts if r not in risk_order]
)
sel_risks = st.sidebar.multiselect("Level Risiko Renewal", risk_opts, default=risk_opts)

bk_opts = (
    sorted(bookings["status"].dropna().unique().tolist())
    if not bookings.empty and "status" in bookings.columns
    else []
)
sel_bk_status = st.sidebar.multiselect("Status Booking PT", bk_opts, default=bk_opts)

# Terapkan filter secara ketat (baris NaN hanya ikut jika semua opsi aktif)
pay_f = pay_enriched.copy()
if not pay_f.empty and "paid_at_dt" in pay_f.columns:
    mask_date = pay_f["paid_at_dt"].isna() | (
        (pay_f["paid_at_dt"].dt.date >= start_f) & (pay_f["paid_at_dt"].dt.date <= end_f)
    )
    pay_f = pay_f[mask_date]
if not pay_f.empty and "category" in pay_f.columns and cat_opts:
    if len(sel_cats) == len(cat_opts):
        pay_f = pay_f[pay_f["category"].isin(sel_cats) | pay_f["category"].isna()]
    else:
        pay_f = pay_f[pay_f["category"].isin(sel_cats)]

mem_f = mem_enriched.copy()
if not mem_f.empty and "start_dt" in mem_f.columns:
    mem_f = mem_f[
        mem_f["start_dt"].isna()
        | ((mem_f["start_dt"].dt.date >= start_f) & (mem_f["start_dt"].dt.date <= end_f))
    ]
if not mem_f.empty and "status" in mem_f.columns and status_opts:
    mem_f = mem_f[mem_f["status"].isin(sel_status)]
if not mem_f.empty and "category" in mem_f.columns and cat_opts:
    if len(sel_cats) == len(cat_opts):
        mem_f = mem_f[mem_f["category"].isin(sel_cats) | mem_f["category"].isna()]
    else:
        mem_f = mem_f[mem_f["category"].isin(sel_cats)]
if not mem_f.empty and "risk_level" in mem_f.columns and risk_opts:
    if len(sel_risks) == len(risk_opts):
        mem_f = mem_f[mem_f["risk_level"].isin(sel_risks) | mem_f["risk_level"].isna()]
    else:
        mem_f = mem_f[mem_f["risk_level"].isin(sel_risks)]

bk_f = bookings.copy()
if not bk_f.empty and "session_dt" in bk_f.columns:
    bk_f = bk_f[
        bk_f["session_dt"].isna()
        | ((bk_f["session_dt"].dt.date >= start_f) & (bk_f["session_dt"].dt.date <= end_f))
    ]
if not bk_f.empty and "status" in bk_f.columns and bk_opts:
    bk_f = bk_f[bk_f["status"].isin(sel_bk_status)]

# ==================== HEADER & KPI BISNIS ====================
st.title("Aisyah Gym — Dashboard Analitik Bisnis & Risiko")
st.caption(f"Sumber aktif: {source_label}")

total_members = (
    int((users["role"] == "USER").sum())
    if not users.empty and "role" in users.columns
    else len(users)
)
active_mem = (
    int(mem_f["status"].isin(["AKTIF", "AKAN_HABIS"]).sum())
    if not mem_f.empty and "status" in mem_f.columns
    else 0
)
expiring_mem = (
    int((mem_f["status"] == "AKAN_HABIS").sum())
    if not mem_f.empty and "status" in mem_f.columns
    else 0
)
paid_df = (
    pay_f[pay_f["status"] == "PAID"]
    if not pay_f.empty and "status" in pay_f.columns
    else pay_f
)
total_revenue = (
    float(paid_df["amount"].sum())
    if not paid_df.empty and "amount" in paid_df.columns
    else 0.0
)
high_risk_total = (
    int((mem_f["risk_level"] == "TINGGI").sum())
    if not mem_f.empty and "risk_level" in mem_f.columns
    else 0
)
high_risk_active = (
    int(
        (
            (mem_f["risk_level"] == "TINGGI")
            & (mem_f["status"].isin(["AKTIF", "AKAN_HABIS"]))
        ).sum()
    )
    if not mem_f.empty and {"risk_level", "status"}.issubset(mem_f.columns)
    else 0
)

c1, c2, c3, c4, c5 = st.columns(5)
c1.metric("Total Member", f"{total_members:,}")
c2.metric("Membership Aktif", f"{active_mem:,}")
c3.metric("Akan Habis (Follow-up)", f"{expiring_mem:,}")
c4.metric("Pendapatan Lunas", format_rupiah(total_revenue))
c5.metric(
    "Risiko Tinggi (Aktif)",
    f"{high_risk_active:,}",
    delta=f"{high_risk_total:,} total historis",
    delta_color="off",
    help="Angka utama menampilkan member berjalan (AKTIF/AKAN_HABIS) berisiko TINGGI; teks di bawah adalah total termasuk siklus KEDALUWARSA.",
)

# ==================== TABS ANALITIK ====================
tab1, tab2, tab3, tab4 = st.tabs(
    [
        "Pendapatan & Paket",
        "Membership & Risiko Renewal",
        "Operasional Private PT",
        "Data & Pembaruan",
    ]
)

with tab1:
    col_a, col_b = st.columns([3, 2])
    with col_a:
        if not paid_df.empty and "paid_at_dt" in paid_df.columns:
            monthly = (
                paid_df.dropna(subset=["paid_at_dt"])
                .assign(bulan=lambda d: d["paid_at_dt"].dt.to_period("M").astype(str))
                .groupby("bulan", as_index=False)["amount"]
                .sum()
                .sort_values("bulan")
            )
            render_chart(
                monthly,
                x="bulan",
                y="amount",
                title="Tren Pendapatan Bulanan (Lunas)",
                kind="line",
            )
        else:
            st.info("Data tanggal pembayaran belum tersedia.")
    with col_b:
        if not paid_df.empty and "category" in paid_df.columns:
            by_cat = (
                paid_df.groupby("category", as_index=False)["amount"]
                .sum()
                .sort_values("amount", ascending=False)
            )
            render_chart(
                by_cat,
                x="category",
                y="amount",
                title="Komposisi Pendapatan per Kategori",
                kind="pie",
            )

    if not paid_df.empty and "method" in paid_df.columns:
        by_method = (
            paid_df.groupby("method", as_index=False)["amount"]
            .sum()
            .sort_values("amount", ascending=False)
        )
        render_chart(
            by_method,
            x="method",
            y="amount",
            title="Pendapatan per Metode Pembayaran",
            kind="bar",
        )

with tab2:
    col_c, col_d = st.columns(2)
    with col_c:
        if not mem_f.empty and "status" in mem_f.columns:
            st_counts = mem_f["status"].value_counts().reset_index()
            st_counts.columns = ["status", "jumlah"]
            render_chart(
                st_counts,
                x="status",
                y="jumlah",
                title="Distribusi Status Membership",
                kind="bar",
            )
    with col_d:
        if (
            not mem_f.empty
            and "risk_level" in mem_f.columns
            and mem_f["risk_level"].notna().any()
        ):
            rk_counts = mem_f["risk_level"].dropna().value_counts().reset_index()
            rk_counts.columns = ["risk_level", "jumlah"]
            render_chart(
                rk_counts,
                x="risk_level",
                y="jumlah",
                title="Distribusi Risiko Keterlambatan Renewal",
                kind="pie",
                color_discrete_map={
                    "RENDAH": "#2A9D8F",
                    "SEDANG": "#E9C46A",
                    "TINGGI": "#E76F51",
                },
            )
        else:
            st.info("Belum ada data prediksi risiko untuk filter saat ini.")

    st.subheader("Daftar Prioritas Follow-up Member (Risiko Tinggi / Akan Habis)")
    only_active_prio = st.checkbox(
        "Fokus pada siklus berjalan saja (AKTIF / AKAN_HABIS)", value=True
    )
    if not mem_f.empty:
        base_prio = (
            mem_f[mem_f["status"].isin(["AKTIF", "AKAN_HABIS"])]
            if only_active_prio and "status" in mem_f.columns
            else mem_f
        )
        prio = base_prio[
            (base_prio["risk_level"] == "TINGGI") | (base_prio["status"] == "AKAN_HABIS")
        ].copy()
        cols_show = [
            c
            for c in [
                "user_ref",
                "member_name",
                "phone_masked",
                "plan_name",
                "status",
                "end_date",
                "risk_level",
                "score",
            ]
            if c in prio.columns
        ]
        if "score" in cols_show:
            prio_view = prio[cols_show].sort_values(
                by="score", ascending=False, na_position="last"
            )
        else:
            prio_view = prio[cols_show]

        st.dataframe(prio_view, use_container_width=True)
        st.download_button(
            "Unduh Daftar Follow-up (CSV — Anti-PII)",
            data=prio_view.to_csv(index=False).encode("utf-8"),
            file_name="prioritas-followup-aisyah-gym.csv",
            mime="text/csv",
        )

with tab3:
    if not bk_f.empty and not trainers.empty and "trainer_id" in bk_f.columns:
        bk_tr = bk_f.merge(
            trainers[["id", "name"]].rename(
                columns={"id": "trainer_id", "name": "trainer_name"}
            ),
            on="trainer_id",
            how="left",
        )
        per_tr = (
            bk_tr.groupby(["trainer_name", "status"], as_index=False)
            .size()
            .rename(columns={"size": "jumlah"})
        )
        render_chart(
            per_tr,
            x="trainer_name",
            y="jumlah",
            color="status",
            title="Rekap Sesi Private PT per Trainer",
            kind="bar",
        )
    else:
        st.info("Data booking PT tidak tersedia untuk filter saat ini.")

with tab4:
    st.markdown("**Ringkasan Jumlah Baris per Tabel Aktif**")
    summary = pd.DataFrame(
        [
            {
                "Tabel": name,
                "Jumlah Baris": len(df),
                "Kolom": ", ".join(df.columns[:8])
                + ("..." if len(df.columns) > 8 else ""),
            }
            for name, df in bundle.items()
        ]
    )
    st.dataframe(summary, use_container_width=True)
    st.markdown("**Preview Transaksi Pembayaran Terfilter (50 Baris Pertama)**")
    st.dataframe(pay_f.head(50), use_container_width=True)
