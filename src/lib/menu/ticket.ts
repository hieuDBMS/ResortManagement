import { LANGUAGES } from "@/lib/menu/languages";
import { OPTION_LABEL, placeName, type MenuOrder } from "@/lib/menu/types";

/**
 * What the kitchen's ticket says (FR-Q08), in Vietnamese, as lines the printer's
 * picture and the browser's print both draw. The table or room is largest: that is
 * where the dish goes.
 */

export type TicketLine = {
  text: string;
  size: "xl" | "lg" | "md" | "sm";
  bold?: boolean;
  align?: "left" | "center" | "right";
  /** A rule across the paper before this line. */
  rule?: boolean;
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

const money = (vnd: number) =>
  `${new Intl.NumberFormat("vi-VN").format(vnd)} ₫`;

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
    { text: options.resort, size: "sm", align: "center" },
    {
      text: placeName(order.place_kind, order.place_label).toUpperCase(),
      size: "xl",
      bold: true,
      align: "center",
    },
    {
      text: `Đơn #${order.number} · ${time(order.created_at)}${options.copy ? " · IN LẠI" : ""}`,
      size: "md",
      align: "center",
    },
  ];
  if (order.guest_name) {
    lines.push({
      text: `Khách: ${order.guest_name}`,
      size: "lg",
      bold: true,
      align: "center",
    });
  }
  if (order.language !== "vi") {
    lines.push({ text: `Khách nói ${language}`, size: "sm", align: "center" });
  }
  order.lines.forEach((line, i) => {
    lines.push({
      text: `${line.quantity} x ${line.name_vi}`,
      size: "lg",
      bold: true,
      rule: i === 0,
    });
    const asked = line.options.map((option) => OPTION_LABEL[option]);
    if (asked.length > 0) {
      lines.push({ text: `→ ${asked.join(", ")}`, size: "md", indent: true });
    }
    if (line.note) {
      lines.push({ text: `✎ ${line.note}`, size: "md", indent: true });
      const vi = translated(line.note);
      if (vi) lines.push({ text: `(${vi})`, size: "md", indent: true });
    }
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
  lines.push({
    text: `Tổng ${money(order.total)}`,
    size: "sm",
    align: "right",
    rule: true,
  });
  return lines;
}
