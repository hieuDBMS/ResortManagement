import type { BoxView } from "@/lib/fish/boxes";
import { formatKg } from "@/lib/fish/kg";
import { deductionText, type Money } from "@/lib/fish/money";
import type { Lot } from "@/lib/fish/types";
import { formatDate, formatVND } from "@/lib/format";

/** The lot as a message for Zalo (FR-W10): plain text, so that it opens on any phone. */
export function shareText(
  resort: string,
  lot: Lot,
  views: BoxView[],
  money: Money,
): string {
  const who = [
    lot.buyer_name && `Thương lái: ${lot.buyer_name}`,
    lot.vehicle && `Xe: ${lot.vehicle}`,
    lot.pond && `Ao: ${lot.pond}`,
  ].filter(Boolean);
  const grades = lot.pricing.mode === "grade" ? lot.pricing.grades : [];
  const lines = [
    `PHIẾU CÂN CÁ ${lot.number}`.trim(),
    `${resort} · ${formatDate(lot.lot_date)}`,
    ...who,
    "",
    ...views.map((box) => {
      const grade = grades.find((g) => g.id === box.grade);
      const name = grades.length > 1 && grade ? ` (${grade.name})` : "";
      return `Hộp ${box.number}${name}: ${box.baskets.length} rổ, ${formatKg(box.kg)} kg`;
    }),
    "",
    `Tổng: ${views.length} hộp, ${money.count} rổ, ${formatKg(money.gross)} kg`,
  ];
  const deduction = deductionText(money, lot);
  if (deduction) lines.push(deduction);
  if (money.total !== null) {
    for (const line of money.lines) {
      if (line.price === null) continue;
      lines.push(
        `${line.name}: ${formatKg(line.kg)} kg × ${formatVND(line.price)} = ${formatVND(line.amount ?? 0)}`,
      );
    }
    lines.push(`Thành tiền: ${formatVND(money.total)}`);
    if (lot.advance > 0) {
      lines.push(
        `Đã đặt cọc: ${formatVND(lot.advance)}`,
        `Còn lại: ${formatVND(money.left ?? 0)}`,
      );
    }
  }
  return lines.join("\n");
}
