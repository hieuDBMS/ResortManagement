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

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Right-align numbers and money so the digits line up. */
  align?: "left" | "right" | "center";
  className?: string;
};

const ALIGN = {
  left: "text-left",
  right: "text-right tabular-nums",
  center: "text-center",
};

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
  return (
    <div className="@container overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            {columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(ALIGN[column.align ?? "left"], column.className)}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const more = detail?.(row);
              return (
                <Fragment key={rowKey(row)}>
                  <TableRow>
                    {columns.map((column) => (
                      <TableCell
                        key={column.key}
                        className={cn(
                          ALIGN[column.align ?? "left"],
                          column.className,
                        )}
                      >
                        {column.cell(row)}
                      </TableCell>
                    ))}
                  </TableRow>
                  {more ? (
                    <TableRow className="bg-muted/20 hover:bg-muted/20">
                      <TableCell colSpan={columns.length}>
                        {/* Stays in view when a wide table is scrolled sideways. */}
                        <div className="sticky left-2 w-[calc(100cqw-1rem)]">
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
