"use client";

import { FileSpreadsheet, Sparkles } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { readPasted, sheetText, type PastedLine } from "@/lib/purchasing/paste";

const MAX_BYTES = 5 * 1024 * 1024;

/**
 * One box for links, a list out of a message or cells from Excel (FR-P02). What
 * is found goes to the list below, where it can be corrected.
 */
export function QuickFill({
  onLines,
}: {
  /** Returns what was done with the lines, in words. */
  onLines: (lines: PastedLine[]) => string;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ message: string; failed?: boolean }>();
  const file = useRef<HTMLInputElement>(null);
  const fail = (message: string) => setResult({ message, failed: true });

  function take(from: string) {
    const lines = readPasted(from);
    if (lines.length === 0) {
      fail("Chưa thấy món nào. Ghi mỗi món một dòng, hoặc dán link.");
      return;
    }
    setResult({ message: onLines(lines) });
    setText("");
  }

  async function readFile(picked: File) {
    if (!/\.xlsx$/i.test(picked.name)) {
      fail("Chỉ nhận file Excel .xlsx. File .xls cũ hãy lưu lại thành .xlsx.");
      return;
    }
    if (picked.size > MAX_BYTES) {
      fail("File quá lớn (tối đa 5 MB).");
      return;
    }
    try {
      const { readSheet } = await import("read-excel-file/browser");
      take(sheetText(await readSheet(picked)));
    } catch {
      fail("Không đọc được file này.");
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-muted/40 p-3 sm:p-4">
      <div className="space-y-1.5">
        <Label htmlFor="quick-fill" className="font-semibold">
          Dán link hoặc danh sách cần mua
        </Label>
        <p id="quick-fill-hint" className="text-xs text-muted-foreground">
          Mỗi món một dòng: link sản phẩm, tin nhắn, hoặc bảng copy từ Excel.
        </p>
      </div>
      <Textarea
        id="quick-fill"
        aria-describedby="quick-fill-hint"
        className="max-h-60 min-h-28 bg-background wrap-anywhere"
        placeholder={
          "https://shopee.vn/...\n10 khăn tắm 70x140 - 85k\nNước rửa chén 5 chai"
        }
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setResult(undefined);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="max-sm:flex-1"
          disabled={!text.trim()}
          onClick={() => take(text)}
        >
          <Sparkles aria-hidden />
          Điền tự động
        </Button>
        <Button
          type="button"
          variant="outline"
          className="max-sm:flex-1"
          onClick={() => file.current?.click()}
        >
          <FileSpreadsheet aria-hidden />
          Chọn file Excel
        </Button>
        <input
          ref={file}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          aria-label="Chọn file Excel"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            event.target.value = ""; // the corrected file has the same name
            if (picked) void readFile(picked);
          }}
        />
      </div>
      {result ? (
        <p
          role={result.failed ? "alert" : "status"}
          className={
            result.failed
              ? "text-sm text-destructive"
              : "text-sm text-muted-foreground"
          }
        >
          {result.message}
        </p>
      ) : null}
    </section>
  );
}
