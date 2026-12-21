"use client";

import { FileSpreadsheet, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

import { NativeSelect } from "@/components/finance/fields";
import { Button } from "@/components/ui/button";
import { downloadFile } from "@/lib/finance/export-client";

/** Which warehouse the report is about; kept in the URL like the month. */
export function WarehouseSelect({
  warehouses,
  value,
}: {
  warehouses: Array<{ id: string; name: string }>;
  value: string;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  return (
    <NativeSelect
      aria-label="Kho"
      aria-busy={pending}
      className="sm:w-52"
      value={value}
      onChange={(event) => {
        const next = new URLSearchParams(params);
        if (event.target.value) next.set("warehouse", event.target.value);
        else next.delete("warehouse");
        startTransition(() => router.push(`/inventory/report?${next}`));
      }}
      placeholder="Tất cả kho"
      options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
    />
  );
}

export function ReportExport() {
  const params = useSearchParams();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(undefined);
          setError(
            await downloadFile(
              `/inventory/report/export?${params}`,
              "nhap-xuat-ton.xlsx",
            ),
          );
          setPending(false);
        }}
      >
        {pending ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <FileSpreadsheet aria-hidden />
        )}
        Xuất Excel
      </Button>
      {error ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </>
  );
}
