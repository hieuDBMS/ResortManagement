import { LANGUAGES } from "@/lib/menu/languages";
import {
  OPTION_LABEL,
  placeName,
  type MenuOrder,
  type OrderChoice,
} from "@/lib/menu/types";

/**
 * What the kitchen's ticket says (FR-Q08), in Vietnamese, as lines the printer's
 * picture, its fast text and the browser's print all draw. It reads as a bill: the
 * table or room largest (that is where the dish goes), each dish in bold with its
 * quantity, price and amount, then the total. It is an order slip ("Phiếu gọi món"),
 * never an invoice: an order is not income (FR-M04).
 */

export type TicketLine = {
  text: string;
  size: "xl" | "lg" | "md" | "sm";
  bold?: boolean;
  align?: "left" | "center" | "right";
  /** A rule across the paper before this line. */
  rule?: boolean;
  /** The rule is dashed: it parts dishes, a solid one parts the bill's blocks. */
  dashed?: boolean;
  /** Written at the right edge on the same row, e.g. an amount. */
  right?: string;
  /** Drawn a little in from the left: belongs to the line above. */
  indent?: boolean;
};

/** "19:30 22/12" in Vietnam, whatever the device's own settings. */
function time(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Ho_Chi_Minh",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.hour}:${parts.minute} ${parts.day}/${parts.month}`;
}

/** "150.000": the amounts of a bill, in Vietnam's way whatever the device. */
const amount = (vnd: number) => new Intl.NumberFormat("vi-VN").format(vnd);
const money = (vnd: number) => `${amount(vnd)} ₫`;

export function ticketLines(
  order: Pick<
    MenuOrder,
    | "number"
    | "place_kind"
    | "place_label"
    | "created_at"
    | "lines"
    | "note"
    | "language"
    | "total"
    | "guest_name"
  >,
  options: {
    resort: string;
    /** Guests' notes in Vietnamese, by what the guest wrote. */
    translations?: Record<string, string>;
    copy?: boolean;
  },
): TicketLine[] {
  const language =
    LANGUAGES.find(({ code }) => code === order.language)?.vi ?? order.language;
  /** The Vietnamese of a note, when it is not the same words. */
  const translated = (note: string) => {
    const vi = options.translations?.[note]?.trim();
    return vi && vi.toLowerCase() !== note.trim().toLowerCase() ? vi : null;
  };
  const lines: TicketLine[] = [
    {
      text: options.resort.toUpperCase(),
      size: "md",
      bold: true,
      align: "center",
    },
    { text: "PHIẾU GỌI MÓN", size: "sm", align: "center" },
    {
      text: placeName(order.place_kind, order.place_label).toUpperCase(),
      size: "xl",
      bold: true,
      align: "center",
      rule: true,
    },
    {
      text: `Đơn #${order.number}${options.copy ? " · IN LẠI" : ""}`,
      right: time(order.created_at),
      size: "md",
      bold: true,
    },
  ];
  if (order.guest_name) {
    lines.push({ text: `Khách: ${order.guest_name}`, size: "md", bold: true });
  }
  if (order.language !== "vi") {
    lines.push({ text: `Khách nói ${language}`, size: "sm" });
  }
  order.lines.forEach((line, i) => {
    lines.push({
      text: `${line.quantity} x ${line.name_vi}`,
      size: "lg",
      bold: true,
      rule: true,
      dashed: i > 0,
    });
    // The dish's choices, a group a row: "→ Độ cay: Ít cay", "→ Thêm: Trứng (+5.000)".
    for (const [group, names] of choiceRows(line.choices ?? [])) {
      lines.push({
        text: `→ ${group ? `${group}: ` : ""}${names}`,
        size: "md",
        bold: true,
        indent: true,
      });
    }
    const asked = line.options.map((option) => OPTION_LABEL[option]);
    if (asked.length > 0) {
      lines.push({ text: `→ ${asked.join(", ")}`, size: "md", indent: true });
    }
    if (line.note) {
      lines.push({ text: `✎ ${line.note}`, size: "md", indent: true });
      const vi = translated(line.note);
      if (vi) lines.push({ text: `(${vi})`, size: "md", indent: true });
    }
    // "2 x 65.000 ........ 130.000": the price under the dish, the amount at the edge.
    lines.push({
      text: `${line.quantity} x ${amount(line.price)}`,
      right: amount(line.price * line.quantity),
      size: "md",
      indent: true,
    });
  });
  if (order.note) {
    lines.push({
      text: `Ghi chú: ${order.note}`,
      size: "md",
      bold: true,
      rule: true,
    });
    const vi = translated(order.note);
    if (vi) lines.push({ text: `(Dịch: ${vi})`, size: "md" });
  }
  const plates = order.lines.reduce((sum, line) => sum + line.quantity, 0);
  lines.push(
    { text: "Số phần", right: String(plates), size: "md", rule: true },
    // The total on its own row, as large as the place: no label beside it to wrap.
    { text: "TỔNG CỘNG", size: "md", bold: true },
    { text: money(order.total), size: "xl", bold: true, align: "right" },
    {
      text: "Giá đã gồm thuế",
      size: "sm",
      align: "center",
      rule: true,
      dashed: true,
    },
    { text: "Cảm ơn quý khách!", size: "sm", align: "center" },
  );
  return lines;
}

/**
 * The choices of a line in Vietnamese, one row a group, in the order of the dish:
 * [["Độ cay", "Ít cay"], ["Thêm", "Trứng (+5.000), Rau"]]. Also on the kitchen screen.
 */
export function choiceRows(choices: OrderChoice[]): [string, string][] {
  const rows: [string, string][] = [];
  for (const choice of choices) {
    const name =
      choice.price > 0
        ? `${choice.name_vi} (+${amount(choice.price)})`
        : choice.name_vi;
    const last = rows[rows.length - 1];
    if (last && last[0] === choice.group_vi) last[1] += `, ${name}`;
    else rows.push([choice.group_vi, name]);
  }
  return rows;
}
