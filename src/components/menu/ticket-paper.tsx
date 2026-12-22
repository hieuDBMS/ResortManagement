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
            line.bold && "font-bold",
            line.align === "center" && "text-center",
            line.align === "right" && "text-right",
            line.indent && "pl-[4mm]",
            line.rule && "mt-[2mm] border-t border-black pt-[2mm]",
            "break-words",
          )}
        >
          {line.text}
        </p>
      ))}
    </div>
  );
}
