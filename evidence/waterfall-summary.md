# Chrome 网络瀑布摘要

- HAR: `/workspace/evidence/network-waterfall.har`
- 记录条目: 149
- 前三秒脚本解压合计: 13767 B（预算 147456 B）→ PASS

## 脚本加载

| 相对时间 ms | 状态 | 解压字节 | 路径 |
|---:|---:|---:|---|
| 8 | 200 | 4967 | /js/bootstrap.js |
| 16 | 200 | 3228 | /js/api.js |
| 24 | 200 | 5572 | /js/directory.js |
| 3217 | 200 | 34543 | /js/calendar.js |
| 3420 | 200 | 4967 | /js/bootstrap.js |
| 3427 | 200 | 3228 | /js/api.js |
| 3431 | 200 | 5572 | /js/directory.js |
| 3998 | 200 | 34543 | /js/calendar.js |
| 5409 | 200 | 4967 | /js/bootstrap.js |
| 5417 | 200 | 3228 | /js/api.js |
| 5420 | 200 | 34543 | /js/calendar.js |
| 6286 | 200 | 8469 | /js/receipt.js |
| 6386 | 200 | 4967 | /js/bootstrap.js |
| 6395 | 200 | 3228 | /js/api.js |
| 6407 | 200 | 34543 | /js/calendar.js |
| 7402 | 200 | 4967 | /js/bootstrap.js |
| 7412 | 200 | 3228 | /js/api.js |
| 7419 | 200 | 34543 | /js/calendar.js |
| 8113 | 200 | 8469 | /js/receipt.js |
| 8361 | 200 | 4967 | /js/bootstrap.js |
| 8383 | 200 | 3228 | /js/api.js |
| 8388 | 200 | 34543 | /js/calendar.js |
| 9163 | 200 | 4967 | /js/bootstrap.js |
| 9173 | 200 | 3228 | /js/api.js |
| 9177 | 200 | 34543 | /js/calendar.js |
| 12530 | 200 | 4967 | /js/bootstrap.js |
| 12541 | 200 | 3228 | /js/api.js |
| 12551 | 200 | 34543 | /js/calendar.js |
| 15682 | 200 | 4967 | /js/bootstrap.js |
| 15685 | 200 | 4967 | /js/bootstrap.js |
| 15698 | 200 | 3228 | /js/api.js |
| 15699 | 200 | 3228 | /js/api.js |
| 15707 | 200 | 34543 | /js/calendar.js |
| 15709 | 200 | 34543 | /js/calendar.js |
| 16449 | 200 | 8469 | /js/receipt.js |
| 16680 | 200 | 4967 | /js/bootstrap.js |
| 16686 | 200 | 3228 | /js/api.js |
| 16697 | 200 | 10570 | /js/desk.js |
| 22737 | 200 | 4967 | /js/bootstrap.js |
| 22751 | 200 | 3228 | /js/api.js |
| 22758 | 200 | 8469 | /js/receipt.js |
| 23294 | 200 | 4967 | /js/bootstrap.js |
| 23300 | 200 | 3228 | /js/api.js |
| 23304 | 200 | 8469 | /js/receipt.js |
| 23898 | 200 | 4967 | /js/bootstrap.js |
| 23914 | 200 | 3228 | /js/api.js |
| 23922 | 200 | 5572 | /js/directory.js |
| 24583 | 200 | 34543 | /js/calendar.js |

## API 请求范围

| 相对时间 ms | 方法 | 状态 | 路径 |
|---:|---|---:|---|
| 45 | GET | 200 | /api/buildings |
| 3230 | GET | 200 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 3437 | GET | 200 | /api/buildings |
| 4001 | GET | 200 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 4019 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 5427 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 6141 | POST | 201 | /api/reservations |
| 6290 | GET | 200 | /api/receipts/RR-3D19A79F |
| 6415 | GET | 200 | /api/receipts/RR-25234826 |
| 6415 | GET | 200 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 7014 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 7087 | POST | 201 | /api/reservations |
| 7234 | GET | 200 | /api/receipts/RR-13A2D390 |
| 7319 | POST | 200 | /api/reservations/RR-3D19A79F/handoff |
| 7319 | POST | 200 | /api/reservations/RR-13A2D390/handoff |
| 7332 | GET | 200 | /api/receipts/RR-13A2D390 |
| 7425 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 7968 | POST | 201 | /api/reservations |
| 8116 | GET | 200 | /api/receipts/RR-6E4E8063 |
| 8167 | POST | 200 | /api/reservations/RR-6E4E8063/handoff |
| 8182 | GET | 200 | /api/receipts/RR-6E4E8063 |
| 8283 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 8303 | GET | 200 | /api/receipts/RR-6E4E8063 |
| 8397 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 9183 | GET | 200 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 9734 | GET | 200 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 9768 | POST | 200 | /api/reservations/RR-1CF5569D/release |
| 12171 | GET | 200 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 12562 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 13118 | GET | 200 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 13151 | POST | 200 | /api/rooms/B1-R03/maintenance |
| 15619 | POST | 200 | /api/rooms/B1-R03/maintenance |
| 15714 | GET | 200 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 15720 | GET | 200 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 16303 | POST | 201 | /api/reservations |
| 16303 | POST | 409 | /api/reservations |
| 16450 | GET | 200 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 16451 | GET | 200 | /api/receipts/RR-930182CC |
| 16536 | POST | 200 | /api/reservations/RR-930182CC/handoff |
| 16548 | GET | 200 | /api/receipts/RR-930182CC |
| 16703 | GET | 200 | /api/desk/queue |
| 17334 | GET | 200 | /api/receipts/RR-13A2D390 |
| 17735 | POST | 200 | /api/desk/receipts/RR-13A2D390/receive |
| 17748 | GET | 200 | /api/desk/queue |
| 18667 | GET | 200 | /api/receipts/RR-6E4E8063 |
| 19067 | POST | 200 | /api/desk/receipts/RR-6E4E8063/receive |
| 19081 | GET | 200 | /api/desk/queue |
| 19966 | GET | 200 | /api/receipts/RR-930182CC |
| 20367 | POST | 200 | /api/desk/receipts/RR-930182CC/receive |
| 20381 | GET | 200 | /api/desk/queue |
| 21266 | GET | 200 | /api/receipts/RR-25234826 |
| 21667 | POST | 200 | /api/desk/receipts/RR-25234826/receive |
| 21682 | GET | 200 | /api/desk/queue |
| 22600 | GET | 200 | /api/receipts/RR-1CF5569D |
| 22763 | GET | 200 | /api/receipts/RR-13A2D390 |
| 23308 | GET | 200 | /api/receipts/RR-13A2D390 |
| 23928 | GET | 200 | /api/buildings |
| 24587 | GET | 200 | /api/calendar?buildingId=B2&week=2026-09-14 |
| 24665 | GET | 200 | /api/buildings |
| 24733 | GET | 200 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 24798 | GET | 200 | /api/buildings |
| 24866 | GET | 200 | /api/calendar?buildingId=B4&week=2026-09-14 |
| 24931 | GET | 200 | /api/buildings |
| 25000 | GET | 200 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 25064 | GET | 200 | /api/buildings |
| 25132 | GET | 200 | /api/calendar?buildingId=B2&week=2026-09-14 |
| 25198 | GET | 200 | /api/buildings |
| 25266 | GET | 200 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 25331 | GET | 200 | /api/buildings |
| 25399 | GET | 200 | /api/calendar?buildingId=B4&week=2026-09-14 |
| 25464 | GET | 200 | /api/buildings |
| 25532 | GET | 200 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 25598 | GET | 200 | /api/buildings |

## 完整瀑布

| 相对开始 ms | 耗时 ms | 方法 | 状态 | 类型 | 字节 | 路径 |
|---:|---:|---|---:|---|---:|---|
| 0 | 5 | GET | 200 | document | 2218 | / |
| 8 | 7 | GET | 200 | stylesheet | 27011 | /styles.css |
| 8 | 8 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 16 | 6 | GET | 200 | script | 3228 | /js/api.js |
| 24 | 5 | GET | 200 | script | 5572 | /js/directory.js |
| 45 | 1 | GET | 200 | fetch | 1836 | /api/buildings |
| 3217 | 7 | GET | 200 | script | 34543 | /js/calendar.js |
| 3230 | 29 | GET | 200 | fetch | 124414 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 3411 | 2 | GET | 200 | document | 2218 | / |
| 3420 | 3 | GET | 200 | stylesheet | 27011 | /styles.css |
| 3420 | 3 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 3427 | 3 | GET | 200 | script | 3228 | /js/api.js |
| 3431 | 4 | GET | 200 | script | 5572 | /js/directory.js |
| 3437 | 2 | GET | 200 | fetch | 1836 | /api/buildings |
| 3998 | 2 | GET | 200 | script | 34543 | /js/calendar.js |
| 4001 | 1 | GET | 200 | fetch | 124414 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 4019 | 2 | GET | 200 | fetch | 125992 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 5398 | 4 | GET | 200 | document | 2218 | / |
| 5409 | 4 | GET | 200 | stylesheet | 27011 | /styles.css |
| 5409 | 5 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 5417 | 3 | GET | 200 | script | 3228 | /js/api.js |
| 5420 | 5 | GET | 200 | script | 34543 | /js/calendar.js |
| 5427 | 2 | GET | 200 | fetch | 125992 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 6141 | 144 | POST | 201 | fetch | 1162 | /api/reservations |
| 6286 | 2 | GET | 200 | script | 8469 | /js/receipt.js |
| 6290 | 1 | GET | 200 | fetch | 3242 | /api/receipts/RR-3D19A79F |
| 6380 | 2 | GET | 200 | document | 2218 | / |
| 6386 | 2 | GET | 200 | stylesheet | 27011 | /styles.css |
| 6386 | 2 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 6395 | 2 | GET | 200 | script | 3228 | /js/api.js |
| 6407 | 4 | GET | 200 | script | 34543 | /js/calendar.js |
| 6415 | 3 | GET | 200 | fetch | 3122 | /api/receipts/RR-25234826 |
| 6415 | 4 | GET | 200 | fetch | 124109 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 7014 | 2 | GET | 200 | fetch | 126098 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 7087 | 144 | POST | 201 | fetch | 1306 | /api/reservations |
| 7234 | 1 | GET | 200 | fetch | 3674 | /api/receipts/RR-13A2D390 |
| 7319 | 3 | POST | 200 | fetch | 1185 | /api/reservations/RR-3D19A79F/handoff |
| 7319 | 5 | POST | 200 | fetch | 1329 | /api/reservations/RR-13A2D390/handoff |
| 7332 | 1 | GET | 200 | fetch | 3712 | /api/receipts/RR-13A2D390 |
| 7397 | 2 | GET | 200 | document | 2218 | / |
| 7402 | 4 | GET | 200 | stylesheet | 27011 | /styles.css |
| 7402 | 4 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 7412 | 4 | GET | 200 | script | 3228 | /js/api.js |
| 7419 | 4 | GET | 200 | script | 34543 | /js/calendar.js |
| 7425 | 1 | GET | 200 | fetch | 126208 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 7968 | 143 | POST | 201 | fetch | 1306 | /api/reservations |
| 8113 | 2 | GET | 200 | script | 8469 | /js/receipt.js |
| 8116 | 1 | GET | 200 | fetch | 3674 | /api/receipts/RR-6E4E8063 |
| 8167 | 3 | POST | 200 | fetch | 1329 | /api/reservations/RR-6E4E8063/handoff |
| 8182 | 3 | GET | 200 | fetch | 3712 | /api/receipts/RR-6E4E8063 |
| 8283 | 6 | GET | 200 | fetch | 126316 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 8303 | 1 | GET | 200 | fetch | 3712 | /api/receipts/RR-6E4E8063 |
| 8346 | 9 | GET | 200 | document | 2218 | / |
| 8361 | 8 | GET | 200 | stylesheet | 27011 | /styles.css |
| 8361 | 8 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 8383 | 2 | GET | 200 | script | 3228 | /js/api.js |
| 8388 | 5 | GET | 200 | script | 34543 | /js/calendar.js |
| 8397 | 3 | GET | 200 | fetch | 126316 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 9158 | 2 | GET | 200 | document | 2218 | / |
| 9163 | 3 | GET | 200 | stylesheet | 27011 | /styles.css |
| 9163 | 3 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 9173 | 2 | GET | 200 | script | 3228 | /js/api.js |
| 9177 | 2 | GET | 200 | script | 34543 | /js/calendar.js |
| 9183 | 3 | GET | 200 | fetch | 124416 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 9734 | 1812 | GET | 200 | fetch | 124416 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 9768 | 3 | POST | 200 | fetch | 1155 | /api/reservations/RR-1CF5569D/release |
| 12171 | 6 | GET | 200 | fetch | 124311 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 12523 | 3 | GET | 200 | document | 2218 | / |
| 12530 | 2 | GET | 200 | stylesheet | 27011 | /styles.css |
| 12530 | 3 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 12541 | 3 | GET | 200 | script | 3228 | /js/api.js |
| 12551 | 7 | GET | 200 | script | 34543 | /js/calendar.js |
| 12562 | 5 | GET | 200 | fetch | 126317 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 13118 | 1812 | GET | 200 | fetch | 126317 | /api/calendar?buildingId=B1&week=2026-10-26 |
| 13151 | 4 | POST | 200 | fetch | 332 | /api/rooms/B1-R03/maintenance |
| 15619 | 6 | POST | 200 | fetch | 325 | /api/rooms/B1-R03/maintenance |
| 15676 | 3 | GET | 200 | document | 2218 | / |
| 15677 | 3 | GET | 200 | document | 2218 | / |
| 15682 | 7 | GET | 200 | stylesheet | 27011 | /styles.css |
| 15682 | 7 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 15685 | 3 | GET | 200 | stylesheet | 27011 | /styles.css |
| 15685 | 3 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 15698 | 6 | GET | 200 | script | 3228 | /js/api.js |
| 15699 | 4 | GET | 200 | script | 3228 | /js/api.js |
| 15707 | 4 | GET | 200 | script | 34543 | /js/calendar.js |
| 15709 | 2 | GET | 200 | script | 34543 | /js/calendar.js |
| 15714 | 2 | GET | 200 | fetch | 124110 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 15720 | 2 | GET | 200 | fetch | 124110 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 16303 | 144 | POST | 201 | fetch | 1162 | /api/reservations |
| 16303 | 144 | POST | 409 | fetch | 202 | /api/reservations |
| 16449 | 1 | GET | 200 | script | 8469 | /js/receipt.js |
| 16450 | 2 | GET | 200 | fetch | 124213 | /api/calendar?buildingId=B4&week=2026-11-30 |
| 16451 | 1 | GET | 200 | fetch | 3182 | /api/receipts/RR-930182CC |
| 16536 | 3 | POST | 200 | fetch | 1182 | /api/reservations/RR-930182CC/handoff |
| 16548 | 1 | GET | 200 | fetch | 3217 | /api/receipts/RR-930182CC |
| 16675 | 2 | GET | 200 | document | 2218 | / |
| 16680 | 4 | GET | 200 | stylesheet | 27011 | /styles.css |
| 16680 | 4 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 16686 | 2 | GET | 200 | script | 3228 | /js/api.js |
| 16697 | 4 | GET | 200 | script | 10570 | /js/desk.js |
| 16703 | 3 | GET | 200 | fetch | 3944 | /api/desk/queue |
| 17334 | 1 | GET | 200 | fetch | 3712 | /api/receipts/RR-13A2D390 |
| 17735 | 3 | POST | 200 | fetch | 5130 | /api/desk/receipts/RR-13A2D390/receive |
| 17748 | 1 | GET | 200 | fetch | 3967 | /api/desk/queue |
| 18667 | 1 | GET | 200 | fetch | 3712 | /api/receipts/RR-6E4E8063 |
| 19067 | 3 | POST | 200 | fetch | 5130 | /api/desk/receipts/RR-6E4E8063/receive |
| 19081 | 1 | GET | 200 | fetch | 3990 | /api/desk/queue |
| 19966 | 1 | GET | 200 | fetch | 3217 | /api/receipts/RR-930182CC |
| 20367 | 3 | POST | 200 | fetch | 4487 | /api/desk/receipts/RR-930182CC/receive |
| 20381 | 1 | GET | 200 | fetch | 4013 | /api/desk/queue |
| 21266 | 1 | GET | 200 | fetch | 3122 | /api/receipts/RR-25234826 |
| 21667 | 4 | POST | 200 | fetch | 4319 | /api/desk/receipts/RR-25234826/receive |
| 21682 | 3 | GET | 200 | fetch | 4036 | /api/desk/queue |
| 22600 | 1 | GET | 200 | fetch | 3146 | /api/receipts/RR-1CF5569D |
| 22732 | 2 | GET | 200 | document | 2218 | / |
| 22737 | 4 | GET | 200 | stylesheet | 27011 | /styles.css |
| 22737 | 4 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 22751 | 5 | GET | 200 | script | 3228 | /js/api.js |
| 22758 | 4 | GET | 200 | script | 8469 | /js/receipt.js |
| 22763 | 1 | GET | 200 | fetch | 3748 | /api/receipts/RR-13A2D390 |
| 23286 | 2 | GET | 200 | document | 2218 | / |
| 23294 | 3 | GET | 200 | stylesheet | 27011 | /styles.css |
| 23294 | 3 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 23300 | 3 | GET | 200 | script | 3228 | /js/api.js |
| 23304 | 3 | GET | 200 | script | 8469 | /js/receipt.js |
| 23308 | 1 | GET | 200 | fetch | 3748 | /api/receipts/RR-13A2D390 |
| 23892 | 3 | GET | 200 | document | 2218 | / |
| 23898 | 4 | GET | 200 | stylesheet | 27011 | /styles.css |
| 23898 | 4 | GET | 200 | script | 4967 | /js/bootstrap.js |
| 23914 | 5 | GET | 200 | script | 3228 | /js/api.js |
| 23922 | 3 | GET | 200 | script | 5572 | /js/directory.js |
| 23928 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 24583 | 2 | GET | 200 | script | 34543 | /js/calendar.js |
| 24587 | 2 | GET | 200 | fetch | 124507 | /api/calendar?buildingId=B2&week=2026-09-14 |
| 24665 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 24733 | 2 | GET | 200 | fetch | 124311 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 24798 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 24866 | 10 | GET | 200 | fetch | 124002 | /api/calendar?buildingId=B4&week=2026-09-14 |
| 24931 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 25000 | 2 | GET | 200 | fetch | 124462 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 25064 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 25132 | 2 | GET | 200 | fetch | 124507 | /api/calendar?buildingId=B2&week=2026-09-14 |
| 25198 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 25266 | 2 | GET | 200 | fetch | 124311 | /api/calendar?buildingId=B3&week=2026-09-14 |
| 25331 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 25399 | 2 | GET | 200 | fetch | 124002 | /api/calendar?buildingId=B4&week=2026-09-14 |
| 25464 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
| 25532 | 2 | GET | 200 | fetch | 124462 | /api/calendar?buildingId=B1&week=2026-09-14 |
| 25598 | 1 | GET | 200 | fetch | 1837 | /api/buildings |
