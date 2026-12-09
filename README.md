# 校园排练空间预约站

一个本机运行的评审预约与值班台交接站。它用稳定的房间/时段身份解决窄屏切换、键盘导航和迟到协商响应造成的错配，并覆盖秋季夏令时回拨产生的两个“墙上时刻相同、真实瞬间不同”的合法时段。

## 启动

不需要构建前端，也不需要外部数据库；服务端只使用 Node.js 内置模块。

```bash
npm install
npm start
```

打开：

```text
http://127.0.0.1:4173/
```

- 评审入口：首页楼宇目录 → 选择楼宇 → 选择周次和房间时段 → 填写评审员姓名 → “确认安静时段并生成凭条” → “交给值班台”。
- 值班台：打开 `#/desk`，输入凭条编号（形如 `RR-XXXXXXXX`）→ “核对凭条” → 所有身份/时区检查通过后 “确认接收这张交接”。
- 凭条页也可直接访问 `#/receipt/RR-XXXXXXXX`；刷新后从 `data/booking-state.json` 恢复。

验收脚本会在 `127.0.0.1:4173` 自动启动独立状态文件 `evidence/accept-state.json`，不会使用日常 `data/booking-state.json`：

```bash
npm run accept
```

脚本使用 Playwright 自带 Chromium，生成 Chrome HAR、截图、JSON 指标和 Markdown 报告。当前环境若缺少 Chromium 系统库，可执行：

```bash
npx playwright install chromium --with-deps
```

本仓库的验收记录已在 Debian 12 / arm64、Node 20、Playwright Chromium 159 下生成。

## 目录与时区数据

- 4 栋楼宇、20 个房间（≥18）。
- 连续 12 周：`2026-09-14` 至 `2026-12-06`（每周周一开始）。
- 校园时区固定为 `America/New_York`。
- 跨日时段：`B2-R02` 在 `2026-09-18 22:30–00:30`（结束于 `2026-09-19` 本地时间）。
- 合法重复墙上时刻：`B1-R01` 在 `2026-11-01` 的两个 `01:00–01:45`：
  - 第一次：`2026-11-01T05:00:00.000Z`，`EDT / UTC−04:00`，slotId 后缀 `1793509200000`。
  - 第二次：`2026-11-01T06:00:00.000Z`，`EST / UTC−05:00`，slotId 后缀 `1793512800000`。
  - 两者 `wallKey` 和印刷墙钟完全相同，但 slotId、UTC 起止、偏移和时区缩写不同。

数据由 `server/catalog.js` 确定性生成；日历 API 只返回指定楼宇和指定周，不把其他楼宇或远周数据塞进首屏。

## 关键正确性设计

### 1. 响应式与键盘身份一致

- 每个时段按钮都带有 `data-room-id`、`data-slot-id`、`data-wall-key` 和完整可读的 `aria-label`。
- 选择状态保存在日历控制器的单一 `selectedSlotId` 中；确认提交只读取该对象，不读取滚动位置、DOM 序号或当前焦点元素。
- 房间导航使用稳定 `roomId`；390×844 下为横向房间芯片，1440×900 下为纵向房间列表。八种中途视口切换不会替换已选时段节点。
- 顶部返回按钮和搜索框在目录/日历路由中保持同一 grid 单元；验收测得两个视口宽度下位移均为 `0px`（要求 ≤8 CSS px）。
- 浏览器回退恢复 hash 路由中的 `room/slot`，凭条页的 `data-slot-id` 与日历选择一致。

### 2. 并发竞争

- 所有状态变更经过 `BookingStore.enqueue()` 串行链和原子 JSON 持久化。
- `POST /api/reservations` 在同一串行临界区检查 `slotId` 是否已有 `confirmed` 预约；两位评审同时提交时一个得到 `201`，另一个得到 `409 SLOT_TAKEN`，冲突响应包含获胜凭条号。
- 客户端收到 409 后刷新服务器状态，不本地伪造成功。

### 3. 迟到协商响应与状态变更

- 每个日历请求有单调 `loadSeq`；每个快照带服务器 `revision`。
- 响应只有在序号最新且 `payload.revision >= 当前已应用 revision` 时才渲染。
- 松开预约或停用房间的变更响应会推进客户端 revision；随后到达的旧延迟快照会被记录到 `staleIgnored` 并丢弃，不能把已释放/停用状态覆盖回可用。
- 值班台所有核对均直接请求服务器凭条/队列；已 `released` 的凭条显示核对异常且不能调用接收接口。

### 4. 持久化与交接

- 预约、交接、接收、释放和房间停用均写入 JSON 状态文件（临时文件 + rename）。
- 评审确认后生成 `RR-XXXXXXXX` 凭条；评审执行 handoff，值班台通过 `/api/receipts/:code` 核对八项身份/状态检查后 receive。
- 刷新凭条页会重新从服务器读取；验收包含 390px 下 reload 后仍显示正确房间、slotId、时区和已接收状态。

## HTTP API

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/buildings` | 楼宇/房间数量与学期目录元数据 |
| GET | `/api/calendar?buildingId=B1&week=2026-10-26` | 单楼宇单周房间、时段、可用性和 revision |
| POST | `/api/reservations` | 评审确认时段（并发安全，支持幂等键） |
| GET | `/api/receipts/:code` | 值班台凭条核对与 canonical slot 比较 |
| POST | `/api/reservations/:code/handoff` | 评审交给值班台 |
| POST | `/api/desk/receipts/:code/receive` | 值班台核对并接收 |
| POST | `/api/reservations/:code/release` | 松开/取消预约 |
| GET | `/api/desk/queue` | 值班台交接队列 |
| POST | `/api/rooms/:roomId/maintenance` | 临时停用/恢复房间 |

## 验收证据（`evidence/`）

运行 `npm run accept` 后会刷新：

- `network-waterfall.har`：Chrome/Playwright 完整网络瀑布，可用 Chrome DevTools → Network → Import HAR 打开。
- `waterfall-summary.md`、`har-summary.json`：HAR 中的脚本、API 和时间线摘要。
- `acceptance-report.md`、`acceptance-result.json`：39 项自动检查及原始指标。
- `cold-directory-budget.json`：前三秒脚本解压合计、资源列表和 API 范围。
- `responsive-toggles.json`、`keyboard-narrow-390.json`、`keyboard-booking.json`：八次窄宽切换、窄屏键盘身份、键盘继续 Tab 到提交并实际生成 B1-R05 凭条的一致性证据。
- `duplicate-bookings.json`：两次重名墙钟办理的凭条、slotId、UTC 和时区。
- `race-result.json`：两人竞争的真实 HTTP 状态、获胜凭条和服务器唯一有效预约。
- `stale` 相关检查在 `acceptance-result.json` 中记录；截图 `10-stale-release-not-resurrected.png`、`11-stale-adjacent-room-disabled-390.png`。
- `desk-verification.json`：值班台对两张重名凭条、竞争凭条、远周凭条和已释放凭条的核对结果。
- `persistence-refresh` 检查与 `16-receipt-after-refresh-390.png`：刷新后可核对。
- `memory.json`：八轮日历/目录往返、强制 GC 后的 JS 堆增量（阈值 16 MiB）。
- `request-ranges.json`：冷目录、首次可办、暖返回、直跳远周、竞争、值班台等阶段的真实请求范围。
- `01-*.png` 至 `17-*.png` 及 `05b-keyboard-submission-receipt-1440.png`：1440×900 与 390×844 关键画面。

本次自动验收为 **41/41 PASS**。关键预算结果：前三秒初始脚本解压约 `13.8 KiB`（限制 `144 KiB`）；头部控件位移 `0px`；八次切换全部一致；键盘选择的 B1-R05 时段可纯键盘提交并生成正确凭条；两次 DST 重名时段和一次两人争订均在同一 HAR/报告链路中复演；八轮往返 GC 后堆额外留存约 `0.41 MiB`（限制 `16 MiB`）。

## 代码结构

```text
server/
  catalog.js    # 12 周目录、时区解析、DST 重名时段、跨日时段
  store.js      # 持久化状态与串行变更链
  server.js     # 静态资源与 HTTP API
public/
  index.html    # 稳定头部与挂载点
  styles.css    # 响应式布局、焦点、日历/凭条/值班台样式
  js/bootstrap.js # hash 路由、Toast、稳定搜索/返回壳
  js/api.js     # fetch 封装、身份与格式化
  js/directory.js # 首屏楼宇目录（懒加载前的轻量入口）
  js/calendar.js  # 日历、键盘导航、选择守卫、竞争/陈旧响应处理
  js/receipt.js   # 评审凭条与交接
  js/desk.js      # 值班台队列、核对、接收
scripts/
  accept.js       # 完整 Chrome 验收与证据生成
  analyze-har.js  # HAR 摘要/预算分析
evidence/         # 本次运行的 HAR、截图和机器可读结果
```
