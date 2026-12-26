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

/** What the server says to a picture that was sent. */
export type KeepAnswer =
  | { ok: true; problem?: undefined }
  | {
      ok?: undefined;
      /**
       * `later`: sending it again can help. `refused`: it never will. `missing`: it did
       * not arrive on Drive, so it can still go through our server.
       */
      problem: "later" | "refused" | "missing";
      message: string;
    };

/** Which picture a phone speaks of, and the records that it belongs to. */
export type PictureRequest = {
  id: string;
  owner: ReceiptOwner;
  records: string[];
};

/** POST /finance/receipts/start: a place on Drive for a picture. */
export type StartRequest = PictureRequest & {
  type: string;
  size: number;
  /** It was tried before, so it can be there already. */
  again: boolean;
};
/** `upload` is where the browser puts it; otherwise there is nothing left to do. */
export type StartAnswer =
  | (KeepAnswer & { upload?: undefined })
  | { ok?: undefined; problem?: undefined; upload: string };

/** POST /finance/receipts/done: Google has it, under this id if the answer arrived. */
export type DoneRequest = PictureRequest & { file?: string; again: boolean };

/** The pictures of the records in a list, and whether more can be kept. */
export type PictureBook = {
  /** The owner has connected Google Drive. */
  ready: boolean;
  byRecord: Photos;
};

export const NO_PICTURES: PictureBook = { ready: false, byRecord: {} };
