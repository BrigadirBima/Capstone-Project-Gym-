"""Ambil screenshot bersih halaman web Aisyah Gym (Gambar 4.1-4.9) dan render SVG Figma ke PNG.
Jalankan: python laporan-pl/scripts/capture_screenshots.py
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parent.parent / "gambar"
OUT.mkdir(parents=True, exist_ok=True)
BASE_URL = "http://localhost:5173"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

SVGS = [
    (Path(r"C:\Users\brpra\Downloads\01 · BERANDA\ WEBSITE PUBLIK.svg"), "gambar_3_x_figma_beranda.png"),
    (Path(r"C:\Users\brpra\Downloads\02 · USER\ MEMBER SPACE.svg"), "gambar_3_x_figma_member.png"),
    (Path(r"C:\Users\brpra\Downloads\04 · MEMBERSHIP\ PEMBAYARAN.svg"), "gambar_3_x_figma_membership.png"),
]


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)

        # 4.1 Beranda
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "gambar_4_1_beranda.png"))

        # 4.8 Katalog Produk (#produk)
        page.locator("#produk").scroll_into_view_if_needed()
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "gambar_4_8_katalog.png"))

        # 4.2 Login Admin
        page.goto(f"{BASE_URL}/admin/login", wait_until="networkidle")
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "gambar_4_2_admin_login.png"))

        # Login sebagai admin
        page.fill("#aid", "admin")
        page.fill("#apw", "admin123")
        page.click('button[type="submit"]')
        page.wait_for_url("**/admin", timeout=5000)
        page.wait_for_timeout(900)

        # 4.3 Dashboard Admin
        page.screenshot(path=str(OUT / "gambar_4_3_dashboard.png"))

        # 4.4 Data Member & Token
        page.goto(f"{BASE_URL}/admin/members", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "gambar_4_4_members.png"))

        # 4.5 Paket Layanan + Editor
        page.goto(f"{BASE_URL}/admin/plans", wait_until="networkidle")
        page.wait_for_timeout(500)
        page.locator("button:has-text('Edit paket')").first.click()
        page.wait_for_timeout(400)
        page.locator("form").scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.screenshot(path=str(OUT / "gambar_4_5_plans.png"))

        # 4.7 Pusat Pengingat WA (atas)
        page.goto(f"{BASE_URL}/admin/reminders", wait_until="networkidle")
        page.wait_for_timeout(700)
        page.screenshot(path=str(OUT / "gambar_4_7_reminders.png"))

        # 4.6 Skor Risiko Semua Member (bawah)
        page.locator("text=Skor risiko semua member").scroll_into_view_if_needed()
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT / "gambar_4_6_risiko.png"))

        # 4.9 Laporan
        page.goto(f"{BASE_URL}/admin/reports", wait_until="networkidle")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "gambar_4_9_reports.png"))

        # Render SVG Figma ke PNG (viewport pas)
        svg_page = browser.new_page(viewport={"width": 1600, "height": 1000}, device_scale_factor=1)
        for src, name in SVGS:
            if src.exists():
                svg_page.goto(src.as_uri(), wait_until="load")
                svg_page.wait_for_timeout(600)
                svg_page.screenshot(path=str(OUT / name))
                print("SVG ->", name)

        browser.close()
    print("DONE ->", OUT)


if __name__ == "__main__":
    main()
