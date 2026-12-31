import "server-only";

import type { DocumentCatalogs } from "@/components/inventory/document-editor";
import { driveReady } from "@/lib/drive/drive";
import { getCatalogs, getDepartments, getToday } from "@/lib/finance/data";
import type { Loaded } from "@/lib/finance/queries";
import {
  getInventoryCatalogs,
  getStock,
  getSuppliers,
} from "@/lib/inventory/data";

/** Everything a screen needs that can open the form of a stock document. */
export async function getDocumentCatalogs(): Promise<Loaded<DocumentCatalogs>> {
  const [stock, lists, suppliers, finance, departments, today] =
    await Promise.all([
      getStock(),
      getInventoryCatalogs(),
      getSuppliers(),
      // The stock is bought with the money of the resort (FR-F29).
      getCatalogs("resort"),
      getDepartments(),
      getToday(),
    ]);
  const error =
    stock.error ??
    lists.error ??
    suppliers.error ??
    finance.error ??
    departments.error;
  if (error !== null) return { data: null, error };
  return {
    data: {
      stock: stock.data!,
      ...lists.data!,
      suppliers: suppliers.data!,
      finance: finance.data!,
      departments: departments.data!,
      today,
      keepsPictures: driveReady(),
    },
    error: null,
  };
}
