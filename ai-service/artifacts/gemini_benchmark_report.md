# Live Benchmark Report — Google AI Studio (`GeminiMessageProvider`, Kontrak v2.0)

- **Model:** `gemini-3.5-flash-lite` (`LLM_PROVIDER=gemini` via `google-genai`)
- **Prompt Version:** `wa-reminder-v2.0`
- **Tested At (UTC):** `2026-12-05T16:03:18.770570+00:00`
- **Total Skenario:** `8`
- **Guardrail Pass Rate (`is_fallback=False`):** **8/8 (100.0%)**
- **Latensi End-to-End (ML + Gemini):** Rata-rata **1.90 dtk** | Min **0.87 dtk** | Max **3.87 dtk**

## 1. Perbandingan Ringkas vs Local CPU SLM (`Qwen2.5-1.5B-Instruct`, 2-Thread)

| Provider & Model | Avg Latency | Min / Max Latency | Guardrail Pass Rate | Kebutuhan RAM Container |
| :--- | :---: | :---: | :---: | :---: |
| **Google AI Studio (`gemini-3.5-flash-lite`)** | **1.90 dtk** | 0.87 / 3.87 dtk | **8/8 (100.0%)** | Sangat rendah (~250 MB) |
| Local CPU SLM (`Qwen2.5-1.5B-Instruct Q4_K_M`, 2-thread) | 4.26 dtk | 3.01 / 7.01 dtk | 8/8 (100.0%) | Tinggi (~1.9 GB + 1.1 GB disk) |

## 2. Detail Hasil 8 Skenario Representatif v2.0

| Skenario | Paket | H-X | Token PT | `end_date` | Risk (Prob) | Latensi | Fallback | Karakter |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `G1_H7_REGULER_LOW_with_date` | `GYM_REGULER` | H-7 | 0 | 2026-12-12 | **MEDIUM** (0.4957) | 1.57 dtk | `False` | 269 |
| `G2_H7_BUNDLING_LOW_pt_tokens_nodate` | `BUNDLING` | H-7 | 3 | - | **LOW** (0.1858) | 0.87 dtk | `False` | 281 |
| `G3_H5_REGULER_MEDIUM_nodate` | `GYM_REGULER` | H-5 | 0 | - | **HIGH** (0.6074) | 2.70 dtk | `False` | 200 |
| `G4_H5_BUNDLING_MEDIUM_pt_tokens_date` | `BUNDLING` | H-5 | 5 | 2026-12-10 | **LOW** (0.1134) | 3.87 dtk | `False` | 279 |
| `G5_H2_REGULER_HIGH_date` | `GYM_REGULER` | H-2 | 0 | 2026-12-07 | **HIGH** (0.6902) | 0.99 dtk | `False` | 247 |
| `G6_H2_BUNDLING_HIGH_pt_tokens_date` | `BUNDLING` | H-2 | 5 | 2026-12-07 | **HIGH** (0.7119) | 0.93 dtk | `False` | 273 |
| `G7_H0_REGULER_pt_topup_nodate` | `GYM_REGULER` | H-0 | 2 | - | **HIGH** (0.5864) | 1.04 dtk | `False` | 259 |
| `G8_H0_BUNDLING_0_tokens_date` | `BUNDLING` | H-0 | 0 | 2026-12-05 | **LOW** (0.1985) | 3.25 dtk | `False` | 265 |

## 3. Sampel Output Draf Pesan WhatsApp

### `G1_H7_REGULER_LOW_with_date` (`MEDIUM`, `is_fallback=False`, `1.57s`)
> Halo {{nama}}, kami ingin menginfokan bahwa masa aktif paket Gym Reguler Aisyah Gym Anda akan berakhir dalam 7 hari lagi pada 2026-12-12. Silakan hubungi admin Aisyah Gym jika Anda ingin melakukan perpanjangan agar rutinitas latihan Anda tetap terjaga dengan nyaman ya.

### `G2_H7_BUNDLING_LOW_pt_tokens_nodate` (`LOW`, `is_fallback=False`, `0.87s`)
> Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 7 hari lagi. Anda juga masih memiliki 3 token sesi PT yang dapat dimanfaatkan untuk latihan bersama kami. Silakan hubungi admin Aisyah Gym kapan saja jika ingin memperpanjang masa aktifnya ya!

### `G3_H5_REGULER_MEDIUM_nodate` (`HIGH`, `is_fallback=False`, `2.70s`)
> Halo {{nama}}, masa aktif paket Gym Reguler Aisyah Gym Anda akan berakhir dalam 5 hari lagi. Mohon segera lakukan perpanjangan atau hubungi admin Aisyah Gym agar jadwal latihan Anda tidak terputus ya.

### `G4_H5_BUNDLING_MEDIUM_pt_tokens_date` (`LOW`, `is_fallback=False`, `3.87s`)
> Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 5 hari lagi pada 2026-12-10. Anda juga masih memiliki 5 token sesi PT yang dapat dimanfaatkan untuk latihan. Silakan hubungi admin Aisyah Gym kapan saja jika ingin melakukan perpanjangan ya.

### `G5_H2_REGULER_HIGH_date` (`HIGH`, `is_fallback=False`, `0.99s`)
> Halo {{nama}}, masa aktif paket Gym Reguler Aisyah Gym Anda akan berakhir dalam 2 hari lagi pada tanggal 2026-12-07. Mohon segera lakukan perpanjangan sebelum habis atau hubungi admin Aisyah Gym hari ini agar jadwal latihan Anda tidak terputus ya.

### `G6_H2_BUNDLING_HIGH_pt_tokens_date` (`HIGH`, `is_fallback=False`, `0.93s`)
> Halo {{nama}}, masa aktif paket Bundling PT (6 Sesi) Aisyah Gym Anda akan berakhir dalam 2 hari lagi pada 2026-12-07 dan Anda masih memiliki 5 token sesi PT yang dapat dimanfaatkan. Mohon segera lakukan perpanjangan sebelum habis agar jadwal latihan Anda tidak terputus ya.

### `G7_H0_REGULER_pt_topup_nodate` (`HIGH`, `is_fallback=False`, `1.04s`)
> Halo {{nama}}, masa aktif paket Gym Reguler Aisyah Gym Anda berakhir hari ini dan Anda masih memiliki 2 token sesi PT yang dapat dimanfaatkan. Mohon segera lakukan perpanjangan atau hubungi admin Aisyah Gym hari ini agar jadwal latihan Anda tidak terputus ya.

### `G8_H0_BUNDLING_0_tokens_date` (`LOW`, `is_fallback=False`, `3.25s`)
> Halo {{nama}}, kami ingin menginformasikan bahwa masa aktif paket Bundling PT (12 Sesi) Aisyah Gym Anda berakhir hari ini pada 2026-12-05. Terima kasih atas semangat latihannya selama ini, silakan hubungi admin Aisyah Gym jika ingin melakukan perpanjangan paket ya.
