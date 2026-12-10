#!/usr/bin/env python
"""TC-05 — Validasi otomatis kualitas data, aturan bisnis (BR-01..BR-10) & anti-PII
Proyek : Aisyah GYM Muslimah (Tim A26-CS067) — ERD Final 14 Tabel FS
Jalankan dari root proyek:  python scripts/validate_dataset.py
"""
import json
import re
import sys
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
CLEAN = BASE / "data" / "cleaned"
DEMO_DATE = pd.Timestamp("2026-12-15")
DEMO_DT_END = pd.Timestamp("2026-12-15 23:59:59")

SCHEMA = {
    "users": ["id", "name", "phone", "password_hash", "role", "is_active", "created_at"],
    "membership_plans": ["id", "name", "category", "duration_days", "gym_daily_token_amount", "pt_token_amount", "price", "is_active"],
    "orders": ["id", "user_id", "plan_id", "total_amount", "status", "expired_at", "created_at"],
    "payments": ["id", "order_id", "gateway_ref", "method", "amount", "status", "paid_at"],
    "payment_webhook_logs": ["id", "payment_id", "payload", "signature_valid", "received_at"],
    "memberships": ["id", "user_id", "plan_id", "order_id", "start_date", "end_date", "status"],
    "tokens": ["id", "user_id", "token_type", "balance", "updated_at"],
    "token_transactions": ["id", "token_id", "user_id", "order_id", "change_amount", "balance_after", "reason", "reference_type", "reference_id", "created_at"],
    "gym_daily_accesses": ["id", "user_id", "token_id", "access_date", "status", "created_at"],
    "trainers": ["id", "name", "phone", "is_active"],
    "trainer_schedules": ["id", "trainer_id", "day_of_week", "start_time", "end_time", "is_active"],
    "pt_bookings": ["id", "user_id", "token_id", "trainer_id", "session_date", "start_time", "end_time", "tokens_used", "status", "created_at"],
    "risk_predictions": ["id", "membership_id", "risk_level", "score", "predicted_at"],
    "reminder_logs": ["id", "membership_id", "type", "message", "status", "scheduled_at", "sent_at"],
}

ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_TIME = re.compile(r"^\d{2}:\d{2}:\d{2}$")
ISO_TS = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$")
SAFE_PHONE = re.compile(r"^62800000\d{4}$")

def ok(msg):
    print(f"[PASS] {msg}")

# ---------------------------------------------------------------- 1. Keberadaan 14 file & skema kolom
dfs = {}
for tbl, cols in SCHEMA.items():
    p = CLEAN / f"{tbl}.csv"
    assert p.exists(), f"File tidak ditemukan: {p}"
    df = pd.read_csv(p, dtype=str, keep_default_na=False, na_values=[""])
    assert list(df.columns) == cols, f"Skema {tbl} tidak sesuai kontrak: {list(df.columns)}"
    dfs[tbl] = df
ok("1. Keberadaan 14 file & skema kolom 100% sesuai kontrak ERD FS")

u = dfs["users"]
mp = dfs["membership_plans"]
o = dfs["orders"]
p = dfs["payments"]
pw = dfs["payment_webhook_logs"]
ms = dfs["memberships"]
tok = dfs["tokens"]
tx = dfs["token_transactions"]
gda = dfs["gym_daily_accesses"]
tr = dfs["trainers"]
ts = dfs["trainer_schedules"]
ptb = dfs["pt_bookings"]
rp = dfs["risk_predictions"]
rl = dfs["reminder_logs"]

# ---------------------------------------------------------------- 2. Zero duplicate PK & unique keys
for tbl, df in dfs.items():
    assert df["id"].is_unique, f"Duplikat PK id pada {tbl}"
assert u["phone"].is_unique, "Duplikat users.phone"
assert tr["phone"].is_unique, "Duplikat trainers.phone"
assert p["order_id"].is_unique, "Duplikat payments.order_id"
assert p["gateway_ref"].is_unique, "Duplikat payments.gateway_ref"
assert ms["order_id"].is_unique, "Duplikat memberships.order_id"
assert not tok.duplicated(subset=["user_id", "token_type"]).any(), "Duplikat (user_id, token_type) pada tokens"
ok("2. Zero duplicate pada seluruh 14 PK & kunci unik")

# ---------------------------------------------------------------- 3. Zero null pada kolom wajib
NULLABLE = {
    "payments": {"paid_at"},
    "token_transactions": {"order_id", "reference_type", "reference_id"},
    "reminder_logs": {"sent_at"},
}
for tbl, df in dfs.items():
    req = [c for c in df.columns if c not in NULLABLE.get(tbl, set())]
    nulls = df[req].isna().sum()
    assert nulls.sum() == 0, f"Null pada kolom wajib {tbl}: {nulls[nulls > 0].to_dict()}"
assert ((p["status"].isin(["PAID", "REFUNDED"])) == p["paid_at"].notna()).all(), "payments.paid_at inkonsisten dengan status"
assert ((rl["status"] == "SENT") == rl["sent_at"].notna()).all(), "reminder_logs.sent_at inkonsisten dengan status"
assert not tx["order_id"].dropna().str.contains(r"\.").any(), "token_transactions.order_id mengandung titik desimal"
ok("3. Zero null pada seluruh kolom wajib & aturan kolom nullable terpenuhi")

# ---------------------------------------------------------------- 4. Integritas Foreign Key & JSON payload
fk_pairs = [
    (o, "user_id", u, "id"), (o, "plan_id", mp, "id"),
    (p, "order_id", o, "id"), (pw, "payment_id", p, "id"),
    (ms, "user_id", u, "id"), (ms, "plan_id", mp, "id"), (ms, "order_id", o, "id"),
    (tok, "user_id", u, "id"),
    (tx, "token_id", tok, "id"), (tx, "user_id", u, "id"),
    (gda, "user_id", u, "id"), (gda, "token_id", tok, "id"),
    (ts, "trainer_id", tr, "id"),
    (ptb, "user_id", u, "id"), (ptb, "token_id", tok, "id"), (ptb, "trainer_id", tr, "id"),
    (rp, "membership_id", ms, "id"), (rl, "membership_id", ms, "id"),
]
for child, fk_col, parent, pk_col in fk_pairs:
    assert child[fk_col].isin(parent[pk_col]).all(), f"Orphan FK: {fk_col}"
assert tx["order_id"].dropna().isin(o["id"]).all(), "Orphan FK: token_transactions.order_id"
for s in pw["payload"]:
    json.loads(s)
ok("4. Integritas seluruh Foreign Key (0 orphan) & JSON webhook valid 100%")

# ---------------------------------------------------------------- 5. 12 ENUM baku FS & aturan bisnis BR-01..BR-10
assert set(u["role"]) <= {"ADMIN", "USER"}
assert set(mp["category"]) <= {"GYM_REGULER", "PT_TOPUP", "BUNDLING"} and len(mp) == 8
assert set(o["status"]) <= {"PENDING", "PAID", "CANCELLED", "EXPIRED"}
assert set(p["status"]) <= {"PENDING", "PAID", "FAILED", "EXPIRED", "REFUNDED"}
assert set(p["method"]) <= {"QRIS", "VA_BCA", "VA_BRI", "VA_MANDIRI", "EWALLET_GOPAY", "EWALLET_OVO"}
assert set(ms["status"]) <= {"AKTIF", "AKAN_HABIS", "KEDALUWARSA", "DIBATALKAN"}
assert set(tok["token_type"]) <= {"GYM_DAILY", "PT_SESSION"}
assert set(tx["reason"]) <= {"PURCHASE", "REDEEM_GYM_DAILY", "BOOKING_PT", "REFUND_CANCEL", "ADMIN_ADJUSTMENT"}
assert set(gda["status"]) <= {"ACTIVE", "CANCELLED"}
assert set(ptb["status"]) <= {"BOOKED", "CANCELLED", "COMPLETED", "NO_SHOW"}
assert set(rp["risk_level"]) <= {"TINGGI", "SEDANG", "RENDAH"}
assert set(rl["type"]) <= {"H7", "H5", "H2", "H0", "PT_SESSION", "PAYMENT"}
assert set(rl["status"]) <= {"SCHEDULED", "SENT", "FAILED", "CANCELLED"}

op = o.merge(p, left_on="id", right_on="order_id", suffixes=("_o", "_p"))
assert len(op) == len(o) == len(p), "Relasi 1-to-1 orders-payments tidak lengkap"
assert (pd.to_numeric(op["total_amount"]) == pd.to_numeric(op["amount"])).all(), "Nominal orders != payments"
assert (pd.to_datetime(p["paid_at"].dropna()) <= DEMO_DT_END).all(), "paid_at melewati DEMO_DATE"

ms_s = pd.to_datetime(ms["start_date"], format="%Y-%m-%d")
ms_e = pd.to_datetime(ms["end_date"], format="%Y-%m-%d")
assert ((ms_e - ms_s).dt.days == 30).all(), "Durasi membership bukan 30 hari"
delta = (ms_e - DEMO_DATE).dt.days
exp_st = pd.Series("AKTIF", index=ms.index).mask(delta <= 7, "AKAN_HABIS").mask(delta < 0, "KEDALUWARSA")
assert (ms["status"] == exp_st).all(), "memberships.status tidak konsisten dengan DEMO_DATE"

tok_bal = pd.to_numeric(tok["balance"])
tx_chg = pd.to_numeric(tx["change_amount"])
tx_bal_after = pd.to_numeric(tx["balance_after"])
assert (tok_bal >= 0).all() and (tx_bal_after >= 0).all(), "Ada saldo token negatif"
tx_calc = tx.assign(chg=tx_chg, dt=pd.to_datetime(tx["created_at"]), id_num=pd.to_numeric(tx["id"])).sort_values(["token_id", "dt", "id_num"])
tx_calc["recomp"] = tx_calc.groupby("token_id")["chg"].cumsum()
assert (tx_calc["recomp"] >= 0).all(), "Running balance kronologis pernah negatif"
sum_by_tok = tx_calc.groupby("token_id")["chg"].sum()
assert (tok_bal == tok["id"].map(sum_by_tok).fillna(0).astype(int)).all(), "tokens.balance != SUM(token_transactions)"

gda_act = gda[gda["status"] == "ACTIVE"]
assert not gda_act.duplicated(subset=["user_id", "access_date"]).any(), "BR-03 dilanggar: duplikat gym harian aktif"
ptb_dt = pd.to_datetime(ptb["session_date"], format="%Y-%m-%d")
assert not (ptb_dt.dt.dayofweek == 6).any(), "BR-07 dilanggar: ada booking PT di hari Minggu"
active_tr = set(tr.loc[tr["is_active"].str.lower() == "true", "id"])
assert ptb["trainer_id"].isin(active_tr).all(), "BR-07 dilanggar: booking ke trainer nonaktif"
ptb_booked = ptb[ptb["status"] == "BOOKED"]
assert not ptb_booked.duplicated(subset=["trainer_id", "session_date", "start_time"]).any(), "BR-08 dilanggar: bentrok trainer"
assert not ptb_booked.duplicated(subset=["user_id", "session_date", "start_time"]).any(), "BR-08 dilanggar: bentrok user"

ms_ranges = {}
for uid_v, sd_v, ed_v, st_v in zip(ms["user_id"], ms_s, ms_e, ms["status"]):
    if st_v != "DIBATALKAN":
        ms_ranges.setdefault(uid_v, []).append((sd_v, ed_v))
gda_active_set = set(zip(gda_act["user_id"], pd.to_datetime(gda_act["access_date"], format="%Y-%m-%d")))
for uid_v, sess_v, st_v in zip(ptb["user_id"], ptb_dt, ptb["status"]):
    if st_v != "CANCELLED":
        has_m = any(sd <= sess_v <= ed for sd, ed in ms_ranges.get(uid_v, []))
        has_d = (uid_v, sess_v) in gda_active_set
        assert has_m or has_d, f"BR-06 dilanggar: PT booking tanpa akses gym aktif (user={uid_v}, date={sess_v.date()})"

assert (pd.to_datetime(rl["scheduled_at"], format="%Y-%m-%d %H:%M:%S") < DEMO_DATE).all(), "reminder_logs masih berisi jadwal hari demo"
sent_c = (rl["status"] == "SENT").sum()
fail_c = (rl["status"] == "FAILED").sum()
deliv = sent_c / (sent_c + fail_c) * 100
assert deliv >= 95.0, f"Delivery rate {deliv:.2f}% < 95%"
ok(f"5. 12 ENUM FS, ledger token & aturan bisnis BR-01..BR-10 terpenuhi (delivery rate {deliv:.2f}%)")

# ---------------------------------------------------------------- 6. Format ISO tanggal/waktu/timestamp
for tbl, cols in [("memberships", ["start_date", "end_date"]), ("gym_daily_accesses", ["access_date"]), ("pt_bookings", ["session_date"])]:
    for col in cols:
        assert dfs[tbl][col].dropna().str.match(ISO_DATE).all(), f"{tbl}.{col} bukan ISO YYYY-MM-DD"
for tbl, cols in [("trainer_schedules", ["start_time", "end_time"]), ("pt_bookings", ["start_time", "end_time"])]:
    for col in cols:
        assert dfs[tbl][col].dropna().str.match(ISO_TIME).all(), f"{tbl}.{col} bukan ISO HH:MM:SS"
for tbl, cols in [
    ("users", ["created_at"]), ("orders", ["expired_at", "created_at"]), ("payments", ["paid_at"]),
    ("payment_webhook_logs", ["received_at"]), ("tokens", ["updated_at"]), ("token_transactions", ["created_at"]),
    ("gym_daily_accesses", ["created_at"]), ("pt_bookings", ["created_at"]),
    ("risk_predictions", ["predicted_at"]), ("reminder_logs", ["scheduled_at", "sent_at"]),
]:
    for col in cols:
        assert dfs[tbl][col].dropna().str.match(ISO_TS).all(), f"{tbl}.{col} bukan timestamp ISO"
ok("6. Format 100% ISO (YYYY-MM-DD / HH:MM:SS / YYYY-MM-DD HH:MM:SS)")

# ---------------------------------------------------------------- 7. Anti-PII
assert u["phone"].str.match(SAFE_PHONE).all(), "users.phone melanggar pola anti-PII ^62800000\\d{4}$"
assert tr["phone"].str.match(SAFE_PHONE).all(), "trainers.phone melanggar pola anti-PII ^62800000\\d{4}$"
msg_blob = "\n".join(rl["message"].unique())
assert not any(n in msg_blob for n in u["name"]), "Nama user bocor di reminder_logs.message!"
assert not any(ph in msg_blob for ph in u["phone"]), "Nomor HP bocor di reminder_logs.message!"
ok("7. Anti-PII 100% aman (phone dummy & 0 kebocoran PII di reminder_logs.message)")

print("=== ALL TC-05 QUALITY CHECKS PASSED ===")
sys.exit(0)
