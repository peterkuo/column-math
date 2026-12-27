# column-math 專案交接

## 目標與使用情境
- 產品名稱：**直式位值算術墊（Column Math Pad）**
- 目標族群：台灣小學生（一～六年級）與陪讀家長／老師；完整內建 18 語系（預設自動偵測、英文備援，繁中與英文皆經在地化潤飾）。
- 核心場景：以無印方格算術簿質感呈現個十百千萬位值上色對齊，專治位值寫歪與連續退位（預設 `1000 − 237`）。支援加減乘除四種直式運算、一鍵劃掉借位／進位標記、直式乘法分層錯位（`×6` / `×50` / 淡色補 `0`）、長除法「商・乘・減・比・落」步驟亮燈、十進位積木拆解視覺輔助，以及 URL Hash 自訂出題分享。
- 主要裝置：全裝置工具（行動裝置優先觸控，桌面滑鼠與實體鍵盤 0–9／方向鍵／Backspace／Enter／? 皆可順暢操作）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js`：無印方格紙 UI、 mineral place-value 色帶、數字鍵盤、互動劃記、WebAudio 輕響、十進位積木面板、自訂出題對話框與全域錯誤逃生列。
- `engine.js`：純加減乘除直式運算與 URL Hash 解析引擎（零 DOM 依賴，支援 Node 單元測試）。
- `locales.js`：18 語系完整介面、位值名稱、步驟燈號與說明文案。
- `version.js`：嚴格保持 `const RELEASE = 'v002';`；Beta 階段於 `app.js` 以 `RELEASE_STAGE = 'Beta'` 在頁首顯示 `v002 · Beta by TaiOne`。
- `sw.js` / `site.js` / `download.js` / `versions.js`：瀏覽器自動查版與主畫面手動更新快取隔離、GoatCounter `/column-math/` 線上計數、`Ctrl+S` / `⌘S` 離線單檔下載、按需歷史版本檢視。
- `localStorage`：僅儲存偏好設定於 `column-math:v1`（含 `schemaVersion: 1`，損毀 JSON 自動降級，不含題目與個資）。

## 單檔離線版與授權
- `offline.html` 由 `node tools/offline.mjs` 產生，內嵌 `style.css`、`version.js`、`locales.js`、`engine.js`、`app.js` 與 MIT `LICENSE` 全文。
- `offline.html` 與 `history.mjs` 僅放行 `#feedback` 與 `#otherApps` 兩個外部連結，其餘外部 `href`/`src`、統計與網路請求全數阻斷。
- 圖示 `icons/app-180.png`、`app-192.png`、`app-512.png` 由 `tools/icons.mjs` 原創繪製（無印方格＋四色位值條＋斜劃記號）。

## 本機預覽、測試與發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
node ../webapp-kit/tools/stability-lint.mjs column-math
node ../webapp-kit/tools/stability-smoke.mjs column-math
```

## GitHub 儲存庫、Pages 與公開清單狀態
- 儲存庫：`https://github.com/peterkuo/column-math`（公開，`main` 根目錄部署 GitHub Pages）
- 正式網址：`https://peterkuo.github.io/column-math/`
- 發布狀態：`v002 · Beta` 已依 `docs/REVIEW.md` 完成關鍵 Bug 與 Top 3 修繕並推送 `origin/main`（未更動 `webApps` 公開清單）。

## 最近修繕紀錄（v002 · 2026-12-26）
- **核心 Bug 修復**：
  - 修正前導多餘數字漏判（新增 `Engine.evaluateEntries()`，如 `1000 − 237` 填 `9763` 或 `0763` 會將千位標紅 `wrong` 並於 `tools/verify.mjs` 加入回歸測試）。
  - 對齊螢幕 `←` / `→` 按鈕與實體鍵盤視覺移動方向（依 `state.op === 'div'` 自動切換）。
  - 修正長除法「比（Compare）」燈號點亮時機與 `stepHint()` 不再回頭卡死於已完成循環的 `c` 步驟。
  - 擴充 7 位數「百萬」位值標頭（`PLACE_KEYS`、`placeMillions` 18 語系、`.pv-6`），修正 `9999 × 999` 重複顯示「十萬」。
- **積木面板與 UX 升級**：
  - 乘法／除法積木面板去劇透化（未解完前隱藏乘積、商數與餘數，解完後才揭曉），並修正減法積木超過顯示上限時 `.b-taken` 紅斜線消失問題。
  - 首屏 80/20 瘦身：將 `#language` 移入 `？` 偏好設定頂端、移除重複的 `#equationBadge`、移除 `#shareBtn` 實心強調色保留 `#checkBtn` 為唯一主視覺焦點，並優化手機首屏間距。
  - 新增桌面鍵盤 `Space` / `ArrowUp` 借位／進位快捷標記、檢查答錯時的未借／進位診斷提示，以及切換運算／新題時的 Undo 保護（R099）與 `popover="manual"` Top Layer Toast（R098）。
- **測試驗證**：`node --test tools/verify.mjs`（21/21 pass）、`stability-lint`（0 error / 0 warn）、`stability-smoke`（5/5 gates pass），已重建 `offline.html`。

## 已知限制與下一步
- 本輪為 `v001 · Beta` 試作首版，待實機驗證：iPhone／iPad Safari 主畫面獨立視窗頂端安全區清晰度、Android Chrome 安裝與鍵盤遮擋、`file://` 單檔離線開啟實測與 Siri 捷徑需求評估。
- 目前 GitHub CLI OAuth 權杖未含 `workflow` scope，故本版未納入 `.github/workflows/verify.yml`；待授權 `gh auth refresh -s workflow` 後可補回 GitHub Actions 自動化驗證。
- 轉正式版（移除 `Beta` 標記）前，須依 `webapp-kit/docs/PERSONA-QA.md` 執行 5 角色黑盒假人驗貨。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
