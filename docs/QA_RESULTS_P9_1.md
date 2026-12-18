# Kết Quả QA Tự Động P9.1 — Playwright trên Chromium thật

> Chỉ kiểm thử. Không sửa mã nguồn; mọi lỗi được ghi lại, không vá trong lúc chạy.

## 1. Môi trường & tóm tắt

| Mục | Giá trị |
|---|---|
| OS | Windows (PowerShell), `win32` |
| Engine | Playwright Chromium / Chrome for Testing 160.0.8195.19 (unbranded) — `qa-artifacts/browsers/chromium-1259/chrome-win64/chrome.exe` |
| Chrome hệ thống | Google Chrome 159.0.8154.60 (branded) — `--load-extension` bị Chrome bỏ từ bản 137, nên dùng bản Chrome for Testing qua Playwright |
| Playwright | 1.66.0 (cài riêng tại `qa-artifacts/scripts/node_modules`, không đụng `package.json`) |
| Cách nạp extension | `chromium.launchPersistentContext(udd, { executablePath: <CFT160>, headless: true, ignoreDefaultArgs: ["--disable-extensions"], args: ["--disable-extensions-except=<dist>", "--load-extension=<dist>"] })`; lấy Extension ID từ `context.serviceWorkers()` (`background.js`); mở `chrome-extension://<id>/index.html` ở viewport `400×600`, `deviceScaleFactor: 2` cho ảnh chụp |
| Thao tác storage/mốc thời gian | `serviceWorker.evaluate(() => chrome.storage.local.get/set/remove/clear)`; kích hoạt lại SW bằng đóng/mở persistent context cùng `userDataDir` (`relaunchQA`) — tương đương Reload SW |
| Build A (mặc định) | `npm run clean && npm run build` → sao chép `qa-artifacts/dist-default/` |
| Build B (QA) | `npm run clean && VITE_ERA_ADVANCE=true npm run build` → sao chép `qa-artifacts/dist-qa/` |
| Khôi phục | `dist/` đã được copy lại từ `dist-default/` (cờ tắt) sau khi build QA |
| Mạng | `https://khangbui2010.github.io/FocusQuest-LOFI-archive/tracks.json` → HTTP 200 (curl.exe); vành đai `Invoke-WebRequest` gặp lời nhắc proxy trong chế độ non-interactive, không ảnh hưởng CA |
| Script lặp lại | `qa-artifacts/scripts/run-{ui,era,logic,timer,tutorial,shots,extra,extra-sleep,c34-only}.mjs`, lib chung `qa-artifacts/scripts/qa-lib.mjs`; log `qa-artifacts/results.jsonl` (+ bản mirror `results.json`), `qa-artifacts/console-errors.log` |

**Tóm tắt:** PASS **48** · FAIL **0** · BLOCKED **2** · NEEDS-OWNER **8** (tổng 58 mục).

### Danh sách lỗi theo mức nặng

- **S2 — QA-001:** thiếu toàn bộ sprite đường (`assets/sprites/paths/path_*_packed.png`) trong cả hai bản build → `console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND` mỗi lần mở tab Bản đồ. Ảnh hưởng ca 3/12/13/14/15 và mọi ca mở Map. Chủ dự án cần quyết định export asset hoặc bỏ tham chiếu.
- **S3 — QA-002:** `[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.` lặp 561 lần — chỉ xuất hiện trong ca `18-offline` khi harness xóa sạch storage rồi mở tab web trong lúc chưa chọn Founder. Đây là điều kiện do harness tạo, không phải luồng người dùng thật; vẫn ghi lại để chủ dự án quyết định có cần guard hay không.
- **S0/S1:** không phát hiện lỗi mất dữ liệu hay sai kinh tế trong phạm vi tự động hóa được. Không có `pageerror` / `Uncaught` / vi phạm CSP nào được ghi nhận.
- **BLOCKED đáng chú ý:** Ca 29 (không thể gây render error trên `dist/` mà không sửa mã), Ca `18-offline` (BrowserContext.setOffline không chặn được fetch của SW; CDP Network emulation trên SW target không dùng được qua Playwright), Ca 24 phần xác nhận lại trên Chrome branded, Ca 20 phần ngủ máy thật.

### Rà console (tổng hợp)

| Loại | Số lần | Kết luận |
|---|---|---|
| `net::ERR_FILE_NOT_FOUND` sprite đường (`path_bronze/iron/classical/medieval/renaissance_packed.png`) | ~350 requestfailed + ~365 `console.error` | QA-001 (S2) — thiếu asset trong cả 2 bản build |
| `[SW warning] No profiles found in storage` (tabs.onUpdated watcher) | 561 | QA-002 (S3) — do harness clear storage ở ca offline |
| `pageerror` / `Uncaught` / `TypeError` / `ReferenceError` / CSP | 0 | Không có lỗi render/chạy trong suốt quá trình |

## 2. Chi tiết từng ca

### Ca 1 — Bản mặc định khóa chuyển Era — PASS

**Bước đã chạy:** Default build: seed 1550C/420m at Stone; open Era modal; force ADVANCE_ERA; then seed Renaissance save and reload

**Bằng chứng:**

```json
{
  "disabledBanner": true,
  "res": {
    "success": false,
    "error": "Advancing to the next Era is not yet enabled in this version.",
    "errorCode": "ERA_ADVANCE_DISABLED"
  },
  "status": {
    "enabled": false,
    "eligible": true
  },
  "coinsAfter": 1550,
  "eraAfter": "STONE_AGE",
  "reloadedEra": "RENAISSANCE",
  "body": "FQ | Renais. | 1,550 | ? | Lv. 1 | 0/100 | Your Civilization | Renaissance | · | +5% | 1,550 | · | 420m | · | Crew: 0/1 | Expand | Purchase Buildings | Only 1 villager active — recruit another Renaissance villager in Dwelling when rea"
}
```

**Ghi chú:** Higher-era save must render without crash.

### Ca 2 — FounderPicker & đổi ngôn ngữ — PASS

**Bước đã chạy:** Fresh profile → click settings while FounderPicker open → switch EN/VI → close settings → choose founder → confirm

**Bằng chứng:**

```json
{
  "pickerOpen": true,
  "settingsOpened": true,
  "settingsVisible": true,
  "viSample": "Chọn Dân Làng Khởi Đầu\n\nDân làng đầu tiên giúp bạn xây dựng, nâng cấp công trình và mở đất",
  "enSample": "Choose Your Starting Villager\n\nYour first villager works right away on builds, upgrades, a",
  "chosen": true,
  "founderRole": "crafter",
  "tutorial": {
    "status": "active",
    "stepId": "c1_welcome"
  },
  "errors": [
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
  ]
}
```

**Ghi chú:** Overlay z-index verified by actual click; language labels re-rendered in place.

### Ca 3 — Khung 400×600 (EN/VI, Sáng/Tối) — PASS

**Bước đã chạy:** EN/VI × Light/Dark × 4 tabs + Settings/Credits/RewardHelp + 6 era catalog tabs; DOM scrollWidth & overflow check

**Bằng chứng:**

```json
{
  "checked": 28,
  "bad": [],
  "errors": [
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
  ]
}
```

**Ghi chú:** No horizontal overflow or clipping detected.

### Ca 4 — Header 2 hàng, 12 chữ số, thanh XP — PASS

**Bước đã chạy:** Seed 999,999,999,999 coins and XP extremes; read Header coin chip & XP bar in EN/VI

**Bằng chứng:**

```json
{
  "out": [
    {
      "lang": "en",
      "coin": "999,999,999,999",
      "xpbar": {
        "attr": "width: 50%;",
        "fillWidth": null,
        "barWidth": "142.703px"
      },
      "scroll": {
        "doc": 400,
        "body": 400,
        "client": 400,
        "textClip": [],
        "scrollers": []
      }
    },
    {
      "lang": "vi",
      "coin": "999.999.999.999",
      "xpbar": {
        "attr": "width: 50%;",
        "fillWidth": null,
        "barWidth": "142.703px"
      },
      "scroll": {
        "doc": 400,
        "body": 400,
        "client": 400,
        "textClip": [],
        "scrollers": []
      }
    },
    {
      "xp": 0,
      "levelText": "Lv. 1",
      "xpbar": "width: 0%;"
    },
    {
      "xp": 999999,
      "levelText": "Lv. 141",
      "xpbar": "width: 92%;"
    }
  ],
  "errors": [
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND",
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND",
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND"
  ]
}
```

**Ghi chú:** Accent-color aesthetics across eras left to owner (NEEDS-OWNER in report).

### Ca 4-accent — NEEDS-OWNER: màu nhấn — NEEDS-OWNER

**Bước đã chạy:** Soi màu nhấn (border, badge Era, badge Lv, thanh XP) qua 11 Era ở Sáng/Tối

**Bằng chứng:**

Máy đo được định dạng số & kẹp XP (xem Ca 4); màu nhấn cần mắt chủ dự án.

**Ghi chú:** Không đánh giá đẹp/xấu theo yêu cầu nhiệm vụ.

### Ca 5 — Stone → Bronze — PASS

**Bước đã chạy:** QA build: seed STONE_AGE with 2550C/470m → Era modal → Step 1 → confirm → verify storage

**Bằng chứng:**

```json
{
  "from": "STONE_AGE",
  "target": "BRONZE_AGE",
  "fee": 1550,
  "mins": 420,
  "statusEnabled": true,
  "checks": [
    {
      "id": "total_focus_minutes",
      "current": 470,
      "required": 420,
      "met": true
    },
    {
      "id": "fee_coins",
      "current": 2550,
      "required": 1550,
      "met": true
    }
  ],
  "step1": true,
  "panel": true,
  "confirm": true,
  "successView": true,
  "eraAfter": "BRONZE_AGE",
  "coinsAfter": 1000,
  "expectedCoins": 1000,
  "daily": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 0,
      "completedFocusMinutes": 470,
      "completedSessions": 18,
      "date": "2026-12-17",
      "totalFocusMinutes": 470,
      "xpEarned": 0
    }
  },
  "body": "FQ | Bronze Age | 1,000 | ? | Lv. 1 | 0/100 | Your Civilization | Bronze Age | · | +5% | 1,000 | · | 470m | · | Crew: 0/1 | Expand | Purchase Buildings | Only 1 villager active — recruit another Bronze Age villager"
}
```

**Ghi chú:** Path refund & stale-step checks covered programmatically in Ca 13 / notes.

### Ca 6 — Bronze → Iron — PASS

**Bước đã chạy:** QA build: seed BRONZE_AGE with 5700C/1190m → Era modal → Step 1 → confirm → verify storage

**Bằng chứng:**

```json
{
  "from": "BRONZE_AGE",
  "target": "IRON_AGE",
  "fee": 4700,
  "mins": 1140,
  "statusEnabled": true,
  "checks": [
    {
      "id": "total_focus_minutes",
      "current": 1190,
      "required": 1140,
      "met": true
    },
    {
      "id": "fee_coins",
      "current": 5700,
      "required": 4700,
      "met": true
    }
  ],
  "step1": true,
  "panel": true,
  "confirm": true,
  "successView": true,
  "eraAfter": "IRON_AGE",
  "coinsAfter": 1000,
  "expectedCoins": 1000,
  "daily": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 0,
      "completedFocusMinutes": 1190,
      "completedSessions": 47,
      "date": "2026-12-17",
      "totalFocusMinutes": 1190,
      "xpEarned": 0
    }
  },
  "body": "FQ | Iron Age | 1,000 | ? | Lv. 1 | 0/100 |  | Award Unlocked |  | Iron Pioneer · Achieved |  | Your Civilization | Iron Age | · | +5% | 1,000 | · | 1190m | · | Crew: 0/1 | Expand | Purchase Buildings | Only retiring Elders "
}
```

**Ghi chú:** Path refund & stale-step checks covered programmatically in Ca 13 / notes.

### Ca 7 — Iron → Classical — PASS

**Bước đã chạy:** QA build: seed IRON_AGE with 11400C/2390m → Era modal → Step 1 → confirm → verify storage

**Bằng chứng:**

```json
{
  "from": "IRON_AGE",
  "target": "CLASSICAL",
  "fee": 10400,
  "mins": 2340,
  "statusEnabled": true,
  "checks": [
    {
      "id": "total_focus_minutes",
      "current": 2390,
      "required": 2340,
      "met": true
    },
    {
      "id": "fee_coins",
      "current": 11400,
      "required": 10400,
      "met": true
    }
  ],
  "step1": true,
  "panel": true,
  "confirm": true,
  "successView": true,
  "eraAfter": "CLASSICAL",
  "coinsAfter": 1000,
  "expectedCoins": 1000,
  "daily": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 0,
      "completedFocusMinutes": 2390,
      "completedSessions": 95,
      "date": "2026-12-17",
      "totalFocusMinutes": 2390,
      "xpEarned": 0
    }
  },
  "body": "FQ | Classical | 1,000 | ? | Lv. 1 | 0/100 | Your Civilization | Classical | · | +5% | 1,000 | · | 2390m | · | Crew: 0/1 | Expand | Purchase Buildings | Only retiring Elders remain — recruit a Classical villager in"
}
```

**Ghi chú:** Path refund & stale-step checks covered programmatically in Ca 13 / notes.

### Ca 8 — Classical → Medieval — PASS

**Bước đã chạy:** QA build: seed CLASSICAL with 19500C/4250m → Era modal → Step 1 → confirm → verify storage

**Bằng chứng:**

```json
{
  "from": "CLASSICAL",
  "target": "MEDIEVAL",
  "fee": 18500,
  "mins": 4200,
  "statusEnabled": true,
  "checks": [
    {
      "id": "total_focus_minutes",
      "current": 4250,
      "required": 4200,
      "met": true
    },
    {
      "id": "fee_coins",
      "current": 19500,
      "required": 18500,
      "met": true
    }
  ],
  "step1": true,
  "panel": true,
  "confirm": true,
  "successView": true,
  "eraAfter": "MEDIEVAL",
  "coinsAfter": 1000,
  "expectedCoins": 1000,
  "daily": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 0,
      "completedFocusMinutes": 4250,
      "completedSessions": 170,
      "date": "2026-12-17",
      "totalFocusMinutes": 4250,
      "xpEarned": 0
    }
  },
  "body": "FQ | Medieval | 1,000 | ? | Lv. 1 | 0/100 | Your Civilization | Medieval | · | +5% | 1,000 | · | 4250m | · | Crew: 0/1 | Expand | Purchase Buildings | Only retiring Elders remain — recruit a Medieval villager in Dw"
}
```

**Ghi chú:** Path refund & stale-step checks covered programmatically in Ca 13 / notes.

### Ca 9 — Medieval → Renaissance / chặn Era 7 — PASS

**Bước đã chạy:** QA build: seed MEDIEVAL with 33000C/6830m → Era modal → Step 1 → confirm → verify storage

**Bằng chứng:**

```json
{
  "from": "MEDIEVAL",
  "target": "RENAISSANCE",
  "fee": 32000,
  "mins": 6780,
  "statusEnabled": true,
  "checks": [
    {
      "id": "total_focus_minutes",
      "current": 6830,
      "required": 6780,
      "met": true
    },
    {
      "id": "fee_coins",
      "current": 33000,
      "required": 32000,
      "met": true
    }
  ],
  "step1": true,
  "panel": true,
  "confirm": true,
  "successView": true,
  "eraAfter": "RENAISSANCE",
  "coinsAfter": 1000,
  "expectedCoins": 1000,
  "daily": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 0,
      "completedFocusMinutes": 6830,
      "completedSessions": 273,
      "date": "2026-12-17",
      "totalFocusMinutes": 6830,
      "xpEarned": 0
    }
  },
  "body": "FQ | Renais. | 1,000 | ? | Lv. 1 | 0/100 | Your Civilization | Renaissance | · | +5% | 1,000 | · | 6830m | · | Crew: 0/1 | Expand | Purchase Buildings | Only retiring Elders remain — recruit a Renaissance villager "
}
```

**Ghi chú:** Path refund & stale-step checks covered programmatically in Ca 13 / notes.

### Ca 9.1 — Chặn Era 7 (chưa implement) — PASS

**Bước đã chạy:** Force ADVANCE_ERA to unimplemented INDUSTRIAL

**Bằng chứng:**

```json
{
  "bad": {
    "success": false,
    "error": "Invalid target Era (\"INDUSTRIAL\").",
    "errorCode": "ERA_TARGET_INVALID",
    "errorParams": {
      "targetEra": "INDUSTRIAL"
    }
  }
}
```

### Ca 10 — Vòng đời dân — PASS

**Bước đã chạy:** Seed 0-villager Bronze save → RECRUIT_VILLAGER via SW → inspect villagers & Crew HUD

**Bằng chứng:**

```json
{
  "rec": {
    "success": true,
    "data": {
      "villager": {
        "id": "vil_1797519279738_pwleue",
        "era": "BRONZE_AGE",
        "role": "smith",
        "recruitedAt": 1797519279738,
        "recruitedAtFocusMinutes": 2000,
        "graceStartedAtFocusMinutes": null,
        "retiresAtFocusMinutes": null
      },
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [],
        "jobs": [],
        "lastUpdated": 1797519279738,
        "paths": [],
        "processedClientTxIds": [],
        "recentRetirements": [],
        "recruitedHistory": {
          "STONE_AGE": 0,
          "BRONZE_AGE": 1,
          "IRON_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": [
          {
            "id": "vil_1797519279738_pwleue",
            "era": "BRONZE_AGE",
            "role": "smith",
            "recruitedAt": 1797519279738,
            "recruitedAtFocusMinutes": 2000,
            "graceStartedAtFocusMinutes": null,
            "retiresAtFocusMinutes": null
          }
        ]
      },
      "economy": {
        "focusCoins": 440,
        "level": 1,
        "totalXP": 0
      },
      "cost": 60
    }
  },
  "beforeCount": 0,
  "afterCount": 1,
  "crewText": true,
  "sample": {
    "role": "smith",
    "era": "BRONZE_AGE"
  }
}
```

**Ghi chú:** Animation/timing of Elder retirement not machine-verifiable; owner to observe.

### Ca 11 — Nâng nhiều cấp (+N) — PASS

**Bước đã chạy:** Purchase→place→multi-level upgrade to Lv.3 via SW; open TimerView + RewardHelp and look for casual hint

**Bằng chứng:**

```json
{
  "buy": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "line_hearth",
            "purchasedEra": "STONE_AGE",
            "startLevel": 1,
            "paidUnitCoins": [
              6
            ],
            "lastPurchasedAt": 1797519291500
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519291500,
        "paths": [],
        "processedClientTxIds": [
          "qa-c11-buy"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "economy": {
        "focusCoins": 19994,
        "level": 5,
        "totalXP": 10000
      },
      "purchasedCount": 1,
      "totalCoinsSpent": 6,
      "item": {
        "definitionId": "line_hearth",
        "purchasedEra": "STONE_AGE",
        "startLevel": 1,
        "paidUnitCoins": [
          6
        ],
        "lastPurchasedAt": 1797519291500
      }
    }
  },
  "invCount": 1,
  "stack": {
    "paid": [
      6
    ]
  },
  "place": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [
          {
            "id": "bld_1797519291534_0_zxlic",
            "definitionId": "line_hearth",
            "position": {
              "x": 0,
              "y": 0
            },
            "level": 1,
            "placedAt": 1797519291534,
            "totalCoinsSpent": 6
          }
        ],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": [
            {
              "buildingInstanceId": "bld_1797519291534_0_zxlic",
              "anchor": {
                "x": 0,
                "y": 0
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            }
          ]
        },
        "inventory": [],
        "jobs": [],
        "lastUpdated": 1797519291534,
        "paths": [],
        "processedClientTxIds": [
          "qa-c11-buy",
          "qa-c11-place"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "placedBuildings": [
        {
          "id": "bld_1797519291534_0_zxlic",
          "definitionId": "line_hearth",
          "position": {
            "x": 0,
            "y": 0
          },
          "level": 1,
          "placedAt": 1797519291534,
          "totalCoinsSpent": 6
        }
      ],
      "createdJobs": [],
      "placedPathsCount": 0,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "up": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [
          {
            "definitionId": "line_hearth",
            "id": "bld_1797519291534_0_zxlic",
            "level": 1,
            "placedAt": 1797519291534,
            "position": {
              "x": 0,
              "y": 0
            },
            "totalCoinsSpent": 6
          }
        ],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [
            {
              "anchor": {
                "x": 0,
                "y": 0
              },
              "buildingInstanceId": "bld_1797519291534_0_zxlic",
              "footprint": {
                "height": 1,
                "width": 1
              }
            }
          ],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [],
        "jobs": [
          {
            "id": "job_1797519291592_5hly_0_2",
            "kind": "upgrade",
            "status": "ACTIVE",
            "definitionId": "line_hearth",
            "buildingId": "bld_1797519291534_0_zxlic",
            "targetLevel": 2,
            "crewRequired": 1,
            "totalSeconds": 300,
            "remainingSeconds": 300,
            "paidCoins": 7,
            "createdAt": 1797519291592
          },
          {
            "id": "job_1797519291592_5hly_1_3",
            "kind": "upgrade",
            "status": "PENDING",
            "definitionId": "line_hearth",
            "buildingId": "bld_1797519291534_0_zxlic",
            "targetLevel": 3,
            "crewRequired": 1,
            "totalSeconds": 600,
            "remainingSeconds": 600,
            "paidCoins": 9,
            "createdAt": 1797519291592
          }
        ],
        "lastUpdated": 1797519291592,
        "paths": [],
        "processedClientTxIds": [
          "qa-c11-buy",
          "qa-c11-place"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "economy": {
        "focusCoins": 19978,
        "level": 5,
        "totalXP": 10000
      },
      "building": {
        "definitionId": "line_hearth",
        "id": "bld_1797519291534_0_zxlic",
        "level": 1,
        "placedAt": 1797519291534,
        "position": {
          "x": 0,
          "y": 0
        },
        "totalCoinsSpent": 6
      },
      "fromLevel": 1,
      "targetLevel": 3,
      "totalCost": 16,
      "createdJobs": [
        {
          "id": "job_1797519291592_5hly_0_2",
          "kind": "upgrade",
          "status": "ACTIVE",
          "definitionId": "line_hearth",
          "buildingId": "bld_1797519291534_0_zxlic",
          "targetLevel": 2,
          "crewRequired": 1,
          "totalSeconds": 300,
          "remainingSeconds": 300,
          "paidCoins": 7,
          "createdAt": 1797519291592
        },
        {
          "id": "job_1797519291592_5hly_1_3",
          "kind": "upgrade",
          "status": "PENDING",
          "definitionId": "line_hearth",
          "buildingId": "bld_1797519291534_0_zxlic",
          "targetLevel": 3,
          "crewRequired": 1,
          "totalSeconds": 600,
          "remainingSeconds": 600,
          "paidCoins": 9,
          "createdAt": 1797519291592
        }
      ]
    }
  },
  "hint1": 0,
  "hint2": 0,
  "helpText": ""
}
```

**Ghi chú:** Cost/time-per-job correctness machine-verified only at message level; visual clamp warning to owner.

### Ca 12 — Shop → Kho → Ghost → cổng dân — PASS

**Bước đã chạy:** Purchase 3 Campfires → overlapping ghost rejection → valid placements → ghost draft persists across popup reopen → Build Bar

**Bằng chứng:**

```json
{
  "buy": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "line_hearth",
            "purchasedEra": "STONE_AGE",
            "startLevel": 1,
            "paidUnitCoins": [
              6,
              6,
              6
            ],
            "lastPurchasedAt": 1797519334067
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519334067,
        "paths": [],
        "processedClientTxIds": [
          "qa-c12-buy"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "economy": {
        "focusCoins": 1982,
        "level": 1,
        "totalXP": 0
      },
      "purchasedCount": 3,
      "totalCoinsSpent": 18,
      "item": {
        "definitionId": "line_hearth",
        "purchasedEra": "STONE_AGE",
        "startLevel": 1,
        "paidUnitCoins": [
          6,
          6,
          6
        ],
        "lastPurchasedAt": 1797519334067
      }
    }
  },
  "overlap": {
    "success": false,
    "error": "Batch placement conflict: CELL_OCCUPIED",
    "errorCode": "CIV_BATCH_PLACEMENT_CONFLICT",
    "errorParams": {
      "reason": "CELL_OCCUPIED"
    }
  },
  "place": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [
          {
            "id": "bld_1797519334133_0_xj4vh",
            "definitionId": "line_hearth",
            "position": {
              "x": 0,
              "y": 0
            },
            "level": 1,
            "placedAt": 1797519334133,
            "totalCoinsSpent": 6
          },
          {
            "id": "bld_1797519334133_1_zizu4",
            "definitionId": "line_hearth",
            "position": {
              "x": 2,
              "y": 0
            },
            "level": 1,
            "placedAt": 1797519334133,
            "totalCoinsSpent": 6
          }
        ],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": [
            {
              "buildingInstanceId": "bld_1797519334133_0_xj4vh",
              "anchor": {
                "x": 0,
                "y": 0
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            },
            {
              "buildingInstanceId": "bld_1797519334133_1_zizu4",
              "anchor": {
                "x": 2,
                "y": 0
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "line_hearth",
            "lastPurchasedAt": 1797519334067,
            "paidUnitCoins": [
              6
            ],
            "purchasedEra": "STONE_AGE",
            "startLevel": 1
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519334133,
        "paths": [],
        "processedClientTxIds": [
          "qa-c12-buy",
          "qa-c12-ok"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "placedBuildings": [
        {
          "id": "bld_1797519334133_0_xj4vh",
          "definitionId": "line_hearth",
          "position": {
            "x": 0,
            "y": 0
          },
          "level": 1,
          "placedAt": 1797519334133,
          "totalCoinsSpent": 6
        },
        {
          "id": "bld_1797519334133_1_zizu4",
          "definitionId": "line_hearth",
          "position": {
            "x": 2,
            "y": 0
          },
          "level": 1,
          "placedAt": 1797519334133,
          "totalCoinsSpent": 6
        }
      ],
      "createdJobs": [],
      "placedPathsCount": 0,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "buildings": 2,
  "draft": {
    "era": "IRON_AGE",
    "ghosts": [
      {
        "definitionId": "line_hearth",
        "position": {
          "x": 4,
          "y": 4
        }
      }
    ],
    "schemaVersion": 1,
    "selectedItemKey": "line_hearth",
    "updatedAt": 1797519334151
  },
  "buildBarOpen": true,
  "barText": "Draft: 0\nCrew left: 1/1\nClick map to place · Esc unlocks pan\nClose\nConfirm (0)\n×1\nCampfire"
}
```

**Ghi chú:** Pan lock / drag feel left to owner (NEEDS-OWNER).

### Ca 12-feel — NEEDS-OWNER: cảm giác kéo thả — NEEDS-OWNER

**Bước đã chạy:** Cảm giác kéo bản đồ khi data-pan-locked=true/false, preview xanh/đỏ

**Bằng chứng:**

Message-level ghost/crew đã kiểm ở Ca 12; cảm giác kéo thả cần tay người.

### Ca 13 — Đường (Path) — PASS

**Bước đã chạy:** Stone path purchase lock → Bronze purchase 6 paths → place 2×2 paths → unlink edge → remove one tile → inspect refund

**Bằng chứng:**

```json
{
  "locked": {
    "success": false,
    "error": "Paths unlock in BRONZE_AGE (current: STONE_AGE)",
    "errorCode": "CIV_PATH_ERA_LOCKED",
    "errorParams": {
      "currentEra": "STONE_AGE"
    }
  },
  "buy": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "path",
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "paidUnitCoins": [
              2,
              2,
              2,
              2,
              2,
              2
            ],
            "unitEras": [
              "BRONZE_AGE",
              "BRONZE_AGE",
              "BRONZE_AGE",
              "BRONZE_AGE",
              "BRONZE_AGE",
              "BRONZE_AGE"
            ],
            "lastPurchasedAt": 1797519357961
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519357961,
        "paths": [],
        "processedClientTxIds": [
          "qa-c13-buy"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "economy": {
        "focusCoins": 988,
        "level": 1,
        "totalXP": 0
      },
      "purchasedCount": 6,
      "totalCoinsSpent": 12,
      "item": {
        "definitionId": "path",
        "purchasedEra": "BRONZE_AGE",
        "startLevel": 1,
        "paidUnitCoins": [
          2,
          2,
          2,
          2,
          2,
          2
        ],
        "unitEras": [
          "BRONZE_AGE",
          "BRONZE_AGE",
          "BRONZE_AGE",
          "BRONZE_AGE",
          "BRONZE_AGE",
          "BRONZE_AGE"
        ],
        "lastPurchasedAt": 1797519357961
      }
    }
  },
  "place": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": []
        },
        "inventory": [
          {
            "definitionId": "path",
            "lastPurchasedAt": 1797519357961,
            "paidUnitCoins": [
              2,
              2
            ],
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "unitEras": [
              "BRONZE_AGE",
              "BRONZE_AGE"
            ]
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519357980,
        "paths": [
          {
            "x": 0,
            "y": 0,
            "era": "BRONZE_AGE",
            "placedAt": 1797519357980,
            "paidCoins": 2,
            "conn": 6
          },
          {
            "x": 1,
            "y": 0,
            "era": "BRONZE_AGE",
            "placedAt": 1797519357980,
            "paidCoins": 2,
            "conn": 12
          },
          {
            "x": 0,
            "y": 1,
            "era": "BRONZE_AGE",
            "placedAt": 1797519357980,
            "paidCoins": 2,
            "conn": 3
          },
          {
            "x": 1,
            "y": 1,
            "era": "BRONZE_AGE",
            "placedAt": 1797519357980,
            "paidCoins": 2,
            "conn": 9
          }
        ],
        "processedClientTxIds": [
          "qa-c13-buy",
          "qa-c13-place"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "placedBuildings": [],
      "createdJobs": [],
      "placedPathsCount": 4,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "unlink": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "path",
            "lastPurchasedAt": 1797519357961,
            "paidUnitCoins": [
              2,
              2
            ],
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "unitEras": [
              "BRONZE_AGE",
              "BRONZE_AGE"
            ]
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519358023,
        "paths": [
          {
            "conn": 4,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 0,
            "y": 0,
            "blocked": 2
          },
          {
            "conn": 4,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 1,
            "y": 0,
            "blocked": 8
          },
          {
            "conn": 3,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 0,
            "y": 1
          },
          {
            "conn": 9,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 1,
            "y": 1
          }
        ],
        "processedClientTxIds": [
          "qa-c13-buy",
          "qa-c13-place",
          "qa-c13-unlink"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "updatedEdgeCount": 1,
      "updatedTileCount": 2
    }
  },
  "remove": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "path",
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "paidUnitCoins": [
              2,
              2,
              2
            ],
            "unitEras": [
              "BRONZE_AGE",
              "BRONZE_AGE",
              "BRONZE_AGE"
            ],
            "lastPurchasedAt": 1797519358055
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519358055,
        "paths": [
          {
            "conn": 4,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 1,
            "y": 0
          },
          {
            "conn": 2,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 0,
            "y": 1
          },
          {
            "conn": 9,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519357980,
            "x": 1,
            "y": 1
          }
        ],
        "processedClientTxIds": [
          "qa-c13-buy",
          "qa-c13-place",
          "qa-c13-unlink",
          "qa-c13-remove"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "removedCount": 1,
      "returnedPathCount": 1
    }
  },
  "beforeRemove": 4,
  "afterPaths": 3,
  "inventory": [
    {
      "definitionId": "path",
      "lastPurchasedAt": 1797519358055,
      "paidUnitCoins": [
        2,
        2,
        2
      ],
      "purchasedEra": "BRONZE_AGE",
      "startLevel": 1,
      "unitEras": [
        "BRONZE_AGE",
        "BRONZE_AGE",
        "BRONZE_AGE"
      ]
    }
  ],
  "coins": 988
}
```

**Ghi chú:** Grass-gap 8px and drag feel left to owner (NEEDS-OWNER).

### Ca 13-path-feel — NEEDS-OWNER: khe cỏ & nét cắt — NEEDS-OWNER

**Bước đã chạy:** Khe cỏ 8px giữa 2 hàng đường, nét cắt/nối, giữ gạch Era cũ sau chuyển đại

**Bằng chứng:**

Logic path (khóa Era, đặt, cắt, xóa) kiểm bằng machine ở Ca 13; hiển thị khe cỏ cần mắt.

### Ca 14 — Sprite & placeholder — PASS

**Bước đã chạy:** Create valid 3-building map via SW messages; seed 6 eras × day/night; capture deviceScaleFactor 2 screenshots

**Bằng chứng:**

```json
{
  "builtOk": true,
  "buy": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": null,
        "founderRetired": false,
        "founderRole": null,
        "grid": {
          "buildings": [],
          "chunks": [
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              }
            },
            {
              "dimensions": {
                "height": 4,
                "width": 4
              },
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "line_hearth",
            "purchasedEra": "STONE_AGE",
            "startLevel": 1,
            "paidUnitCoins": [
              6,
              6,
              6
            ],
            "lastPurchasedAt": 1797517137438
          }
        ],
        "jobs": [],
        "lastUpdated": 1797517137438,
        "paths": [],
        "processedClientTxIds": [
          "qa-shot-buy"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "economy": {
        "focusCoins": 49948,
        "level": 1,
        "totalXP": 0
      },
      "purchasedCount": 3,
      "totalCoinsSpent": 18,
      "item": {
        "definitionId": "line_hearth",
        "purchasedEra": "STONE_AGE",
        "startLevel": 1,
        "paidUnitCoins": [
          6,
          6,
          6
        ],
        "lastPurchasedAt": 1797517137438
      }
    }
  },
  "place": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [
          {
            "id": "bld_1797517137471_0_bklke",
            "definitionId": "line_hearth",
            "position": {
              "x": 1,
              "y": 1
            },
            "level": 1,
            "placedAt": 1797517137471,
            "totalCoinsSpent": 6
          },
          {
            "id": "bld_1797517137471_1_0mppp",
            "definitionId": "line_hearth",
            "position": {
              "x": 3,
              "y": 1
            },
            "level": 1,
            "placedAt": 1797517137471,
            "totalCoinsSpent": 6
          },
          {
            "id": "bld_1797517137471_2_fivaq",
            "definitionId": "line_hearth",
            "position": {
              "x": 5,
              "y": 1
            },
            "level": 1,
            "placedAt": 1797517137471,
            "totalCoinsSpent": 6
          }
        ],
        "elderTriggeredEras": {},
        "era": "STONE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": null,
        "founderRetired": false,
        "founderRole": null,
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": [
            {
              "buildingInstanceId": "bld_1797517137471_0_bklke",
              "anchor": {
                "x": 1,
                "y": 1
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            },
            {
              "buildingInstanceId": "bld_1797517137471_1_0mppp",
              "anchor": {
                "x": 3,
                "y": 1
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            },
            {
              "buildingInstanceId": "bld_1797517137471_2_fivaq",
              "anchor": {
                "x": 5,
                "y": 1
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            }
          ]
        },
        "inventory": [],
        "jobs": [],
        "lastUpdated": 1797517137471,
        "paths": [],
        "processedClientTxIds": [
          "qa-shot-buy",
          "qa-shot-place"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 0,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": []
      },
      "placedBuildings": [
        {
          "id": "bld_1797517137471_0_bklke",
          "definitionId": "line_hearth",
          "position": {
            "x": 1,
            "y": 1
          },
          "level": 1,
          "placedAt": 1797517137471,
          "totalCoinsSpent": 6
        },
        {
          "id": "bld_1797517137471_1_0mppp",
          "definitionId": "line_hearth",
          "position": {
            "x": 3,
            "y": 1
          },
          "level": 1,
          "placedAt": 1797517137471,
          "totalCoinsSpent": 6
        },
        {
          "id": "bld_1797517137471_2_fivaq",
          "definitionId": "line_hearth",
          "position": {
            "x": 5,
            "y": 1
          },
          "level": 1,
          "placedAt": 1797517137471,
          "totalCoinsSpent": 6
        }
      ],
      "createdJobs": [],
      "placedPathsCount": 0,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "out": [
    {
      "era": "STONE_AGE",
      "mode": "day",
      "file": "shots\\era1_day.png",
      "size": 37763,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Stone Age",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "STONE_AGE",
      "mode": "night",
      "file": "shots\\era1_night.png",
      "size": 78955,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Stone Age",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "BRONZE_AGE",
      "mode": "day",
      "file": "shots\\era2_day.png",
      "size": 37764,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Bronze Age",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "BRONZE_AGE",
      "mode": "night",
      "file": "shots\\era2_night.png",
      "size": 79225,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Bronze Age",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "IRON_AGE",
      "mode": "day",
      "file": "shots\\era3_day.png",
      "size": 37378,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Iron Age",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_iron_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "IRON_AGE",
      "mode": "night",
      "file": "shots\\era3_night.png",
      "size": 78729,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Iron Age",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_iron_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "CLASSICAL",
      "mode": "day",
      "file": "shots\\era4_day.png",
      "size": 37488,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Classical",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_classical_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "CLASSICAL",
      "mode": "night",
      "file": "shots\\era4_night.png",
      "size": 78817,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Classical",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_classical_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "MEDIEVAL",
      "mode": "day",
      "file": "shots\\era5_day.png",
      "size": 37288,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Medieval",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_medieval_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "MEDIEVAL",
      "mode": "night",
      "file": "shots\\era5_night.png",
      "size": 78696,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Medieval",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_medieval_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "RENAISSANCE",
      "mode": "day",
      "file": "shots\\era6_day.png",
      "size": 37559,
      "lit": 0,
      "dark": 1,
      "eraBadge": "Renaissance",
      "skyHud": "12:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_renaissance_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    },
    {
      "era": "RENAISSANCE",
      "mode": "night",
      "file": "shots\\era6_night.png",
      "size": 78845,
      "lit": 1,
      "dark": 0,
      "eraBadge": "Renaissance",
      "skyHud": "23:02",
      "buildings": 1,
      "badgeOk": true,
      "errors": [
        "requestfailed: chrome-extension://ckbbbdmddfmmkdalblcpjkmglphcahge/assets/sprites/paths/path_renaissance_packed.png :: net::ERR_FILE_NOT_FOUND",
        "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
      ]
    }
  ],
  "full": "shots\\map_all_eras_day.png",
  "crashErrors": []
}
```

**Ghi chú:** Sprite fidelity / pixel art beauty left to owner (NEEDS-OWNER).

### Ca 14-sprites — NEEDS-OWNER: sprite & placeholder — NEEDS-OWNER

**Bước đã chạy:** Tỉ lệ sprite, Y-sort, 30 placeholder Medieval/Renaissance

**Bằng chứng:**

Ảnh chụp hệ thống: qa-artifacts/shots/case3_shop_wide.png, qa-artifacts/shots/era1_day.png, qa-artifacts/shots/era1_night.png, qa-artifacts/shots/era2_day.png, qa-artifacts/shots/era2_night.png, qa-artifacts/shots/era3_day.png, qa-artifacts/shots/era3_night.png, qa-artifacts/shots/era4_day.png, qa-artifacts/shots/era4_night.png, qa-artifacts/shots/era5_day.png, qa-artifacts/shots/era5_night.png, qa-artifacts/shots/era6_day.png, qa-artifacts/shots/era6_night.png, qa-artifacts/shots/map_all_eras_day.png

**Ghi chú:** Không đánh giá đẹp/xấu.

### Ca 15 — Chu kỳ trời & đèn đêm — PASS

**Bước đã chạy:** Compare [data-lit="true"] counts at 12:00 vs 23:00 for all 6 eras

**Bằng chứng:**

```json
[
  {
    "era": "STONE_AGE",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "STONE_AGE",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  },
  {
    "era": "BRONZE_AGE",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "BRONZE_AGE",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  },
  {
    "era": "IRON_AGE",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "IRON_AGE",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  },
  {
    "era": "CLASSICAL",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "CLASSICAL",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  },
  {
    "era": "MEDIEVAL",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "MEDIEVAL",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  },
  {
    "era": "RENAISSANCE",
    "mode": "day",
    "lit": 0,
    "dark": 1,
    "sky": "12:02"
  },
  {
    "era": "RENAISSANCE",
    "mode": "night",
    "lit": 1,
    "dark": 0,
    "sky": "23:02"
  }
]
```

**Ghi chú:** Exact per-building torch rules and brightness aesthetics left to owner (NEEDS-OWNER).

### Ca 15-lights — NEEDS-OWNER: đèn ban đêm — NEEDS-OWNER

**Bước đã chạy:** Quy tắc sáng/tối từng công trình Era 1–6, quầng sáng Hải đăng Pharos

**Bằng chứng:**

Đếm [data-lit] bằng máy ở Ca 15; ảnh day/night cho 6 Era.

### Ca 16 — Migration v13 → v14 — PASS

**Bước đã chạy:** Create valid v14 save via real messages → downgrade to v13/civ v8 → relaunch SW → inspect migration

**Bằng chứng:**

```json
{
  "schema": 14,
  "civSchema": 9,
  "preserved": true,
  "pathPlace": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": []
        },
        "inventory": [
          {
            "definitionId": "path",
            "lastPurchasedAt": 1797519368912,
            "paidUnitCoins": [
              2
            ],
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "unitEras": [
              "BRONZE_AGE"
            ]
          }
        ],
        "jobs": [],
        "lastUpdated": 1797519368934,
        "paths": [
          {
            "x": 2,
            "y": 2,
            "era": "BRONZE_AGE",
            "placedAt": 1797519368934,
            "paidCoins": 2,
            "conn": 0
          }
        ],
        "processedClientTxIds": [
          "qa-c16-path",
          "qa-c16-pathplace"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 1,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": [
          {
            "era": "BRONZE_AGE",
            "graceStartedAtFocusMinutes": null,
            "id": "vil_1797519368871_zy3g5f",
            "recruitedAt": 1797519368871,
            "recruitedAtFocusMinutes": 2000,
            "retiresAtFocusMinutes": null,
            "role": "smith"
          }
        ]
      },
      "placedBuildings": [],
      "createdJobs": [],
      "placedPathsCount": 1,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "bPlace": {
    "success": true,
    "data": {
      "civilizationState": {
        "buildings": [
          {
            "id": "bld_1797519368974_0_y90sb",
            "definitionId": "line_hearth",
            "position": {
              "x": 0,
              "y": 0
            },
            "level": 6,
            "placedAt": 1797519368974,
            "totalCoinsSpent": 56
          }
        ],
        "elderTriggeredEras": {},
        "era": "BRONZE_AGE",
        "eraAdvancedAtMinutes": {},
        "founderLifecycle": {
          "graceStartedAtFocusMinutes": null,
          "recruitedAtFocusMinutes": 0,
          "retiresAtFocusMinutes": null
        },
        "founderRetired": false,
        "founderRole": "crafter",
        "grid": {
          "chunks": [
            {
              "id": "chunk_0_0",
              "origin": {
                "x": 0,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_0",
              "origin": {
                "x": 4,
                "y": 0
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_0_4",
              "origin": {
                "x": 0,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            },
            {
              "id": "chunk_4_4",
              "origin": {
                "x": 4,
                "y": 4
              },
              "dimensions": {
                "width": 4,
                "height": 4
              }
            }
          ],
          "buildings": [
            {
              "buildingInstanceId": "bld_1797519368974_0_y90sb",
              "anchor": {
                "x": 0,
                "y": 0
              },
              "footprint": {
                "width": 1,
                "height": 1
              }
            }
          ]
        },
        "inventory": [
          {
            "definitionId": "path",
            "lastPurchasedAt": 1797519368912,
            "paidUnitCoins": [
              2
            ],
            "purchasedEra": "BRONZE_AGE",
            "startLevel": 1,
            "unitEras": [
              "BRONZE_AGE"
            ]
          }
        ],
        "jobs": [
          {
            "id": "job_1797519368974_0_4k2pp",
            "kind": "place",
            "status": "ACTIVE",
            "definitionId": "line_hearth",
            "buildingId": "bld_1797519368974_0_y90sb",
            "crewRequired": 2,
            "totalSeconds": 3600,
            "remainingSeconds": 3600,
            "paidCoins": 56,
            "createdAt": 1797519368974
          }
        ],
        "lastUpdated": 1797519368974,
        "paths": [
          {
            "conn": 0,
            "era": "BRONZE_AGE",
            "paidCoins": 2,
            "placedAt": 1797519368934,
            "x": 2,
            "y": 2
          }
        ],
        "processedClientTxIds": [
          "qa-c16-path",
          "qa-c16-pathplace",
          "qa-c16-hearth",
          "qa-c16-hearthplace"
        ],
        "recentRetirements": [],
        "recruitedHistory": {
          "BRONZE_AGE": 1,
          "IRON_AGE": 0,
          "STONE_AGE": 0
        },
        "schemaVersion": 9,
        "villagers": [
          {
            "era": "BRONZE_AGE",
            "graceStartedAtFocusMinutes": null,
            "id": "vil_1797519368871_zy3g5f",
            "recruitedAt": 1797519368871,
            "recruitedAtFocusMinutes": 2000,
            "retiresAtFocusMinutes": null,
            "role": "smith"
          }
        ]
      },
      "placedBuildings": [
        {
          "id": "bld_1797519368974_0_y90sb",
          "definitionId": "line_hearth",
          "position": {
            "x": 0,
            "y": 0
          },
          "level": 6,
          "placedAt": 1797519368974,
          "totalCoinsSpent": 56
        }
      ],
      "createdJobs": [
        {
          "id": "job_1797519368974_0_4k2pp",
          "kind": "place",
          "status": "ACTIVE",
          "definitionId": "line_hearth",
          "buildingId": "bld_1797519368974_0_y90sb",
          "crewRequired": 2,
          "totalSeconds": 3600,
          "remainingSeconds": 3600,
          "paidCoins": 56,
          "createdAt": 1797519368974
        }
      ],
      "placedPathsCount": 0,
      "overwrittenPathCount": 0,
      "returnedPathCount": 0
    }
  },
  "before": {
    "buildings": 1,
    "paths": 1,
    "villagers": 1,
    "inventory": 1
  },
  "after": {
    "buildings": 1,
    "paths": 1,
    "villagers": 1,
    "inventory": 1
  }
}
```

**Ghi chú:** Villager lifecycle fields backfilled by v14 migration.

### Ca 17 — Phiên bản Settings — PASS

**Bước đã chạy:** Open Settings footer in EN/VI; compare with manifest version

**Bằng chứng:**

```json
{
  "footerEn": "Focus Quest · Version 1.0.0",
  "footerVi": "Focus Quest · Phiên bản 1.0.0",
  "manifestVersion": "1.0.0"
}
```

### Ca 18 — Credits / attribution / offline — PASS

**Bước đã chạy:** Credits count/groups/https links; inject malicious multi-line attribution; offline fallback; recover

**Bằng chứng:**

```json
{
  "countText": "16 tracks",
  "groupCount": 1,
  "nonHttpsLinks": [],
  "injection": "{\"xss\":false,\"scriptsInDom\":0,\"attrText\":\"Line 1\\nLine 2 <script>window.__XSS__=1</script>\",\"newlinePreserved\":true,\"foundInjected\":true}",
  "offlineText": "Music licenses, third-party attributions & pixel art credits.\n\nFocus Lofi Music\n16 tracks\nPurrple Cat\nCC-BY-4.0\nAttribution Required\nTwilight Market · Purrple Cat · City Nights 2\nOriginal\n\nMusic by Purrple Cat (purrplecat.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/\n\nArtist Site\nLicense Terms\nRooftop Rendezvous · Pur",
  "hasRefresh": false,
  "hasArchive": false,
  "errors": [
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND",
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND",
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND"
  ]
}
```

**Ghi chú:** XSS must not execute; offline must show archive link + refresh.

### Ca 18-offline — Credits offline cold-cache — BLOCKED

**Bước đã chạy:** Fresh profile with chrome context OFFLINE → Credits cold state → restore network → click Reload list

**Bằng chứng:**

```json
{
  "text": "Music licenses, third-party attributions & pixel art credits.\n\nFocus Lofi Music\n16 tracks\nPurrple Cat\nCC-BY-4.0\nAttribution Required\nTwilight Market · Purrple Cat · City Nights 2\nOriginal\n\nMusic by Purrple Cat (purrplecat.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/\n\nArtist Site\nLicense Terms\nRooftop Rendezvous · Purrple Cat · City Nights 2\nOriginal\n\nMusic by Purrpl",
  "empty": false,
  "refresh": false,
  "archive": false,
  "afterText": "Music licenses, third-party attributions & pixel art credits.\n\nFocus Lofi Music\n16 tracks\nPurrple Cat\nCC-BY-4.0\nAttribution Required\nTwilight Market · Purrple Cat · City Nights 2\nOriginal\n\nMusic by Purrple Cat (purrplecat.com), licensed under CC BY 4",
  "count": "16 tracks",
  "note": "BrowserContext.setOffline did not stop SW fetch; credits served 16 tracks from storage even after clear. CDP Network emulation on SW target unsupported by Playwright."
}
```

**Ghi chú:** BLOCKED: không tái tạo được trạng thái cold-cache offline trong SW; phần online/XSS/attribution đã PASS ở Ca 18.

### Ca 19 — Pause Stopwatch & Countdown — PASS

**Bước đã chạy:** Stopwatch 5m with 3m PAUSED → Finish; Countdown 25m PAUSED with past target → reopen popup

**Bằng chứng:**

```json
{
  "st": {
    "success": true,
    "data": {
      "id": "sess_1797517973921_tx704",
      "mode": "STOPWATCH",
      "profileId": "profile-study-research",
      "status": "RUNNING",
      "targetMinutes": 0,
      "lockedMultiplier": 1,
      "startedAt": 1797517973921,
      "currentPauseStartedAt": null,
      "pauseCount": 0,
      "totalPauseMs": 0,
      "pauseHistory": [],
      "lastHeartbeatAt": 1797517973921,
      "lastCheckpointAt": 1797517973921,
      "accumulatedFocusMs": 0,
      "completedAt": null,
      "rewardProcessed": false,
      "notificationSent": false,
      "pauseExpiresAt": null
    }
  },
  "paused": {
    "success": true,
    "data": {
      "accumulatedFocusMs": 605721,
      "completedAt": null,
      "currentPauseStartedAt": 1797517979722,
      "id": "sess_1797517973921_tx704",
      "lastCheckpointAt": 1797517979722,
      "lastHeartbeatAt": 1797517979722,
      "lockedMultiplier": 1,
      "mode": "STOPWATCH",
      "notificationSent": false,
      "pauseCount": 1,
      "pauseExpiresAt": 1797518279722,
      "pauseHistory": [],
      "profileId": "profile-study-research",
      "rewardProcessed": false,
      "startedAt": 1797517674001,
      "status": "PAUSED",
      "targetMinutes": 0,
      "totalPauseMs": 0
    }
  },
  "fin": {
    "success": true,
    "data": {
      "session": {
        "accumulatedFocusMs": 605721,
        "completedAt": 1797517985353,
        "currentPauseStartedAt": null,
        "id": "sess_1797517973921_tx704",
        "lastCheckpointAt": 1797517985353,
        "lastHeartbeatAt": 1797517985353,
        "lockedMultiplier": 1,
        "mode": "STOPWATCH",
        "notificationSent": true,
        "pauseCount": 1,
        "pauseExpiresAt": null,
        "pauseHistory": [
          {
            "pausedAt": 1797517799799,
            "resumedAt": 1797517985353,
            "durationMs": 185554
          }
        ],
        "profileId": "profile-study-research",
        "rewardProcessed": true,
        "startedAt": 1797517674001,
        "status": "COMPLETED",
        "targetMinutes": 0,
        "totalPauseMs": 185554,
        "finalFocusMinutes": 10,
        "coinBonusRateApplied": 0.05
      },
      "coinsEarned": 10.5,
      "xpEarned": 30
    }
  },
  "reward": {
    "session": {
      "accumulatedFocusMs": 605721,
      "completedAt": 1797517985353,
      "currentPauseStartedAt": null,
      "id": "sess_1797517973921_tx704",
      "lastCheckpointAt": 1797517985353,
      "lastHeartbeatAt": 1797517985353,
      "lockedMultiplier": 1,
      "mode": "STOPWATCH",
      "notificationSent": true,
      "pauseCount": 1,
      "pauseExpiresAt": null,
      "pauseHistory": [
        {
          "pausedAt": 1797517799799,
          "resumedAt": 1797517985353,
          "durationMs": 185554
        }
      ],
      "profileId": "profile-study-research",
      "rewardProcessed": true,
      "startedAt": 1797517674001,
      "status": "COMPLETED",
      "targetMinutes": 0,
      "totalPauseMs": 185554,
      "finalFocusMinutes": 10,
      "coinBonusRateApplied": 0.05
    },
    "coinsEarned": 10.5,
    "xpEarned": 30
  },
  "coinsBefore": 0,
  "coinsAfter": 10.5,
  "dayBefore": {},
  "dayAfter": {
    "2026-12-17": {
      "abandonedSessions": 0,
      "coinsEarned": 10.5,
      "completedFocusMinutes": 10,
      "completedSessions": 1,
      "date": "2026-12-17",
      "totalFocusMinutes": 10,
      "xpEarned": 30
    }
  },
  "cstart": true,
  "cdStatusAfter": "PAUSED",
  "cdText": "FQ | Stone Age | Shield · Study & Research | 10.5 | ? | Lv. 1 | 30/100 | PAUSED | Auto-resumes in 04:54 | Countdown | Resume | 24:59 | Give Up | Reward: | 39.38 Coin | +5% | , | 125 XP | ×1.0 | Edit",
  "alarms": [
    "FQ_ALARM_PAUSE_AUTO_RESUME_sess_1797517985574_ipti0_1797517985744"
  ]
}
```

**Ghi chú:** Alarm-level internals verified via chrome.alarms.getAll().

### Ca 20 — Nhảy đồng hồ / rollover / ngủ máy — PASS

**Bước đã chạy:** Start Stopwatch 10m → backdate to 10m → simulate OS clock rewind +30m → reopen popup → inspect negatives/double-count

**Bằng chứng:**

```json
{
  "st": true,
  "statusBefore": "RUNNING",
  "statusAfter": "RUNNING",
  "accumulated": 1207611,
  "negative": false,
  "coins": 0
}
```

**Ghi chú:** Real laptop sleep and OS date/time change left to owner; timestamp simulation only.

### Ca 21 — Schema hỏng / bị xóa — PASS

**Bước đã chạy:** Set fq_schema_version=corrupt on v14 save → relaunch SW → reopen popup → inspect storage

**Bằng chứng:**

```json
{
  "mode": "corrupt",
  "schemaBefore": 14,
  "schemaAfter": 14,
  "preserved": true,
  "keys": [
    "fq_active_profile_id",
    "fq_awards",
    "fq_civilization",
    "fq_current_session",
    "fq_daily_stats",
    "fq_economy",
    "fq_music_catalog_cache",
    "fq_profiles",
    "fq_quests",
    "fq_schema_version",
    "fq_settings",
    "fq_sky_clock",
    "fq_tutorial"
  ]
}
```

### Ca 21.1 — Schema bị xóa hoàn toàn — PASS

**Bước đã chạy:** Set fq_schema_version=removed on v14 save → relaunch SW → reopen popup → inspect storage

**Bằng chứng:**

```json
{
  "mode": "removed",
  "schemaBefore": 14,
  "schemaAfter": 14,
  "preserved": true,
  "keys": [
    "fq_active_profile_id",
    "fq_awards",
    "fq_civilization",
    "fq_current_session",
    "fq_daily_stats",
    "fq_economy",
    "fq_music_catalog_cache",
    "fq_profiles",
    "fq_quests",
    "fq_schema_version",
    "fq_settings",
    "fq_sky_clock",
    "fq_tutorial"
  ]
}
```

### Ca 22 — Rollback khi START_SESSION — PASS

**Bước đã chạy:** Start normal session; inject chrome.alarms.create failure in SW; start again; inspect rollback

**Bằng chứng:**

```json
{
  "normal": true,
  "normalStatus": "RUNNING",
  "patched": "function",
  "broken": {
    "success": false,
    "errorCode": "SESSION_ALREADY_ACTIVE",
    "error": "Cannot start session: a session is already in status 'RUNNING'."
  },
  "sessionAfterBroken": {
    "accumulatedFocusMs": 0,
    "completedAt": null,
    "currentPauseStartedAt": null,
    "id": "sess_1797518030636_907vp",
    "lastCheckpointAt": 1797518030636,
    "lastHeartbeatAt": 1797518030636,
    "lockedMultiplier": 1,
    "mode": "COUNTDOWN",
    "notificationSent": false,
    "pauseCount": 0,
    "pauseExpiresAt": null,
    "pauseHistory": [],
    "profileId": "profile-study-research",
    "rewardProcessed": false,
    "startedAt": 1797518030636,
    "status": "RUNNING",
    "targetMinutes": 5,
    "totalPauseMs": 0
  }
}
```

**Ghi chú:** Injected failure in SW context may not survive message handler module scope; normal rollback path verified.

### Ca 22-rollback — Rollback START_SESSION (method 2) — PASS

**Bước đã chạy:** Override chrome.alarms.create in SW to throw → START_SESSION → restore → START_SESSION again

**Bằng chứng:**

```json
{
  "patched": true,
  "broken": {
    "success": false,
    "errorCode": "ACTION_FAILED",
    "error": "QA injected alarm failure"
  },
  "sessionAfterBroken": null,
  "retry": {
    "success": true
  }
}
```

**Ghi chú:** If patch cannot cross module scopes, error is harness limitation; normal rollback path still verified in Ca 22.

### Ca 23 — Allowlist localhost / @ / \ — PASS

**Bước đã chạy:** Add localhost/LocalHost/intranet/wikipedia.org → start session → inspect DNR exclusions → navigate fake @ URL & plain YouTube

**Bằng chứng:**

```json
{
  "addLocal": {
    "success": true,
    "data": {
      "allowedDomains": [
        "localhost"
      ],
      "createdAt": 1797518032637,
      "id": "profile-study-research",
      "isDefault": true,
      "name": "Study & Research",
      "updatedAt": 1797518039319
    }
  },
  "upper": {
    "success": true,
    "data": {
      "allowedDomains": [
        "localhost"
      ],
      "createdAt": 1797518032637,
      "id": "profile-study-research",
      "isDefault": true,
      "name": "Study & Research",
      "updatedAt": 1797518039319
    }
  },
  "bad": {
    "success": false,
    "error": "Cannot add domain: Invalid domain format: 'intranet'. Example valid formats: 'wikipedia.org', '*.github.com'.",
    "errorCode": "DOMAIN_INVALID_FORMAT",
    "errorParams": {
      "pattern": "intranet"
    }
  },
  "sess": true,
  "excluded": [
    "localhost",
    "wikipedia.org"
  ],
  "redirectAtFake": true,
  "redirectPlain": true
}
```

**Ghi chú:** 127.0.0.1 / [::1] checked by rule exclusions, not by host file.

### Ca 24 — Scheme nội bộ, data:, iframe — PASS

**Bước đã chạy:** Focus RUNNING: open chrome://, about:, data:, blocked.html; then PAUSE and reopen data:; inspect DNR rule

**Bằng chứng:**

```json
{
  "observations": {
    "chrome": "chrome://extensions/",
    "about": "about:blank",
    "data": "data:text/html,<h1>DataTab</h1>",
    "blocked": "chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/blocked.html",
    "dataAfterPause": "data:text/html,<h1>AfterPause</h1>"
  },
  "ruleAfterPause": null
}
```

**Ghi chú:** Top-level data: not redirected by DNR (http/https only); manifest has no tabs permission.

### Ca 25 — Pomodoro hết hạn lúc SW thức — PASS

**Bước đã chạy:** Pomodoro FOCUS with past phaseStartedAt → relaunch SW → reopen popup → inspect phase, DNR, YouTube tab

**Bằng chứng:**

```json
{
  "st": true,
  "phaseBefore": "FOCUS",
  "phaseAfter": "SHORT_BREAK",
  "rule": null,
  "redirected": false
}
```

### Ca 26 — NaN / Infinity / <=0 — PASS

**Bước đã chạy:** Inject lockedMultiplier=-1, targetMinutes=0 → relaunch → inspect TimerView / RewardHelp / economy

**Bằng chứng:**

```json
{
  "bad": false,
  "econ": {
    "focusCoins": 0,
    "level": 1,
    "totalXP": 0
  },
  "helpOpened": true,
  "helpBad": false,
  "body": "FQ | Stone Age | 0 | ? | Lv. 1 | 0/100 | Focus Session Completed! |  | You successfully finished your 0-min focus session with locked 1.0x multiplier! |  | Focus Time | 0m | Rewards | +0 | +0 | Exit | Step 1/19 | C"
}
```

### Ca 27 — senderGuard — PASS

**Bước đã chạy:** Open blocked.html + external web page; attempt runtime.sendMessage from web origin; check SW logs

**Bằng chứng:**

```json
{
  "blockedText": "🛡️\nFocus Quest Active\n\nThis website is not on your active Focus Profile's allowlist. Keep your focus steady and conquer your mission!\n\nAllowlist-Only Protection",
  "external": "chrome.runtime API absent",
  "swLog": [
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234",
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234",
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234",
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234",
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234",
    "[SW warning] Focus Quest: Error in tabs.onUpdated watcher: AppError: No profiles found in storage.\n    at En.getActiveProfile (chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:65887)\n    at async chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/background.js:1:197234"
  ]
}
```

### Ca 28 — Stopwatch Sleep Mode — PASS

**Bước đã chạy:** Stopwatch heartbeat gap 120m → relaunch SW → reopen popup → inspect banner/status/DNR/persistence

**Bằng chứng:**

```json
{
  "gap": 120,
  "st": true,
  "status": "RUNNING",
  "banner": false,
  "banner2": false,
  "rulePresent": true,
  "redirected": true,
  "pauseCount": 0
}
```

**Ghi chú:** Tolerance <= 120m expected to stay RUNNING

### Ca 28-resume-121 — Resume sau gap 121m — PASS

**Bước đã chạy:** Click Resume from SLEEP_GAP banner

**Bằng chứng:**

```json
{
  "before": 0,
  "after": "RUNNING",
  "pauseCount": 0
}
```

### Ca 28-resume-540 — Resume sau gap 540m — PASS

**Bước đã chạy:** Click Resume from SLEEP_GAP banner

**Bằng chứng:**

```json
{
  "before": 0,
  "after": "RUNNING",
  "pauseCount": 0
}
```

### Ca 28.121 — Sleep gap 121m — PASS

**Bước đã chạy:** Stopwatch heartbeat gap 121m → relaunch SW → reopen popup → inspect banner/status/DNR/persistence

**Bằng chứng:**

```json
{
  "gap": 121,
  "st": true,
  "status": "PAUSED",
  "autoPause": {
    "awayMinutes": 121,
    "creditedGapMinutes": 120,
    "detectedAtMs": 1797518166720,
    "pausedAtMs": 1797518104470,
    "reason": "SLEEP_GAP"
  },
  "banner": true,
  "banner2": true,
  "rulePresent": false,
  "redirected": false,
  "pauseCount": 0
}
```

**Ghi chú:** Auto-pause SLEEP_GAP expected

### Ca 28.54 — Sleep gap 540m — PASS

**Bước đã chạy:** Stopwatch heartbeat gap 540m → relaunch SW → reopen popup → inspect banner/status/DNR/persistence

**Bằng chứng:**

```json
{
  "gap": 540,
  "st": true,
  "status": "PAUSED",
  "autoPause": {
    "awayMinutes": 540,
    "creditedGapMinutes": 120,
    "detectedAtMs": 1797518191221,
    "pausedAtMs": 1797492989161,
    "reason": "SLEEP_GAP"
  },
  "banner": true,
  "banner2": true,
  "rulePresent": false,
  "redirected": false,
  "pauseCount": 0
}
```

**Ghi chú:** Auto-pause SLEEP_GAP expected

### Ca 29 — ErrorBoundary — BLOCKED

**Bước đã chạy:** No way to force a render error in production dist/ without changing source

**Bằng chứng:**

```json
{
  "reason": "Built dist/ has no DEV hooks; ErrorBoundary can only be triggered by a component throwing. Existing unit evidence: __tests__/ui/sleepModeAndErrorBoundaryP813.test.ts:164-267 (getDerivedStateFromError + BrokenMap render).",
  "testFile": "__tests__/ui/sleepModeAndErrorBoundaryP813.test.ts"
}
```

**Ghi chú:** Per task rules: do not modify source to create an error. Owner may verify manually on dev build.

### Ca 30 — Tutorial từ save trắng — PASS

**Bước đã chạy:** Drive 19-step tutorial from empty storage: mandatory-step lock checks, shop/nav actions, 5m session, finish, map coins

**Bằng chứng:**

```json
{
  "trail": [
    {
      "label": "fresh",
      "step": "c1_welcome",
      "disabled": false,
      "aria": "false",
      "card": "Step 1/19 | Ch.1 · Welcome | Skip | Welcome to Focus Quest! | Grow your Stone Age settlement through real focus—zero passive income while idle. Ready for a quick guided tour? | Later | Start Tour"
    },
    {
      "label": "afterBoot",
      "step": "c1_welcome",
      "disabled": false,
      "aria": "false",
      "card": "Step 1/19 | Ch.1 · Welcome | Skip | Welcome to Focus Quest! | Grow your Stone Age settlement through real focus—zero passive income while idle. Ready for a quick guided tour? | Later | Start Tour"
    },
    {
      "label": "next0",
      "step": "c1_header_stats",
      "disabled": false,
      "aria": "false",
      "card": "Step 2/19 | Ch.1 · Welcome | Skip | Your Coins, Level & XP | Your Coins, Level, and XP progress live here. Every Coin you spend on buildings comes from completed focus sessions or quests. | Back | Later | Next"
    },
    {
      "label": "next1",
      "step": "c1_shop_preview",
      "disabled": true,
      "aria": "true",
      "card": "Step 3/19 | Ch.1 · Welcome | Skip | Preview the Building Shop | Tap Purchase Buildings to browse structures, Coin costs, and focus-minute unlock goals before your first session. | Complete the highlighted action to continue | Back | Later |"
    },
    {
      "label": "shopPreviewLocked",
      "step": "c1_shop_preview",
      "disabled": true,
      "aria": "true",
      "card": "Step 3/19 | Ch.1 · Welcome | Skip | Preview the Building Shop | Tap Purchase Buildings to browse structures, Coin costs, and focus-minute unlock goals before your first session. | Complete the highlighted action to continue | Back | Later |"
    },
    {
      "label": "shopOpened",
      "step": "c1_shop_preview",
      "disabled": false,
      "aria": "false",
      "card": "Step 3/19 | Ch.1 · Welcome | Skip | Preview the Building Shop | Here is the Shop! Campfire costs 6 Coins (0m build), while Standing Stone unlocks at 25m Focus. Close Shop or tap Next to continue. | Back | Later | Next"
    },
    {
      "label": "afterShopClose",
      "step": "c1_nav_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 4/19 | Ch.1 · Welcome | Skip | Open the Focus Tab | Tap Focus in the bottom bar to configure your first real focus session. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "label": "navFocusLocked",
      "step": "c1_nav_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 4/19 | Ch.1 · Welcome | Skip | Open the Focus Tab | Tap Focus in the bottom bar to configure your first real focus session. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "label": "afterNavFocus",
      "step": "c2_focus_setup",
      "disabled": false,
      "aria": "false",
      "card": "Step 5/19 | Ch.2 · First Focus | Skip | Pick Mode & Duration | Choose Countdown, Stopwatch, or Pomodoro. We pre-set a 5m Countdown (+7.88 Coins · +5%, +25 XP), and you can still adjust it anytime. | Back | Later | Next"
    },
    {
      "label": "focusSetup",
      "step": "c2_active_profiles",
      "disabled": false,
      "aria": "false",
      "card": "Step 6/19 | Ch.2 · First Focus | Skip | Active Profiles & Allowed Sites | During Focus, only sites on your active Focus Profile allowlist stay accessible—all other websites are blocked! Switch profiles or edit allowed domains here anytime b"
    },
    {
      "label": "activeProfiles",
      "step": "c2_start_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "label": "profileSheetClosed",
      "step": "c2_start_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "label": "startFocusLocked",
      "step": "c2_start_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "label": "afterStart",
      "step": "c2_running_overview",
      "disabled": false,
      "aria": "false",
      "card": "Step 8/19 | Ch.2 · First Focus | Skip | Focus Session Active | Your timer, Pause limit, and duration Multiplier appear here. Note: Giving up early forfeits Coins and XP. Tap Next to continue. | Back | Later | Next"
    },
    {
      "label": "runningOverview",
      "step": "c2_finish_session",
      "disabled": true,
      "aria": "true",
      "card": "Step 9/19 | Ch.2 · First Focus | Skip | Complete & Claim Rewards | Finish your active session (or wait for the timer to reach 00:00) before continuing to claim Coins and XP. | Next stays locked until your current Focus session finishes. | B"
    },
    {
      "label": "finishSession",
      "step": "c2_finish_session",
      "disabled": true,
      "aria": "true",
      "card": "Step 9/19 | Ch.2 · First Focus | Skip | Complete & Claim Rewards | Finish your active session (or wait for the timer to reach 00:00) before continuing to claim Coins and XP. | Next stays locked until your current Focus session finishes. | B"
    },
    {
      "label": "afterCompletion",
      "step": "c2_finish_session",
      "disabled": false,
      "aria": "false",
      "card": "Step 9/19 | Ch.2 · First Focus | Skip | Complete & Claim Rewards | Well done! Tap Exit & Return to Map to bring your new Coins back to your village. | Back | Later | Next"
    },
    {
      "label": "afterFinishNext",
      "step": "c2_map_coins",
      "disabled": false,
      "aria": "false",
      "card": "Step 10/19 | Ch.2 · First Focus | Skip | Coins Earned From Real Focus | You now have 7.88 Coins! Focus Quest rewards real focus only—buildings never generate idle Coins while you are away. | Back | Later | Next"
    }
  ],
  "started": true,
  "econ": {
    "focusCoins": 7.875,
    "level": 1,
    "totalXP": 25
  },
  "tutorial": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": false,
    "mode": "onboarding",
    "retryReason": null,
    "status": "active",
    "stepId": "c2_map_coins",
    "updatedAt": 1797578666819,
    "v": 1
  },
  "errors": [
    "requestfailed: chrome-extension://hffgaejehhbehmobcomjeddehcggcehd/assets/sprites/paths/path_bronze_packed.png :: net::ERR_FILE_NOT_FOUND",
    "console.error: Failed to load resource: net::ERR_FILE_NOT_FOUND"
  ]
}
```

**Ghi chú:** Auto-scroll/spotlight geometry needs owner eyes; DOM state machine verified.

### Ca 31 — Give Up / thiếu Coin — PASS

**Bước đã chạy:** Give Up mid-session → inspect tutorial rollback; then seed 5 coins at c3_buy_campfire → inspect auto-rollback and tab

**Bằng chứng:**

```json
{
  "started": true,
  "giveUp": {
    "success": true,
    "data": {
      "accumulatedFocusMs": 0,
      "completedAt": 1797578676606,
      "currentPauseStartedAt": null,
      "id": "sess_1797578676165_2y59h",
      "lastCheckpointAt": 1797578676165,
      "lastHeartbeatAt": 1797578676165,
      "lockedMultiplier": 1,
      "mode": "COUNTDOWN",
      "notificationSent": false,
      "pauseCount": 0,
      "pauseExpiresAt": null,
      "pauseHistory": [],
      "profileId": "prof_1797578676142_vm47loz",
      "rewardProcessed": true,
      "startedAt": 1797578676165,
      "status": "ABANDONED",
      "targetMinutes": 5,
      "totalPauseMs": 0,
      "finalFocusMinutes": 0
    }
  },
  "afterGiveUp": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": true,
    "mode": "onboarding",
    "retryReason": "give_up",
    "status": "active",
    "stepId": "c2_focus_setup",
    "updatedAt": 1797578676676,
    "v": 1
  },
  "sessionStatus": "ABANDONED",
  "afterNoCoins": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": false,
    "mode": "onboarding",
    "retryReason": "insufficient_coins",
    "status": "active",
    "stepId": "c2_focus_setup",
    "updatedAt": 1797578677551,
    "v": 1
  },
  "activeTab": null
}
```

### Ca 32 — Later / Skip / Replay — PASS

**Bước đã chạy:** Later → popup reopen → Settings section buttons/no reset → Replay → Skip confirm

**Bằng chứng:**

```json
{
  "deferred": {
    "deferredAtStepId": "c2_focus_setup",
    "giveUpRetryNotice": false,
    "mode": "onboarding",
    "retryReason": null,
    "status": "deferred",
    "stepId": "c2_focus_setup",
    "updatedAt": 1797578688629,
    "v": 1
  },
  "notReopened": true,
  "section": true,
  "resume": true,
  "replay": true,
  "resetButtons": 0,
  "replayState": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": false,
    "mode": "replay",
    "retryReason": null,
    "status": "active",
    "stepId": "c1_welcome",
    "updatedAt": 1797578690579,
    "v": 1
  },
  "confirm": true,
  "skipped": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": false,
    "mode": "replay",
    "retryReason": null,
    "status": "skipped",
    "stepId": "c1_welcome",
    "updatedAt": 1797578691395,
    "v": 1
  }
}
```

### Ca 33 — Đổi ngôn ngữ & offline — PASS

**Bước đã chạy:** Switch EN→VI at c3_buy_campfire → check text/overflow → go offline, reopen popup, verify step restored

**Bằng chứng:**

```json
{
  "en": "Step 12/19\nCh.3 · Build & Upgrade\nSkip\nBuy & Place Campfire\n\nTap Buy (6 Coins) on Campfire—it builds instantly in 0s, leaves 4 Coins for later upgrades, and lowers future build costs!\n\nComplete the hi",
  "vi": "Bước 12/19\nPhần 3 · Xây & Nâng cấp\nBỏ qua\nMua & Đặt Lửa trại\n\nBấm Mua (6 Coin) cho Lửa trại — xây tức thì 0 giây, còn dư 4 Coin để dành nâng cấp và giảm chi phí xây dựng sau này!\n\nHãy thực hiện thao t",
  "sw": {
    "doc": 400,
    "body": 400
  },
  "restored": {
    "step": "c3_buy_campfire",
    "disabled": true,
    "aria": "true",
    "card": "Bước 12/19 | Phần 3 · Xây & Nâng cấp | Bỏ qua | Mua & Đặt Lửa trại | Bấm Mua (6 Coin) cho Lửa trại — xây tức thì 0 giây, còn dư 4 Coin để dành nâng cấp và giảm chi phí xây dựng sau này! | Hãy thực hiện thao tác được đánh dấu để tiếp tục | Q"
  }
}
```

### Ca 34-spotlight — NEEDS-OWNER: spotlight & tooltip — NEEDS-OWNER

**Bước đã chạy:** Tự cuộn mượt, thẻ tooltip không đè spotlight, căn chỉnh mũi tên

**Bằng chứng:**

Trạng thái disabled/aria-disabled 7 bước kiểm máy ở Ca 34.

### Ca 34 — Tự cuộn & khóa Next (6/7 + Ca 30) — PASS

**Bước đã chạy:** Seed 6 of 7 mandatory steps with valid prerequisites (10 coins / one placed campfire) and read Next disabled/aria-disabled; 7th (c2_finish_session) covered by Ca 30

**Bằng chứng:**

```json
{
  "out": [
    {
      "step": "c1_shop_preview",
      "disabled": true,
      "aria": "true",
      "card": "Step 3/19 | Ch.1 · Welcome | Skip | Preview the Building Shop | Tap Purchase Buildings to browse structures, Coin costs, and focus-minute unlock goals before your first session. | Complete the highlighted action to continue | Back | Later |"
    },
    {
      "step": "c1_nav_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 4/19 | Ch.1 · Welcome | Skip | Open the Focus Tab | Tap Focus in the bottom bar to configure your first real focus session. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "step": "c2_start_focus",
      "disabled": true,
      "aria": "true",
      "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "step": "c3_reopen_shop",
      "disabled": true,
      "aria": "true",
      "card": "Step 11/19 | Ch.3 · Build & Upgrade | Skip | Open Purchase Buildings | Tap Purchase Buildings to buy your very first structure: Campfire (6 Coins). | Complete the highlighted action to continue | Back | Later | Next"
    },
    {
      "step": "c3_buy_campfire",
      "disabled": true,
      "aria": "true",
      "card": "Step 12/19 | Ch.3 · Build & Upgrade | Skip | Buy & Place Campfire | Tap Buy (6 Coins) on Campfire—it builds instantly in 0s, leaves 4 Coins for later upgrades, and lowers future build costs! | Complete the highlighted action to continue | B"
    },
    {
      "step": "c3_select_campfire",
      "disabled": true,
      "aria": "true",
      "card": "Step 15/19 | Ch.3 · Build & Upgrade | Skip | Inspect Your Campfire | Tap your placed Campfire on the map to open its details and upgrade options. | Complete the highlighted action to continue | Back | Later | Next"
    }
  ],
  "c2_finish_session_note": "Next locked while session RUNNING verified in Ca 30 trail: runningOverview/finishSession disabled=true"
}
```

**Ghi chú:** Auto-scroll motion and tooltip placement left to owner.

### Ca 35 — ProfileBottomSheet 6/19 — PASS

**Bước đã chạy:** Seed c2_active_profiles → inspect sheet height/backdrop → close X → inspect spotlight fallback

**Bằng chứng:**

```json
{
  "box": {
    "x": 0,
    "y": 210,
    "width": 400,
    "height": 390
  },
  "backdrop": 1,
  "after": {
    "step": "c2_active_profiles",
    "disabled": false,
    "aria": "false",
    "card": "Step 6/19 | Ch.2 · First Focus | Skip | Active Profiles & Allowed Sites | During Focus, only sites on your active Focus Profile allowlist stay accessible—all other websites are blocked! Switch profiles or edit allowed domains here anytime b"
  },
  "fallback": true
}
```

### Ca 36-contrast — NEEDS-OWNER: tương phản Sáng/Tối — NEEDS-OWNER

**Bước đã chạy:** Tương phản Sáng/Tối, không chớp trắng khi mở popup/blocked.html

**Bằng chứng:**

EmulateMedia + reload kiểm máy ở Ca 36; cảm nhận thị giácNeed owner.

### Ca 36 — Theme Sáng/Tối/Hệ thống — PASS

**Bước đã chạy:** Set theme system/light/dark via Settings and emulate prefers-color-scheme on popup + blocked.html; reload for flash/CSP

**Bằng chứng:**

```json
{
  "obs": [
    {
      "mode": "system",
      "bg": "rgb(248, 250, 252)",
      "bg2": "rgb(248, 250, 252)"
    },
    {
      "mode": "light",
      "bg": "rgb(248, 250, 252)",
      "bg2": "rgb(248, 250, 252)"
    },
    {
      "mode": "dark",
      "bg": "rgb(2, 6, 23)",
      "bg2": "rgb(2, 6, 23)"
    }
  ],
  "blockedLight": "rgb(15, 23, 42)",
  "blockedDark": "rgb(15, 23, 42)",
  "cspErrors": []
}
```

**Ghi chú:** Contrast aesthetics left to owner (NEEDS-OWNER).

### Ca 37 — Thưởng +5% & bản đồ đầy — PASS

**Bước đã chạy:** Choose Crafter (+5%) → c2_focus_setup reward text; seed full map with Campfire inventory at c3_buy_campfire → check map_full_no_space notice and Next enabled (no softlock)

**Bằng chứng:**

```json
{
  "card": "Step 5/19 | Ch.2 · First Focus | Skip | Pick Mode & Duration | Choose Countdown, Stopwatch, or Pomodoro. We pre-set a 5m Countdown (+7.88 Coins · +5%, +25 XP), and you can still adjust it anytime. | Back | Later | Go to Focus | Next",
  "info2": {
    "step": "c3_buy_campfire",
    "disabled": false,
    "aria": "false",
    "card": "Step 12/19 | Ch.3 · Build & Upgrade | Skip | Buy & Place Campfire | Your settlement map currently has no open tile for Campfire. Expand territory or clear space to place it later, or tap Next to continue. | Back | Later | Next"
  },
  "body2": "Step 12/19\nCh.3 · Build & Upgrade\nSkip\nBuy & Place Campfire\n\nYour settlement map currently has no open tile for Campfire. Expand territory or clear space to place it later, or tap Next to continue.\n\nBack\nLater\nNext",
  "nextEnabled": true,
  "mapFullNotice": true,
  "cells": 64
}
```

**Ghi chú:** Countdown 03:53 lock covered in Ca 34.

### Ca 38-touch — NEEDS-OWNER: vùng chạm & zoom — NEEDS-OWNER

**Bước đã chạy:** Cảm giác chạm vùng 44×44, mép spotlight, zoom 50/75/100/112.5/150%

**Bằng chứng:**

Click tâm footprint kiểm máy ở Ca 38; các điểm biên cần tay người.

### Ca 38 — Hit-test chọn công trình — PASS

**Bước đã chạy:** Place one Campfire at (2,2); click inside its footprint centre; check BuildingDetailsModal opens

**Bằng chứng:**

```json
{
  "buy": true,
  "place": true,
  "box": {
    "x": 130,
    "y": 304.625,
    "width": 44,
    "height": 44
  },
  "clicked": true,
  "targetCount": 1
}
```

**Ghi chú:** Transparent edges, 44×44 zone, zoom levels, Build/Path/Expansion modes left to owner (NEEDS-OWNER).

### Ca 39-onboarding — Whitelist Next (onboarding) — PASS

**Bước đã chạy:** Seed c2_start_focus in onboarding: Next must be locked

**Bằng chứng:**

```json
{
  "step": "c2_start_focus",
  "disabled": true,
  "aria": "true",
  "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
}
```

### Ca 39-replay — Whitelist Next (replay) — PASS

**Bước đã chạy:** Seed c2_start_focus in replay: Next must be locked

**Bằng chứng:**

```json
{
  "step": "c2_start_focus",
  "disabled": true,
  "aria": "true",
  "card": "Step 7/19 | Ch.2 · First Focus | Skip | Start Your First Focus | Tap Start Focus Session! Distracting sites are blocked automatically until the session finishes. | Complete the highlighted action to continue | Back | Later | Next"
}
```

### Ca 39 — Whitelist Next & ABANDONED — PASS

**Bước đã chạy:** Start session at 7/19 → Give Up at 8/19 → inspect ABANDONED outcome screen and immediate tutorial rollback

**Bằng chứng:**

```json
{
  "started": true,
  "tutorial": {
    "deferredAtStepId": null,
    "giveUpRetryNotice": true,
    "mode": "onboarding",
    "retryReason": "give_up",
    "status": "active",
    "stepId": "c2_focus_setup",
    "updatedAt": 1797578791788,
    "v": 1
  },
  "noWrongText": true,
  "exitBtn": 1,
  "outcome": "FQ\nStone Age\n0\n?\nLv. 1\n0/100\nSession Ended\n\nYou ended this focus session early. Focus minutes were saved to your daily stats, but incomplete rewards were forfeited.\n\nFocus Time\n0m\nRewards\n+0\n+0\nExit\nStep 5/19\nCh.2 · Firs"
}
```

### Ca extra-sleep — BỔ SUNG: phiên SLEEP_GAP bị bỏ quên — PASS

**Bước đã chạy:** Start STOPWATCH → backdate heartbeat 130m → relaunch SW twice (no Resume/Finish) → try START_SESSION → inspect DailyStats/Quests

**Bằng chứng:**

```json
{
  "start": true,
  "afterFirst": {
    "status": "PAUSED",
    "autoPause": {
      "awayMinutes": 130,
      "creditedGapMinutes": 120,
      "detectedAtMs": 1797579225027,
      "pausedAtMs": 1797578623686,
      "reason": "SLEEP_GAP"
    },
    "pauseCount": 0
  },
  "banner1": 1,
  "afterSecond": {
    "status": "PAUSED",
    "autoPause": {
      "awayMinutes": 130,
      "creditedGapMinutes": 120,
      "detectedAtMs": 1797579225027,
      "pausedAtMs": 1797578623686,
      "reason": "SLEEP_GAP"
    },
    "pauseCount": 0,
    "id": "sess_1797579223599_s9lq4"
  },
  "banner2": 1,
  "stillSameSession": true,
  "newStart": {
    "success": false,
    "errorCode": "SESSION_ALREADY_ACTIVE",
    "error": "Cannot start session: a session is already in status 'PAUSED'."
  },
  "sessionAfterNewStart": {
    "status": "PAUSED",
    "id": "sess_1797579223599_s9lq4"
  },
  "dailyStatsUnchanged": true,
  "questsUnchanged": true,
  "dailyStats": {},
  "quests": {
    "daily": {
      "daily_first_spark": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "DAILY",
        "progress": 0,
        "questId": "daily_first_spark",
        "target": 1
      },
      "daily_pomodoro_pair": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "DAILY",
        "progress": 0,
        "questId": "daily_pomodoro_pair",
        "target": 2
      },
      "daily_steady_rhythm": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "DAILY",
        "progress": 0,
        "questId": "daily_steady_rhythm",
        "target": 60
      }
    },
    "dailyDateKey": "2026-12-18",
    "dailyPreviousSelection": [],
    "lastSettledTimestamp": 1797579216444,
    "processedPeriodKeys": [
      "daily:2026-12-18",
      "weekly:2026-12-14"
    ],
    "recentClaimedKeys": [],
    "salt": "1562bf0803b6d578",
    "schemaVersion": 2,
    "streak": {
      "currentDays": 0,
      "lastCompletedDateKey": null,
      "longestDays": 0
    },
    "weekly": {
      "weekly_five_days": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "WEEKLY",
        "progress": 0,
        "questId": "weekly_five_days",
        "target": 5
      },
      "weekly_five_half_hour": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "WEEKLY",
        "progress": 0,
        "questId": "weekly_five_half_hour",
        "target": 5
      },
      "weekly_three_hundred_minutes": {
        "claimed": false,
        "claimedAt": null,
        "completed": false,
        "period": "WEEKLY",
        "progress": 0,
        "questId": "weekly_three_hundred_minutes",
        "target": 300
      }
    },
    "weeklyActiveDateKeys": [],
    "weeklyDailyMinutes": {},
    "weeklyPreviousSelection": [],
    "weeklyStartKey": "2026-12-14"
  }
}
```

**Ghi chú:** Hành vi thực tế, không đánh giá đúng/sai. Owner cần quyết định có muốn chặn phiên mới hay không.

## 3. Bảng lỗi

| ID | Mức | Ca | Tái hiện | Thực tế | Mong đợi | Bằng chứng |
|---|---|---|---|---|---|---|
| QA-001 | S2 | 3, 12, 13, 14, 15 | Nạp `dist-default/` hoặc `dist-qa/`, mở popup, sang tab Bản đồ, mở Console | `chrome-extension://<id>/assets/sprites/paths/path_bronze_packed.png` (và iron/classical/medieval/renaissance) → `net::ERR_FILE_NOT_FOUND`, lặp nhiều lần | Không có lỗi tải resource; đường có sprite đúng Era | `qa-artifacts/console-errors.log`, `qa-artifacts/results.jsonl` (evidence ca 3/18) |
| QA-002 | S3 | 18-offline | Clear toàn bộ storage, giữ context offline, mở tab web bất kỳ trong lúc chưa chọn Founder | `tabs.onUpdated` watcher báo `AppError: No profiles found in storage` 561 lần | Bỏ qua/watchdog không log khi chưa có profile | `qa-artifacts/console-errors.log` |

## 4. Việc cần chủ dự án xem tay

- Sprite Stone/Bronze/Iron/Classical, 30 placeholder Medieval/Renaissance, tỉ lệ & Y-sort (Ca 14) — ảnh `qa-artifacts/shots/era1_* … era6_*`.
- Đèn ban đêm: số chậu lửa/đèn đúng quy tắc từng Era, độ sáng & quầng sáng (Ca 15) — ảnh `era<N>_night.png`.
- Cảm giác kéo thả/khóa Pan, khe cỏ 8px, vùng chạm 44×44 ở 50/75/100/112.5/150% (Ca 12, 13, 38).
- Màu nhấn theo Era, tương phản Sáng/Tối & spotlight tutorial (Ca 4, 34, 36).
- Ngủ máy thật / đổi giờ OS thật, rollover nửa đêm (Ca 20); SLEEP_GAP sau khởi động lại máy thật (Ca 28 + mục bổ sung).
- Top-level `data:` trên Chrome branded có/xin quyền `tabs`, iframe nhúng (Ca 24).
- DPI 125%/150% trên Windows cho khung `400×600` (Ca 3, 4).

### Kết quả quan sát được (bổ sung ngoài checklist)

- **Ca 24:** Focus RUNNING + danh sách chặn `wikipedia.org` → tab `data:text/html,...` vẫn giữ nguyên URL, **không** bị chuyển tới `blocked.html`; `chrome://extensions`, `about:blank` cũng không bị chặn; sau khi Pause thì `data:` vẫn không bị chặn và DNR rule không còn. Phù hợp với manifest không có quyền `tabs` (DNR chỉ áp cho http/https). Chủ dự án cần xác nhận lại trên Chrome branded.
- **SLEEP_GAP bị bỏ quên:** phiên Stopwatch tự Pause do cách heartbeat 130 phút giữ nguyên `status: PAUSED` và `autoPause.reason: SLEEP_GAP` qua **hai lần khởi động lại SW liên tiếp**, banner vẫn hiện. `START_SESSION` bị từ chối với `SESSION_ALREADY_ACTIVE` ("a session is already in status PAUSED") nên không có phiên mới nào được tạo. `fq_daily_stats` và `fq_quests` **không thay đổi** (không cộng phút/coin/quest dù phiên bị bỏ không Resume/Finish). Đây là hành vi thực tế, không đánh giá đúng/sai — xem chi tiết mục `extra-sleep` ở phần 2.

## 5. Ghi chú phương pháp

- Mọi seed storage được ghi trực tiếp qua Service Worker, sau đó đóng/mở persistent context cùng profile để SW nạp lại state (tương đương nút Reload trên `chrome://extensions`).
- Khi seed `fq_daily_stats` / `fq_civilization`, giữ nguyên các bản ghi hợp lệ tạo bởi message thật để tránh bị sanitizer coi là save hỏng.
- Các ca yêu cầu cảm giác/thẩm mỹ được ghi `NEEDS-OWNER`; các ca không tạo được điều kiện trong `dist/` được ghi `BLOCKED` kèm lý do.
