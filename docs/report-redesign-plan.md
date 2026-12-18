# Plan: Thiết kế lại màn hình "Báo cáo thu chi" (2026)

> Tài liệu dành cho agent thực thi (Claude Code). Đọc hết trước khi code.
> Màn hình: `/finance/reports` — file chính `src/app/(manager)/finance/reports/page.tsx`.
> Yêu cầu gốc: FR-D05 trong `docs/requirements.md` (phải tiếp tục đúng sau khi làm lại).

> **Đã thực hiện ngày 18/12/2026.** Phần dưới là kế hoạch ban đầu. Những điểm làm khác đi:
>
> - Bỏ kỳ "Từ đầu năm": năm đang chạy đã so với cùng số ngày năm trước.
> - Bỏ dự báo cuối kỳ: lương, điện trả một lần mỗi tháng nên nhân theo ngày sẽ sai.
> - Thanh ngang thay cho donut, không dùng trục phải: dễ so sánh, không cần thêm màu.
> - Gọi là "Còn lại sau khi chi", không gọi "Lợi nhuận ròng"; có dòng trước đầu tư tài sản.
> - Xuất .xlsx thay cho CSV: Excel tiếng Việt tách cột bằng dấu chấm phẩy.
> - Bỏ cảnh báo "3 ngày chi > thu", "1 khoản > 25%" và phân tích theo thứ (F15).
> - Thêm: bấm vào hạng mục để xem từng khoản; đọc đủ dữ liệu khi quá 1000 dòng.

---

## 0. Quy tắc bắt buộc trước khi code

1. **Next.js 16.5 có breaking changes** (xem `AGENTS.md`). Trước khi viết code đọc các guide liên quan trong
   `node_modules/next/dist/docs/` — tối thiểu: `searchParams` (là `Promise`), `use cache` / `use cache: private`,
   `cacheLife` / `cacheTag`, `prefetch()` từ `next/cache`, Route Handlers (cho export CSV). Tuân theo deprecation notice.
2. **Một nguồn số liệu duy nhất**: mọi con số tính từ view `finance_entries` (thu chưa hủy + chi đã chi) qua
   các hàm thuần trong `src/lib/finance/report.ts`. Không query riêng/tính riêng trong component.
   Đọc dữ liệu chỉ qua `src/lib/finance/data.ts` (đã có cache + `FINANCE_TAG`). Thêm read mới: viết ở
   `queries.ts` rồi bọc trong `data.ts` theo đúng mẫu có sẵn.
3. **Không thêm thư viện chart**. Dự án tự viết chart (`src/components/charts/*`) bằng div/CSS; các chart mới
   viết bằng **SVG thuần** + Tailwind, giữ cùng ngôn ngữ: tooltip khi hover/focus, `role="img"` + `aria-label`,
   và khối "Xem dạng bảng" cho mọi chart.
4. Không đổi schema DB. Không phá màn hình Tổng quan (`src/components/dashboard/finance-overview.tsx`) — nó
   dùng chung `loadFinanceOverview`, `ColumnChart`, `BarList`, `StatTile`. Nếu đổi API thì cập nhật luôn dashboard.
5. Giữ toàn bộ text UI tiếng Việt, tiền là số nguyên VND, dùng helper trong `src/lib/format.ts`
   (`formatVND`, `formatCompactVND`, `formatPercent`, `percentChange`). Ngày theo `Asia/Ho_Chi_Minh` (`period.ts`).
6. Sau mỗi phase: `npm run typecheck`, `npm run lint`, `npm test` phải xanh. Format bằng `npm run format`.

---

## 1. Hiện trạng (đã đọc source)

| Thành phần | File | Ghi chú |
|---|---|---|
| Trang báo cáo | `src/app/(manager)/finance/reports/page.tsx` | 3 `StatTile` + 2 `ColumnChart` (theo ngày, 6 tháng) + 4 `BarList` (nguồn, phương thức, hạng mục, bộ phận). Chỉ chọn theo **tháng** (`?month=YYYY-MM`). |
| Tổng hợp dữ liệu | `src/lib/finance/overview.ts` | Đọc 6 tháng `finance_entries` một lần; so sánh "cùng kỳ" tháng trước nếu tháng đang chạy. |
| Hàm thuần | `src/lib/finance/report.ts` (+ `report.test.ts`) | `totals`, `inRange`, `sumBy`, `dailySeries`, `monthlySeries`, `sameDaysOf`, `byAccount`. |
| Kỳ báo cáo | `src/lib/finance/period.ts`, `read-period.ts`, `components/finance/period-nav.tsx` | `Period` chỉ là tháng. |
| Dữ liệu | `src/lib/finance/data.ts` | `getEntries(from,to)`, `getBalances()`, `getUnpaidExpenses()`, `getToday()`. |
| Kiểu | `src/lib/finance/types.ts` | `FinanceEntry { kind, number, entry_date, amount, category, department, payment_method, account_id, account, description }`. |
| Chart | `components/charts/column-chart.tsx`, `bar-list.tsx`; scale ở `src/lib/chart.ts` (`niceScale`) | Chỉ 2 màu `--chart-1` (thu, xanh) / `--chart-2` (chi, cam). |
| UI kit | `components/ui/*` (shadcn: card, tabs, select, dropdown-menu, table, sheet, badge, progress…), `components/manager/*` (PageHeader, StatTile, skeletons, data-table) | Theme ở `src/app/globals.css` (OKLCH, có dark mode, status colors). |

**Điểm yếu cần giải quyết**
- Chỉ xem theo tháng; không có quý / năm / từ đầu năm (YTD) / khoảng tùy chọn; không so sánh cùng kỳ năm trước.
- KPI nghèo: thiếu biên lợi nhuận, số dư quỹ, chi chưa thanh toán (công nợ), trung bình/ngày, dự báo cuối kỳ, sparkline.
- Không có dòng tiền lũy kế, không có đường lợi nhuận, không có báo cáo dạng bảng P&L theo hạng mục × tháng.
- Breakdown không so sánh với kỳ trước, không drill-down, không có top giao dịch lớn.
- Không có cảnh báo/insight tự động, không export Excel/CSV, không in/PDF.
- Bố cục xếp chồng dọc đơn điệu, không có phân cấp thị giác.

---

## 2. Mục tiêu UX (chủ doanh nghiệp mở ra 10 giây là biết)

1. **Lãi hay lỗ, bao nhiêu, tốt hơn hay tệ hơn kỳ trước?** → hàng KPI hero.
2. **Tiền đang ở đâu, còn bao nhiêu, còn nợ bao nhiêu?** → số dư quỹ + chi chưa thanh toán.
3. **Xu hướng?** → biểu đồ combo thu/chi + đường lợi nhuận, dòng tiền lũy kế, 12 tháng.
4. **Tiền đến từ đâu, đi về đâu, cái gì bất thường?** → cơ cấu + delta so với kỳ trước + insight tự động.
5. **Chi tiết để đối chiếu / gửi kế toán** → bảng P&L, top giao dịch, export CSV, in PDF.

---

## 3. Ngôn ngữ thiết kế "2026"

- **Bento grid**: lưới 12 cột (`lg:grid-cols-12`), card kích thước khác nhau theo tầm quan trọng; mobile 1 cột,
  KPI cuộn ngang `snap-x` trên màn hẹp. Dùng **container queries** của Tailwind v4 (`@container`, `@md:`) bên
  trong card để chart/tile tự co giãn theo card chứ không theo viewport.
- **Bề mặt mềm**: card `rounded-2xl`, viền `border-border/60`, nền `bg-card`, shadow rất nhẹ
  (`shadow-[0_1px_2px_rgb(0_0_0/0.04)]`), hover nâng nhẹ. KPI hero có gradient tinh tế theo trạng thái
  (lãi: `from-status-good/10`, lỗ: `from-status-critical/10`) — không lòe loẹt.
- **Typography số**: `tabular-nums` mọi nơi có tiền; số KPI lớn `text-3xl font-semibold tracking-tight`;
  hiển thị dạng rút gọn (`formatCompactVND`) kèm `title`/tooltip số đầy đủ.
- **Toolbar dính** (`sticky top-0 z-20 backdrop-blur bg-background/80`): segmented control chọn loại kỳ,
  điều hướng kỳ trước/sau, chọn so sánh, nút Xuất/In.
- **Màu**: giữ `--chart-1` = Thu, `--chart-2` = Chi. Thêm token mới trong `globals.css` (cả `:root` và `.dark`,
  và map trong `@theme inline`):
  - `--chart-net` (lợi nhuận, dùng tông xanh lá/teal, phân biệt rõ với chart-1), 
  - `--chart-3`…`--chart-8` bảng màu phân loại cho donut/stacked (đảm bảo tương phản AA với nền sáng & tối,
    phân biệt được với người mù màu đỏ-lục — tránh cặp đỏ/lục cạnh nhau).
  - Màu tăng/giảm tốt/xấu dùng lại `text-success` / `text-destructive` như `StatTile`.
- **Chuyển động**: transition chiều cao cột/độ dài thanh khi đổi kỳ (`transition-[height,width] duration-500`),
  skeleton shimmer; tôn trọng `motion-reduce:transition-none`.
- **Dark mode** đầy đủ; **in ấn** có stylesheet riêng (mục 6.8).
- **Trạng thái rỗng** thân thiện (icon lucide + câu hướng dẫn + link "Thêm khoản thu/chi").

### Wireframe (desktop ≥ 1280px)

```
┌ PageHeader: Báo cáo thu chi ─────────────────────────── [Xuất CSV ▾] [In / PDF] ┐
├ Toolbar (sticky): [Tháng|Quý|Năm|Từ đầu năm|Tùy chọn]  ‹ Tháng 12/2026 ›  So sánh: [Kỳ trước ▾] ┤
├────────────────────────────────────────────────────────────────────────────────┤
│ HERO: Lợi nhuận ròng  +125,4 tr  ▲12% so với cùng kỳ T11   Biên LN 31%  [sparkline]│ (span 6)
│ Tổng thu [spark] │ Tổng chi [spark] │ (span 3 + 3)                                 │
│ Số dư quỹ │ Chi chưa thanh toán │ TB thu/ngày │ Dự báo cuối kỳ  (4 tile nhỏ)       │
├──────────────────────────────────────────┬─────────────────────────────────────┤
│ Combo: Thu/Chi theo ngày (cột) + đường    │ Insight & cảnh báo (list 3–6 mục)    │
│ lợi nhuận; tab [Theo ngày|Lũy kế]  span 8 │ span 4                                │
├──────────────────────────────────────────┴─────────────────────────────────────┤
│ Xu hướng 12 tháng: cột thu/chi + đường biên LN %                       span 12 │
├──────────────────────────────┬─────────────────────────────────────────────────┤
│ Cơ cấu THU  [Nguồn|Phương thức] │ Cơ cấu CHI [Hạng mục|Bộ phận]                 │
│ donut + bảng có Δ vs kỳ trước   │ donut + bảng có Δ vs kỳ trước                 │
├──────────────────────────────┴───────────┬─────────────────────────────────────┤
│ Top 5 khoản thu lớn / Top 5 khoản chi lớn │ Số dư theo tài khoản quỹ (thu/chi kỳ) │
├──────────────────────────────────────────┴─────────────────────────────────────┤
│ Báo cáo KQKD dạng bảng: hàng = hạng mục thu/chi, cột = tháng trong kỳ + Tổng   │
│ + % — header dính, cột đầu dính, hàng tổng đậm                         span 12 │
└────────────────────────────────────────────────────────────────────────────────┘
```

---

## 4. Danh sách chức năng (phạm vi)

| # | Chức năng | Ưu tiên |
|---|---|---|
| F1 | Kỳ báo cáo: Tháng / Quý / Năm / Từ đầu năm (YTD) / Tùy chọn từ–đến (tối đa 366 ngày) | Must |
| F2 | So sánh: Kỳ trước (mặc định; tháng đang chạy → cùng số ngày như hiện nay) / Cùng kỳ năm trước / Không so sánh | Must |
| F3 | KPI hero: Lợi nhuận ròng (lãi/lỗ), Biên LN %, Tổng thu, Tổng chi — có Δ% và sparkline | Must |
| F4 | KPI phụ: Tổng số dư quỹ hiện tại, Chi chưa thanh toán (số khoản + tổng tiền, link tới `/finance/expenses`), TB thu/ngày, Dự báo cuối kỳ (chỉ khi kỳ đang chạy) | Must |
| F5 | Combo chart thu/chi theo ngày (kỳ ≤ 62 ngày) hoặc theo tuần/tháng (kỳ dài hơn) + đường lợi nhuận | Must |
| F6 | Dòng tiền lũy kế (area chart: lũy kế thu, lũy kế chi, lũy kế ròng) — tab trong cùng card với F5 | Should |
| F7 | Xu hướng 12 tháng kết thúc ở kỳ đang xem + đường biên LN % (trục phải) | Must |
| F8 | Cơ cấu thu (nguồn/phương thức), cơ cấu chi (hạng mục/bộ phận): donut + bảng xếp hạng, % tỷ trọng, Δ so với kỳ so sánh, nhóm "Khác" khi > 6 mục | Must |
| F9 | Insight tự động (rule-based, thuần, có test) | Should |
| F10 | Top 5 khoản thu & top 5 khoản chi lớn nhất trong kỳ (số chứng từ, ngày, mô tả, hạng mục, số tiền) | Should |
| F11 | Thu/chi theo tài khoản quỹ trong kỳ + số dư hiện tại | Should |
| F12 | Bảng KQKD (P&L) hạng mục × tháng, có tổng & % | Must |
| F13 | Export CSV (UTF-8 BOM, mở được bằng Excel): sheet tổng hợp + chi tiết giao dịch của kỳ | Must |
| F14 | In / Lưu PDF bằng trình duyệt với print stylesheet | Should |
| F15 | Phân tích theo thứ trong tuần (thu TB theo T2…CN) — card nhỏ dạng heat strip | Could |

Ngoài phạm vi: ngân sách, dự toán, công nợ phải thu, Occupancy/ADR/RevPAR (không có dữ liệu — xem `docs/plan.md`).

---

## 5. Thiết kế dữ liệu

### 5.1 Kỳ báo cáo mới — `src/lib/finance/range.ts` (mới, thuần, có test)

Giữ nguyên `Period`/`?month=` cho các màn hình khác. Báo cáo dùng kiểu mới:

```ts
export type RangeKind = "month" | "quarter" | "year" | "ytd" | "custom";
export type ReportRange = {
  kind: RangeKind;
  from: string; to: string;        // "YYYY-MM-DD", inclusive
  label: string;                   // "Tháng 12/2026", "Quý 4/2026", "Năm 2026", "Từ đầu năm 2026", "01/11–15/12/2026"
  days: number;
  prev: string | null;             // query string của kỳ trước (null cho custom)
  next: string | null;
  months: string[];                // các "YYYY-MM" giao với kỳ (dùng cho bảng P&L & bucket)
};
export type CompareMode = "previous" | "yoy" | "none";
```

URL (giữ tương thích ngược):
- `?month=2026-12` (cũ, vẫn chạy) ≡ `?range=month&key=2026-12`
- `?range=quarter&key=2026-Q4`, `?range=year&key=2026`, `?range=ytd&key=2026`
- `?range=custom&from=2026-11-01&to=2026-12-15`
- `&compare=previous|yoy|none` (mặc định `previous`)

Hàm cần có: `parseRange(params, today)`, `compareRange(range, mode, today)` (kỳ đang chạy → cắt
cùng số ngày như `sameDaysOf` hiện tại; YoY lùi 12 tháng, xử lý 29/02), `rangeHref(basePath, …)`,
`isRunning(range, today)`, `bucketFor(range)` → `"day" | "week" | "month"` (≤ 62 ngày: day; ≤ 184: week; còn lại: month).
Input sai → về tháng hiện tại (như `parsePeriod`). Custom > 366 ngày hoặc `from > to` → cắt/hoán đổi hợp lệ.

`read-period.ts`: thêm `readRange(searchParams)` trả `{ range, compare, compareRange, today }`.

### 5.2 Hàm tổng hợp — mở rộng `src/lib/finance/report.ts` (thuần, có test trong `report.test.ts`)

Giữ các hàm cũ (dashboard đang dùng). Thêm:

- `seriesByBucket(entries, range, bucket): ColumnDatum[]` — tổng quát hóa `dailySeries` (ngày/tuần ISO bắt đầu thứ 2/tháng).
- `cumulative(series): { label; income; expense; net }[]` — dòng tiền lũy kế.
- `margin(t: Totals): number | null` — `net / income`, null khi income = 0.
- `compareBreakdown(current, previous, kind, label, topN = 6)` →
  `{ label, value, share, previous, delta /* ratio|null */ }[]`, gộp phần đuôi thành "Khác".
- `topEntries(entries, kind, n = 5)` — sắp theo amount giảm dần.
- `forecast(t: Totals, elapsedDays, totalDays)` — run-rate tuyến tính; trả null nếu `elapsedDays < 3`.
- `averagePerDay(t, days)`.
- `byWeekday(entries)` — 7 giá trị [T2..CN], trung bình theo số ngày thực có trong kỳ.
- `pnlMatrix(entries, months)` →
  `{ income: Row[]; expense: Row[]; totals: { income: number[]; expense: number[]; net: number[] } }`
  với `Row = { label; values: number[] /* theo tháng */; total; share }`.
- `buildInsights(input): Insight[]` — `Insight = { tone: "good" | "warning" | "critical" | "info"; title; detail; href? }`.
  Quy tắc gợi ý (ngưỡng là hằng số đặt tên rõ ràng):
  1. Lỗ trong kỳ → critical. Biên LN giảm > 5 điểm % so với kỳ so sánh → warning.
  2. Hạng mục chi tăng > 30% và > 5 tr so với kỳ so sánh → warning ("Chi Điện nước tăng 45% (+6,2 tr)").
  3. Nguồn thu giảm > 20% → warning; tăng > 20% → good.
  4. Có chi chưa thanh toán → info, kèm tổng & link `/finance/expenses`.
  5. Một khoản chi chiếm > 25% tổng chi kỳ → info.
  6. Chuỗi ≥ 3 ngày liên tiếp chi > thu (chỉ khi bucket = day) → warning.
  7. Dự báo cuối kỳ lỗ dù hiện đang lãi (hoặc ngược lại) → warning/good.
  Tối đa 6 insight, sắp theo mức độ. Không có gì nổi bật → 1 insight info "Mọi chỉ số ổn định".

### 5.3 Loader — thay `loadFinanceOverview` bằng loader cho báo cáo

Tạo `src/lib/finance/report-data.ts` (`import "server-only"`):

```ts
export async function loadFinanceReport(range, compare, today) {
  // Một lần getEntries từ min(đầu 12 tháng trend, compareRange.from) tới range.to
  // + getBalances() + getUnpaidExpenses() song song (Promise.all)
  // → trả về object đã tính sẵn mọi thứ ở 5.2 (component chỉ render)
}
```

`loadFinanceOverview` giữ nguyên cho dashboard (hoặc viết lại bên trong bằng các hàm mới, nhưng output giữ
nguyên shape). Lưu ý `getEntries` cache theo `(from,to)` — chọn `from` là đầu tháng để tăng khả năng trúng cache.

Lưu ý hiệu năng: 12+ tháng entries của một resort là vài nghìn dòng → tính ở server là ổn. Nếu
`loadEntries` có giới hạn mặc định số dòng của PostgREST (thường 1000), **phải kiểm tra** và phân trang
(`.range()`) trong `queries.ts` để không thiếu dữ liệu — viết test/giải thích trong PR.

---

## 6. Thiết kế component

Thư mục mới: `src/components/finance/report/`. Server component mặc định; chỉ `"use client"` khi cần
tương tác (tooltip, tab, toolbar).

### 6.1 `report-toolbar.tsx` (client)
Thay `PeriodNav` trên trang báo cáo (không xóa `PeriodNav`, các trang khác còn dùng).
- Segmented control (dùng `components/ui/tabs` hoặc nhóm `Button`) cho `RangeKind`.
- Nút ‹ › dùng `NavLink` (giữ `NavPending` để có trạng thái loading), nhãn kỳ ở giữa (`aria-live="polite"`).
- Custom: popover/`Sheet` với 2 `<Input type="date">` + nút Áp dụng; preset nhanh: 7 ngày, 30 ngày, 90 ngày.
- `Select` so sánh: Kỳ trước / Cùng kỳ năm trước / Không so sánh.
- Nút "Về kỳ hiện tại" khi đang xem kỳ khác.
- Đọc URL bằng `useSearchParams()` → bọc `<Suspense>` + skeleton như `PeriodNav`.
- Sticky, `backdrop-blur`, ẩn khi in.

### 6.2 `kpi-hero.tsx`, `kpi-tile.tsx`, `sparkline.tsx`
- `Sparkline`: SVG `viewBox="0 0 100 32"`, `preserveAspectRatio="none"`, path đường + area gradient
  (`<linearGradient>` dùng `currentColor`), `aria-hidden` (số đã có ở tile).
- `KpiTile` mở rộng từ `StatTile` (hoặc nâng cấp `StatTile` thêm prop `sparkline`, `icon`, `tone`, `href` —
  không phá chỗ đang dùng). Badge Δ dạng pill: `▲ 12,3%` nền `bg-success/10 text-success`.
- Hero "Lợi nhuận ròng": label đổi theo lãi/lỗ (giữ logic hiện có), biên LN %, Δ, sparkline net theo bucket.
- Khi `compare = none` ẩn Δ. Khi kỳ so sánh không có số → "Chưa có số liệu …" (logic hiện có của `StatTile`).
- "Dự báo cuối kỳ": hiển thị `≈ +140 tr lãi` kèm hint "theo tốc độ {n} ngày qua"; chỉ khi `isRunning`.

### 6.3 `combo-chart.tsx` (client, SVG)
- Cột nhóm Thu/Chi + đường Lợi nhuận (`--chart-net`) có điểm; đường 0 rõ khi có giá trị âm
  (mở rộng `niceScale` trong `src/lib/chart.ts` để hỗ trợ min âm — thêm test cho `chart.ts`).
- Crosshair dọc + tooltip (ngày/tuần/tháng, Thu, Chi, Chênh lệch, Lũy kế ròng). Tooltip tự lật trái/phải theo vị trí.
- Bàn phím: mũi tên trái/phải di chuyển giữa các nhóm cột khi chart được focus.
- Trục X giảm nhãn tự động theo số điểm (như logic "mỗi 5 ngày" hiện có).
- "Xem dạng bảng" như `ColumnChart`.
- Tab trong card: **Theo kỳ** | **Lũy kế** (6.4). Tab dùng `components/ui/tabs`.

### 6.4 `cumulative-chart.tsx` (client, SVG)
Area chart 3 đường: lũy kế thu, lũy kế chi, lũy kế ròng (đường đậm). Nếu `compare != none`: đường lũy kế ròng
của kỳ so sánh dạng nét đứt (căn theo ngày thứ n của kỳ) → chủ DN thấy ngay "đang nhanh hay chậm hơn tháng trước".

### 6.5 `trend-12m.tsx`
Dùng `ComboChart` với dữ liệu 12 tháng + đường biên LN % ở trục phải (hoặc hiển thị biên % dạng chip dưới mỗi cột
nếu trục kép làm rối — chọn cách dễ đọc hơn và ghi lý do trong PR). Tháng tương lai không vẽ.

### 6.6 `breakdown-card.tsx` + `donut-chart.tsx`
- Card có tabs (Thu: Nguồn | Phương thức; Chi: Hạng mục | Bộ phận).
- `DonutChart` SVG (stroke-dasharray), tổng ở giữa, tối đa 6 lát + "Khác"; hover lát ↔ highlight hàng bảng.
- Bảng bên cạnh/bên dưới (container query): chấm màu, tên, số tiền, % tỷ trọng (thanh mảnh `Progress`),
  Δ so với kỳ so sánh (pill màu: với **chi**, tăng là xấu — đảo màu như `upIsGood={false}`).
- Drill-down: mỗi hàng là link tới `/finance/incomes?month=…` / `/finance/expenses?month=…` (chỉ khi kỳ là
  tháng). Nếu các trang danh sách chưa hỗ trợ lọc theo hạng mục thì **chỉ link theo tháng**, không tự thêm
  filter ở trang khác trong phạm vi này (ghi chú TODO).
- Giữ "Xem dạng bảng"/rỗng như `BarList`. `BarList` cũ giữ lại cho dashboard.

### 6.7 Các card còn lại
- `insights-card.tsx`: list insight, icon theo tone (lucide: `TrendingUp`, `TrendingDown`, `AlertTriangle`,
  `Info`, `CircleCheck`), nền nhạt theo tone dùng `--status-*`. Có `href` thì cả dòng là link.
- `top-entries-card.tsx`: 2 tab Thu/Chi, bảng gọn (`components/ui/table`): ngày, số chứng từ, mô tả (truncate +
  title), hạng mục, số tiền phải canh phải.
- `accounts-card.tsx`: mỗi tài khoản quỹ: tên + loại (icon tiền mặt/ngân hàng/ví), thu kỳ, chi kỳ, số dư hiện tại
  (từ `getBalances`, dùng `byAccount` cho thu/chi trong kỳ). Có thể tái sử dụng/khái quát `dashboard/balances-card.tsx`.
- `weekday-card.tsx` (F15, Could): 7 ô heat strip, độ đậm theo thu TB, tooltip số.
- `pnl-table.tsx`: bảng KQKD
  - Nhóm **DOANH THU** (từng nguồn thu) → **Tổng thu**; nhóm **CHI PHÍ** (từng hạng mục) → **Tổng chi**;
    **LỢI NHUẬN RÒNG**; **Biên LN %**.
  - Cột: từng tháng trong kỳ (kỳ 1 tháng → cột: Kỳ này | Kỳ so sánh | Δ | Δ%), Tổng, % tổng thu.
  - `sticky` header + cột đầu, `overflow-x-auto`, số `tabular-nums` canh phải, âm hiển thị màu destructive với dấu "−".
  - Nhóm có thể thu gọn (`<details>` hoặc state client nhỏ).

### 6.8 Export & In
- **CSV**: Route Handler `src/app/(manager)/finance/reports/export/route.ts` (GET, cùng query params với trang).
  Kiểm tra đăng nhập/quyền giống các trang manager (xem `(manager)/layout.tsx` và helper auth hiện có — Route
  Handler không đi qua layout nên phải tự kiểm tra session; RLS vẫn bảo vệ dữ liệu vì dùng client theo session).
  Hai lựa chọn trong menu `DropdownMenu` "Xuất": `?type=summary` (bảng P&L) và `?type=entries` (chi tiết giao dịch:
  Ngày, Số CT, Loại, Hạng mục, Bộ phận, Phương thức, Tài khoản, Mô tả, Số tiền). Thêm BOM `\uFEFF`, phân cách `,`,
  escape dấu `"`; tên file `bao-cao-thu-chi_2026-12.csv`; `Content-Disposition: attachment`.
  Hàm build CSV đặt ở `src/lib/finance/csv.ts` (thuần, có test).
- **In/PDF**: nút gọi `window.print()`. Trong `globals.css` thêm `@media print`: ẩn sidebar/toolbar/nút
  (class `print:hidden` của Tailwind), nền trắng, card không shadow, `break-inside: avoid`, hiện header in
  "Báo cáo thu chi — {kỳ} — in lúc {giờ}". Kiểm tra bố cục A4 dọc.

### 6.9 Trang `page.tsx` mới
- Server component; `PageHeader` (children: nút Xuất + In).
- `<Suspense>` riêng cho toolbar và cho nội dung (giữ pattern hiện tại). Có thể chia nhiều Suspense boundary
  (KPI/biểu đồ chính trước, P&L sau) — tất cả gọi cùng `loadFinanceReport` (cache trong request nên 1 query).
- Skeleton mới khớp bố cục bento (cập nhật `ReportSkeleton`, dùng `components/manager/skeletons`).
- Lỗi: giữ `LoadError`.
- `metadata` giữ title. Cập nhật mô tả PageHeader ngắn gọn hơn; ghi chú nguồn số liệu chuyển thành
  tooltip/icon `Info` cạnh tiêu đề.

---

## 7. Lộ trình thực hiện (mỗi phase một commit, chạy kiểm tra trước khi qua phase sau)

**Phase 1 — Nền dữ liệu (không đổi UI)**
- `range.ts` + test (parse, prev/next, compare tháng đang chạy, YoY 29/02, custom không hợp lệ, `?month=` cũ).
- Mở rộng `report.ts` + test cho mọi hàm mới (5.2), kể cả `buildInsights` từng rule.
- `niceScale` hỗ trợ giá trị âm + test.
- Kiểm tra giới hạn 1000 dòng của `loadEntries`, phân trang nếu cần.
- `report-data.ts` loader.
- ✅ Hoàn thành khi: `npm test` xanh, coverage các hàm mới, dashboard không đổi.

**Phase 2 — Toolbar & kỳ báo cáo**
- `report-toolbar.tsx`, `readRange`, trang dùng range mới; nội dung vẫn tạm hiển thị UI cũ nhưng theo range.
- ✅ Chuyển được Tháng/Quý/Năm/YTD/Tùy chọn, so sánh 3 chế độ, link `?month=` cũ vẫn chạy.

**Phase 3 — Token màu & KPI**
- Token màu mới (light/dark), `Sparkline`, `KpiTile`/hero, 4 KPI phụ.
- ✅ Đúng số với bản cũ cho cùng tháng (đối chiếu thủ công + test).

**Phase 4 — Biểu đồ chính**
- `ComboChart`, `CumulativeChart`, `Trend12m`; insight card.
- ✅ Tooltip/bàn phím/"Xem dạng bảng" hoạt động; giá trị âm hiển thị đúng.

**Phase 5 — Cơ cấu, top, tài khoản, P&L**
- `DonutChart`, `BreakdownCard` (Δ), `TopEntriesCard`, `AccountsCard`, `PnlTable`, (`WeekdayCard` nếu kịp).

**Phase 6 — Export, in, hoàn thiện**
- Route CSV + `csv.ts` + test; print stylesheet; skeleton; empty states; responsive (375px, 768px, 1280px, 1536px);
  dark mode; rà accessibility (focus ring, aria-label, tương phản).
- Cập nhật `docs/requirements.md`: sửa FR-D05 (mô tả mới) + thêm dòng changelog; nếu có quyết định kiến trúc
  (SVG chart tự viết, CSV thay vì xlsx) thì thêm ADR `docs/adr/0008-…md` theo `template.md`.
- Cập nhật `scripts/e2e-finance.mjs` nếu nó kiểm tra text/selector của trang báo cáo.

---

## 8. Kiểm thử & tiêu chí nghiệm thu

- Unit (vitest): `range.ts`, `report.ts` (mới), `chart.ts`, `csv.ts`, `buildInsights`.
- Component (Testing Library): `KpiTile` (màu Δ đúng chiều cho chi), `DonutChart` rỗng/1 lát, `PnlTable` tổng
  hàng/cột khớp, `ReportToolbar` tạo đúng href.
- Thủ công: `npm run dev`, mở `/finance/reports` với dữ liệu thật/seed:
  - Tổng thu/chi/lãi của một tháng **khớp** danh sách Khoản thu, Khoản chi và số dư quỹ (yêu cầu FR-D05).
  - Tổng các lát donut = Tổng thu/chi; tổng cột P&L = KPI; CSV mở bằng Excel không lỗi font tiếng Việt.
  - Tháng không có dữ liệu → empty states, không lỗi chia 0 (biên LN, Δ%).
  - Kỳ đang chạy → so sánh cùng số ngày; dự báo hiển thị; kỳ đã qua → không có dự báo.
  - Dark mode, mobile 375px, in A4.
- `npm run typecheck && npm run lint && npm test && npm run build` đều thành công.

---

## 9. Danh sách file dự kiến

Mới:
```
src/lib/finance/range.ts            (+ range.test.ts)
src/lib/finance/report-data.ts
src/lib/finance/csv.ts              (+ csv.test.ts)
src/components/finance/report/report-toolbar.tsx
src/components/finance/report/kpi-hero.tsx
src/components/finance/report/kpi-tile.tsx
src/components/finance/report/insights-card.tsx
src/components/finance/report/breakdown-card.tsx
src/components/finance/report/top-entries-card.tsx
src/components/finance/report/accounts-card.tsx
src/components/finance/report/pnl-table.tsx
src/components/finance/report/weekday-card.tsx      (Could)
src/components/finance/report/report-skeleton.tsx
src/components/charts/sparkline.tsx
src/components/charts/combo-chart.tsx
src/components/charts/cumulative-chart.tsx
src/components/charts/donut-chart.tsx
src/app/(manager)/finance/reports/export/route.ts
```
Sửa:
```
src/app/(manager)/finance/reports/page.tsx
src/lib/finance/report.ts (+ report.test.ts)
src/lib/finance/read-period.ts
src/lib/finance/queries.ts          (chỉ nếu cần phân trang)
src/lib/chart.ts                    (giá trị âm)
src/app/globals.css                 (token màu, print)
docs/requirements.md                (FR-D05 + changelog)
```
Không được phá: `src/components/dashboard/*`, `PeriodNav` và các trang incomes/expenses/accounts/transfers.
