import { ChevronDown } from "lucide-react";
import { Fragment, type ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Where a column goes when a row becomes a block on a phone (NFR-11):
 * `title` and `value` share the first line, `action` ends it, `lead` is the tick
 * box before it, `meta` follows below and `last` ends the lines below. Without a
 * place the column also goes below, with its header as a label ("Tối thiểu: 40").
 */
export type PhonePlace =
  "lead" | "title" | "value" | "action" | "meta" | "last" | "hidden";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Right-align numbers and money so the digits line up. */
  align?: "left" | "right" | "center";
  className?: string;
  phone?: PhonePlace;
};

/** Rows under a heading of their own, such as those of one day (FR-F23). */
export type RowGroup<T> = {
  key: string;
  label: ReactNode;
  /** Stands in the `value` column, above the figures it adds up. */
  value?: ReactNode;
  /** The rows to draw: none while the group is folded. */
  rows: T[];
  /** Left out for a group that cannot be folded. */
  open?: boolean;
  onToggle?: () => void;
};

const ALIGN = {
  left: "text-left",
  right: "text-right tabular-nums",
  center: "text-center",
};

const BELOW =
  "stacked:order-5 stacked:self-center stacked:text-left stacked:text-xs stacked:text-muted-foreground";

const PHONE: Record<PhonePlace | "labelled", string> = {
  lead: "stacked:absolute stacked:top-1 stacked:left-1",
  title: "stacked:order-1 stacked:min-w-0 stacked:flex-1",
  value: "stacked:order-2 stacked:font-medium",
  action: "stacked:order-3 stacked:-my-2 stacked:-mr-2",
  meta: BELOW,
  last: cn(BELOW, "stacked:order-6"),
  labelled: cn(
    BELOW,
    "stacked:before:whitespace-pre stacked:before:content-[attr(data-label)_':_'] stacked:[&>*]:inline-flex stacked:[&>*]:items-baseline",
  ),
  hidden: "stacked:hidden",
};

/**
 * A table on a wide screen. On a phone each row is a block that shows
 * everything without scrolling sideways; the markup stays the same table.
 * Give `rows`, or `groups` for rows under headings of their own.
 */
export function DataTable<T>({
  columns,
  rows = [],
  groups,
  rowKey,
  detail,
  onRowClick,
  empty = "Chưa có dữ liệu.",
  footer,
}: {
  columns: Column<T>[];
  rows?: T[];
  groups?: RowGroup<T>[];
  rowKey: (row: T) => string;
  /** Content shown under a row across the table; null when closed. */
  detail?: (row: T) => ReactNode;
  /** The whole row is one target; put a button in it for the keyboard. */
  onRowClick?: (row: T) => void;
  empty?: string;
  footer?: ReactNode;
}) {
  const hasLead = columns.some((column) => column.phone === "lead");
  const sections: RowGroup<T>[] = groups ?? [{ key: "", label: null, rows }];
  const isEmpty = groups ? groups.length === 0 : rows.length === 0;
  return (
    // "clip", not "hidden": a group's heading then stays at the top of the screen.
    <div className="@container/table overflow-clip panel">
      <Table
        className="stacked:block"
        containerClassName="stacked:overflow-visible"
      >
        <TableHeader
          className={hasLead && !isEmpty ? "stacked:block" : "stacked:hidden"}
        >
          <TableRow className="bg-muted/40 hover:bg-muted/40 stacked:block">
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(
                  ALIGN[column.align ?? "left"],
                  column.className,
                  // Only "select all" makes sense above the blocks.
                  column.phone === "lead"
                    ? "stacked:block stacked:h-auto stacked:w-auto stacked:p-1"
                    : "stacked:hidden",
                )}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        {isEmpty ? (
          <TableBody className="stacked:block">
            <TableRow className="hover:bg-transparent stacked:block">
              <TableCell
                colSpan={columns.length}
                className="h-32 text-center whitespace-normal text-muted-foreground stacked:flex stacked:items-center stacked:justify-center"
              >
                {empty}
              </TableCell>
            </TableRow>
          </TableBody>
        ) : (
          // One body per group, so that its heading leaves with its last row.
          sections.map((section) => (
            <TableBody
              key={section.key}
              className="stacked:block not-last:[&_tr:last-child]:border-b"
            >
              {groups ? <GroupRow group={section} columns={columns} /> : null}
              {section.rows.map((row) => {
                const more = detail?.(row);
                return (
                  <Fragment key={rowKey(row)}>
                    <TableRow
                      // The button inside comes here too: its click travels up.
                      onClick={onRowClick && (() => onRowClick(row))}
                      className={cn(
                        onRowClick && "cursor-pointer",
                        "stacked:relative stacked:flex stacked:flex-wrap stacked:items-start stacked:gap-x-3 stacked:gap-y-1 stacked:py-3 stacked:pr-4",
                        // Ends the first line: title, value and action.
                        "stacked:after:order-4 stacked:after:-mt-1 stacked:after:basis-full stacked:after:content-['']",
                        hasLead ? "stacked:pl-12" : "stacked:pl-4",
                      )}
                    >
                      {columns.map((column) => (
                        <TableCell
                          key={column.key}
                          data-label={
                            typeof column.header === "string"
                              ? column.header
                              : undefined
                          }
                          className={cn(
                            ALIGN[column.align ?? "left"],
                            column.className,
                            "stacked:block stacked:w-auto stacked:p-0 stacked:whitespace-normal stacked:first:pl-0 stacked:last:pr-0",
                            PHONE[column.phone ?? "labelled"],
                          )}
                        >
                          {column.cell(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                    {more ? (
                      <TableRow className="bg-muted/20 hover:bg-muted/20 stacked:block">
                        <TableCell
                          colSpan={columns.length}
                          className="stacked:block stacked:px-4"
                        >
                          {/* Stays in view when a wide table is scrolled sideways. */}
                          <div className="unstacked:sticky unstacked:left-2 unstacked:w-[calc(100cqw-1rem)]">
                            {more}
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          ))
        )}
      </Table>
      {footer ? (
        <div className="border-t border-border/70 bg-muted/30 px-4 py-3 text-sm">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The heading of a group: its name, and its total above the figures. The whole row
 * folds and unfolds it. On a phone it stays below the header while its rows scroll.
 */
function GroupRow<T>({
  group: { label, value, rows, open, onToggle },
  columns,
}: {
  group: RowGroup<T>;
  columns: Column<T>[];
}) {
  const found = columns.findIndex((column) => column.phone === "value");
  const before = found > 0 ? found : columns.length - 1;
  const after = columns.length - before - 1;
  return (
    <TableRow
      // A click on the button below comes here too, also one from the keyboard.
      onClick={onToggle}
      className={cn(
        "stacked:flex stacked:items-center stacked:gap-3 stacked:pr-4 stacked:pl-2.5",
        rows.length > 0
          ? "bg-secondary hover:bg-secondary stacked:sticky stacked:top-14 stacked:z-10"
          : "bg-card hover:bg-card",
        onToggle && "cursor-pointer hover:bg-accent",
      )}
    >
      <TableCell
        colSpan={before}
        className="py-1 whitespace-normal stacked:min-w-0 stacked:flex-1 stacked:p-0 stacked:first:pl-0 unstacked:first:pl-2"
      >
        {onToggle ? (
          <button
            type="button"
            aria-expanded={open}
            className="flex w-full min-w-0 items-center gap-2 rounded-md py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-12"
          >
            <ChevronDown
              aria-hidden
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform",
                !open && "-rotate-90",
              )}
            />
            {label}
          </button>
        ) : (
          <div className="flex items-center gap-2 py-1.5 pl-1.5 pointer-coarse:min-h-12">
            {label}
          </div>
        )}
      </TableCell>
      <TableCell className="py-1 text-right tabular-nums stacked:p-0 stacked:last:pr-0">
        {value}
      </TableCell>
      {after > 0 ? (
        <TableCell colSpan={after} className="p-0 stacked:hidden" />
      ) : null}
    </TableRow>
  );
}
