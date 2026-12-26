/** A picture (or PDF) of a bill, kept on the Google Drive of the resort (FR-F26, ADR 0026). */
export type Receipt = { id: string; name: string; mime_type: string };

/** What a picture belongs to: an income, an expense or a stock document. */
export type ReceiptOwner = "income" | "expense" | "document";

/** The pictures of each record, by its id. */
export type Photos = Record<string, Receipt[]>;

/** The page with the pictures of one record; its links in Excel files open it. */
export const billPath = (id: string) => `/finance/bill/${id}`;
/** One picture itself. */
export const receiptPath = (id: string) => `/finance/receipts/${id}`;

/** What the server says to a picture that was sent (POST /finance/receipts). */
export type KeepAnswer =
  | { ok: true; problem?: undefined }
  | {
      ok?: undefined;
      /** `later`: sending it again can help. `refused`: it never will. */
      problem: "later" | "refused";
      message: string;
    };

/** The pictures of the records in a list, and whether more can be kept. */
export type PictureBook = {
  /** The owner has connected Google Drive. */
  ready: boolean;
  byRecord: Photos;
};

export const NO_PICTURES: PictureBook = { ready: false, byRecord: {} };
