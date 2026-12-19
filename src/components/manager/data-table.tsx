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
 * box before it, and `meta` follows below. Without a place the column also goes
 * below, with its header as a label ("Tối thiểu: 40").
 */
export type PhonePlace =
  "lead" | "title" | "value" | "action" | "meta" | "hidden";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Right-align numbers and money so the digits line up. */
  align?: "left" | "right" | "center";
  className?: string;
  phone?: PhonePlace;
};

const ALIGN = {
  left: "text-left",
  right: "text-right tabular-nums",
  center: "text-center",
};

const BELOW =
  "max-md:order-5 max-md:text-left max-md:text-xs max-md:text-muted-foreground";

const PHONE: Record<PhonePlace | "labelled", string> = {
  lead: "max-md:absolute max-md:top-1 max-md:left-1",
  title: "max-md:order-1 max-md:min-w-0 max-md:flex-1",
  value: "max-md:order-2 max-md:font-medium",
  action: "max-md:order-3 max-md:-my-2 max-md:-mr-2",
  meta: BELOW,
  labelled: cn(
    BELOW,
    "max-md:before:content-[attr(data-label)_':_'] max-md:[&>*]:inline-flex",
  ),
  hidden: "max-md:hidden",
};

/**
 * A table on a wide screen. On a phone each row is a block that shows
 * everything without scrolling sideways; the markup stays the same table.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  detail,
  empty = "Chưa có dữ liệu.",
  footer,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Content shown under a row across the table; null when closed. */
  detail?: (row: T) => ReactNode;
  empty?: string;
  footer?: ReactNode;
}) {
  const hasLead = columns.some((column) => column.phone === "lead");
  return (
    <div className="@container overflow-hidden rounded-xl border bg-card">
      <Table className="max-md:block">
        <TableHeader
          className={
            hasLead && rows.length > 0 ? "max-md:block" : "max-md:hidden"
          }
        >
          <TableRow className="bg-muted/40 hover:bg-muted/40 max-md:block">
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(
                  ALIGN[column.align ?? "left"],
                  column.className,
                  // Only "select all" makes sense above the blocks.
                  column.phone === "lead"
                    ? "max-md:block max-md:h-auto max-md:w-auto max-md:p-1"
                    : "max-md:hidden",
                )}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="max-md:block">
          {rows.length === 0 ? (
            <TableRow className="max-md:block">
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center whitespace-normal text-muted-foreground max-md:flex max-md:items-center max-md:justify-center"
              >
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const more = detail?.(row);
              return (
                <Fragment key={rowKey(row)}>
                  <TableRow
                    className={cn(
                      "max-md:relative max-md:flex max-md:flex-wrap max-md:items-start max-md:gap-x-3 max-md:gap-y-0.5 max-md:py-3 max-md:pr-4",
                      // Ends the first line: title, value and action.
                      "max-md:after:order-4 max-md:after:basis-full max-md:after:content-['']",
                      hasLead ? "max-md:pl-12" : "max-md:pl-4",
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
                          "max-md:block max-md:w-auto max-md:p-0 max-md:whitespace-normal",
                          PHONE[column.phone ?? "labelled"],
                        )}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                  {more ? (
                    <TableRow className="bg-muted/20 hover:bg-muted/20 max-md:block">
                      <TableCell
                        colSpan={columns.length}
                        className="max-md:block max-md:px-4"
                      >
                        {/* Stays in view when a wide table is scrolled sideways. */}
                        <div className="md:sticky md:left-2 md:w-[calc(100cqw-1rem)]">
                          {more}
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })
          )}
        </TableBody>
      </Table>
      {footer ? (
        <div className="border-t bg-muted/20 px-4 py-3 text-sm">{footer}</div>
      ) : null}
    </div>
  );
}
