import { SheetGrid } from "@/components/fish/sheet-grid";
import { sheetsOf, type BoxView } from "@/lib/fish/boxes";
import { formatKg } from "@/lib/fish/kg";
import { deductionText, type Money } from "@/lib/fish/money";
import type { Lot } from "@/lib/fish/types";
import { formatDate, formatVND } from "@/lib/format";

const CELL = "border border-black/50 px-2 py-1";

/** The lot on paper, to sign at the truck (FR-W10). Only seen by the printer. */
export function PrintSlip({
  resort,
  lot,
  views,
  money,
}: {
  resort: string;
  lot: Lot;
  views: BoxView[];
  money: Money;
}) {
  const grades = lot.pricing.mode === "grade" ? lot.pricing.grades : [];
  const deduction = deductionText(money, lot);
  return (
    <div className="hidden space-y-4 bg-white text-sm text-black [page:request] print:block">
      <header className="text-center">
        <p>{resort}</p>
        <h1 className="text-xl font-semibold">PHIẾU CÂN CÁ</h1>
        <p>
          {[lot.number, `Ngày ${formatDate(lot.lot_date)}`]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <p>
        {[
          `Thương lái: ${lot.buyer_name ?? "........................"}`,
          lot.buyer_phone && `Điện thoại: ${lot.buyer_phone}`,
          `Xe: ${lot.vehicle ?? "................"}`,
          lot.pond && `Ao: ${lot.pond}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <table className="w-full border-collapse tabular-nums">
        <thead>
          <tr>
            {["Hộp", ...(grades.length > 1 ? ["Loại"] : []), "Số rổ", "Kg"].map(
              (title) => (
                <th key={title} className={CELL}>
                  {title}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {views.map((box) => (
            <tr key={box.id}>
              <td className={`${CELL} text-center`}>{box.number}</td>
              {grades.length > 1 ? (
                <td className={CELL}>
                  {(grades.find((g) => g.id === box.grade) ?? grades[0]).name}
                </td>
              ) : null}
              <td className={`${CELL} text-right`}>{box.baskets.length}</td>
              <td className={`${CELL} text-right`}>{formatKg(box.kg)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className={CELL} colSpan={grades.length > 1 ? 2 : 1}>
              Tổng
            </td>
            <td className={`${CELL} text-right`}>{money.count}</td>
            <td className={`${CELL} text-right`}>{formatKg(money.gross)}</td>
          </tr>
        </tbody>
      </table>
      <div className="space-y-1 tabular-nums">
        {deduction ? <p>{deduction}</p> : null}
        {money.total === null
          ? null
          : money.lines.map((line) =>
              line.price === null ? null : (
                <p key={line.key}>
                  {line.name}: {formatKg(line.kg)} kg × {formatVND(line.price)}{" "}
                  = {formatVND(line.amount ?? 0)}
                </p>
              ),
            )}
        {money.total === null ? null : (
          <p className="text-base font-semibold">
            Thành tiền: {formatVND(money.total)}
          </p>
        )}
        {money.total !== null && lot.advance > 0 ? (
          <p>
            Đã đặt cọc: {formatVND(lot.advance)}. Còn lại:{" "}
            {formatVND(money.left ?? 0)}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 pt-2 pb-20 text-center">
        <p>Người bán</p>
        <p>Người mua</p>
      </div>
      <div className="break-before-page space-y-4">
        {views.map((box) => (
          <section key={box.id} className="space-y-2">
            <h2 className="break-after-avoid font-semibold">
              Hộp {box.number}: {box.baskets.length} rổ, {formatKg(box.kg)} kg
            </h2>
            <div className="grid grid-cols-3 gap-4">
              {sheetsOf(box.baskets).map((sheet) => (
                <div key={sheet.start} className="break-inside-avoid">
                  <SheetGrid
                    sheet={sheet}
                    cellClassName="h-6 rounded-none border-black/40 text-xs"
                    className="gap-0"
                  />
                  <p className="text-right text-xs font-semibold tabular-nums">
                    {formatKg(sheet.kg)} kg
                  </p>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
