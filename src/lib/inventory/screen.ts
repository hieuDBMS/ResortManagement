import "server-only";

import type { DocumentCatalogs } from "@/components/inventory/document-editor";
import { driveReady } from "@/lib/drive/drive";
import { getCatalogs, getToday } from "@/lib/finance/data";
import type { Loaded } from "@/lib/finance/queries";
import {
  getInventoryCatalogs,
  getStock,
  getSuppliers,
} from "@/lib/inventory/data";

/** Everything a screen needs that can open the form of a stock document. */
export async function getDocumentCatalogs(): Promise<Loaded<DocumentCatalogs>> {
  const [stock, lists, suppliers, finance, today] = await Promise.all([
    getStock(),
    getInventoryCatalogs(),
    getSuppliers(),
    getCatalogs("resort"),
    getToday(),
  ]);
  const error = stock.error ?? lists.error ?? suppliers.error ?? finance.error;
  if (error !== null) return { data: null, error };
  return {
    data: {
      stock: stock.data!,
      ...lists.data!,
      suppliers: suppliers.data!,
      finance: finance.data!,
      today,
      keepsPictures: driveReady(),
    },
    error: null,
  };
}
