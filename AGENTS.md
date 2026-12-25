# column-math 專案規則

此為獨立的 GitHub Pages Web App（中文名：**直式位值算術墊**，英文名：**Column Math Pad**）。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。用繁體中文（台灣）溝通。

- 每次施工先從共用庫核對 `node tools/check.mjs column-math` 與收件匣，再按順序讀本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（必先讀完第一層與第二層，絕不擅改真人原話與憲法）、`docs/RIGHTS.md` 和 Git 工作區。
- 寫入前取得 `column-math` 專案鎖，收尾時更新 `docs/HANDOFF.md` 與 `docs/KNOWLEDGE.md` 並釋放鎖。
- 版號格式維持 `v001`（`version.js` 嚴格保持 `const RELEASE = 'v001';`），Beta 階段僅透過 `app.js` 的 `RELEASE_STAGE = 'Beta'` 在頁首顯示 `v001 · Beta by TaiOne`。

## 本專案特有規範與設計取捨

- **核心定位**：無印方格算術簿質感的直式加減乘除教具，專治位值對歪與連續退位（如 `1000 − 237`）。
- **R053 分享配置**：本工具屬「帶參數設定型教具」（師長／家長可分享特定題目連結），故「分享」按鈕置於**主操作列**。
- **URL Hash 格式**：`#op=add|sub|mul|div&a=<int>&b=<int>[&blocks=1]`，嚴格驗證範圍與非負減法、除數非零，不允許執行任何未驗證輸入。
- **無聲音訊禁止**：WebAudio 僅在點擊當下發出短暫紙筆輕響／提示音，閒置 4 秒與頁面隱藏時自動 `suspend()`，絕不使用無聲循環防休眠。
- **計算核心與版面方向**：`engine.js` 為純運算邏輯（零 DOM 依賴），須與 `tools/verify.mjs` 數學不變量測試同步；阿拉伯文（`ar`）切換 `dir="rtl"` 時，算式網格與鍵盤維持 `dir="ltr"`。
- **歷史版本與離線白名單**：`offline.html` 與 `history.mjs` 僅放行 `#feedback`（`https://peterkuo.github.io/webApps/feedback/?...`）與 `#otherApps`（`https://peterkuo.github.io/webApps/`）兩個 R042/許願箱連結；所有 `localStorage` 操作一律直接呼叫 `localStorage.getItem/setItem/removeItem` 並包在 `try/catch`。
