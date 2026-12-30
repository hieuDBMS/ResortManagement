import { BOOKS, exportPath, type FinanceBook } from "@/lib/finance/books";

/** How long the server may take for the file of a whole year. */
const LIMIT_MS = 60_000;

/**
 * Downloads the Excel report of a book for a query string of the report screen. Returns
 * what went wrong in words, or undefined. A plain link would show the
 * server's error as a page, or save it as a broken file.
 */
export const downloadReport = (book: FinanceBook, query: string) =>
  downloadFile(`${exportPath(book)}?${query}`, `${BOOKS[book].file}.xlsx`);

/** Downloads an Excel file; `fallback` is its name if the server gives none. */
export async function downloadFile(
  url: string,
  fallback: string,
): Promise<string | undefined> {
  if (!navigator.onLine) return "Đang mất mạng. Hãy thử lại khi có mạng.";
  let response: Response;
  let file: Blob;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(LIMIT_MS),
    });
    file = await response.blob();
  } catch {
    return "Máy chủ chưa trả lời. Kiểm tra mạng rồi thử lại.";
  }
  if (response.status === 503) {
    return (await file.text()) || "Không tạo được tệp. Hãy thử lại.";
  }
  if (!response.ok) return "Không tạo được tệp. Hãy thử lại.";
  // Signed out meanwhile: the answer is the sign-in page.
  if (!response.headers.get("Content-Type")?.includes("spreadsheetml")) {
    return "Phiên đăng nhập đã hết. Tải lại trang rồi đăng nhập.";
  }

  const name = response.headers
    .get("Content-Disposition")
    ?.match(/filename="([^"]+)"/)?.[1];
  const blobUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = name ?? fallback;
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads the file after the click.
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  return undefined;
}
