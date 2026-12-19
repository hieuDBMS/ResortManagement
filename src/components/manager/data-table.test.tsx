import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DataTable } from "@/components/manager/data-table";

afterEach(cleanup);

describe("DataTable", () => {
  it("stays a table, and labels on a phone what has no place of its own", () => {
    render(
      <DataTable
        rows={[{ id: "1", name: "Khăn tắm", min: 40 }]}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            header: "Mặt hàng",
            phone: "title",
            cell: (row) => row.name,
          },
          { key: "min", header: "Tối thiểu", cell: (row) => row.min },
        ]}
      />,
    );
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    expect(screen.getByRole("cell", { name: "40" })).toHaveAttribute(
      "data-label",
      "Tối thiểu",
    );
  });
});
