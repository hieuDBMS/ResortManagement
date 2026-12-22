import type { TicketLine } from "@/lib/menu/ticket";
import { cn } from "@/lib/utils";

const SIZE: Record<TicketLine["size"], string> = {
  xl: "text-[22pt] leading-tight",
  lg: "text-[13pt] leading-snug",
  md: "text-[11pt] leading-snug",
  sm: "text-[9pt] leading-snug",
};

/**
 * The kitchen's ticket for the browser's print (FR-Q08), on any printer, also from
 * an iPhone: 72 mm wide, the same lines as the Bluetooth ticket.
 */
export function TicketPaper({ lines }: { lines: TicketLine[] }) {
  return (
    <div className="w-[72mm] font-sans text-black">
      {lines.map((line, i) => (
        <p
          key={i}
          className={cn(
            SIZE[line.size],
            line.bold ? "font-bold" : "font-medium",
            line.align === "center" && "text-center",
            line.align === "right" && "text-right",
            line.indent && "pl-[4mm]",
            line.rule &&
              (line.dashed
                ? "mt-[1.5mm] border-t border-dashed border-black pt-[1.5mm]"
                : "mt-[2mm] border-t-2 border-black pt-[2mm]"),
            // An amount keeps the right edge; the words beside it wrap short of it.
            line.right && "flex items-end justify-between gap-[3mm]",
            "wrap-break-word",
          )}
        >
          {line.right ? (
            <>
              <span className="min-w-0">{line.text}</span>
              <span className="shrink-0 tabular-nums">{line.right}</span>
            </>
          ) : (
            line.text
          )}
        </p>
      ))}
    </div>
  );
}
