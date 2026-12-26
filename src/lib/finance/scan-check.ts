import {
  LOOK_AGAIN,
  provesItself,
  type ScanResult,
  type ScanState,
} from "@/lib/finance/scan";
import type { FinanceCatalogs } from "@/lib/finance/types";
import { formatDate, formatVND } from "@/lib/format";

/**
 * Compares two readings of the same photo, by two models (FR-F28). They rarely make the same
 * mistake, so a figure that one of them misread shows up as a difference for the manager.
 */

/** One receipt as a model described it, and as form defaults. */
export type Reading = { raw: unknown; state: ScanState };

type Read = { raw: unknown; data: ScanResult; sure: boolean };

const ONCE = "Mới đọc được một lần, chưa đối chiếu. Xem kỹ số tiền và ngày.";

const readOf = ({ raw, state }: Reading): Read | undefined =>
  state.ok ? { raw, data: state.data, sure: provesItself(raw) } : undefined;

const allRead = (readings: Reading[]) =>
  readings.map(readOf).filter((read) => read !== undefined);

/** Every receipt in its place, also one that could not be read. */
function toStates(
  readings: Reading[],
  change: (read: Read, index: number) => Read,
): ScanState[] {
  let index = 0;
  return readings.map((reading) => {
    const read = readOf(reading);
    return read
      ? { ok: true, data: change(read, index++).data }
      : reading.state;
  });
}

/** The date as read; a receipt without one gets today's, which was not read. */
const dateOf = ({ raw, data }: Read) => {
  const written = (raw as { document_date?: unknown }).document_date;
  return data.book ? data.book.date : written ? data.date : undefined;
};

/** Names of the lines whose quantity and price are not in the other reading. */
function otherLines(mine: Read, theirs: Read): string[] {
  const left = (theirs.data.items ?? []).map(
    (item) => `${item.quantity}|${item.unit_price}`,
  );
  return (mine.data.items ?? [])
    .filter((item) => {
      const at = left.indexOf(`${item.quantity}|${item.unit_price}`);
      if (at >= 0) left.splice(at, 1);
      return at < 0;
    })
    .map(({ name }) => `"${name}"`);
}

/** The better one of two readings of a receipt, with what they differ in. */
function agree(first: Read, second: Read, catalogs: FinanceCatalogs): Read {
  const [mine, theirs] =
    second.sure && !first.sure ? [second, first] : [first, second];
  const data = { ...mine.data };
  const notes: string[] = [];

  // Figures that prove themselves are right, whatever the other one says.
  if (!mine.sure) {
    if (data.amount !== theirs.data.amount) {
      const [a, b] = [data.amount, theirs.data.amount].map((amount) =>
        amount === undefined ? "không rõ" : formatVND(amount),
      );
      notes.push(
        `Hai lần đọc ra số tiền khác nhau: ${a} và ${b}. ${LOOK_AGAIN}`,
      );
    }
    const lines = otherLines(mine, theirs);
    if (lines.length > 0 && theirs.data.items) {
      const more = lines.length > 5 ? ` và ${lines.length - 5} dòng nữa` : "";
      notes.push(
        `Hai lần đọc ra số lượng hoặc giá khác nhau ở ${lines.slice(0, 5).join(", ")}${more}. ${LOOK_AGAIN}`,
      );
    }
  }

  const [date, other] = [dateOf(mine), dateOf(theirs)];
  if (date && other && date !== other) {
    notes.push(
      `Hai lần đọc ra ngày khác nhau: ${formatDate(date)} và ${formatDate(other)}. ${LOOK_AGAIN}`,
    );
  } else if (!date && other && !data.book) {
    data.date = other;
    notes.push(
      `Chỉ một trong hai lần đọc thấy ngày ${formatDate(other)}. ${LOOK_AGAIN}`,
    );
  }

  const methodOf = (id?: string) =>
    catalogs.paymentMethods.find((method) => method.id === id)?.name;
  const paid = methodOf(data.payment_method_id);
  const otherPaid = methodOf(theirs.data.payment_method_id);
  if (paid && otherPaid && paid !== otherPaid) {
    notes.push(
      `Hai lần đọc ra cách thanh toán khác nhau: ${paid} và ${otherPaid}. ${LOOK_AGAIN}`,
    );
  }
  return {
    ...mine,
    data: { ...data, warnings: [...new Set([...notes, ...data.warnings])] },
  };
}

const withNote = (read: Read, note: string): Read => ({
  ...read,
  data: { ...read.data, warnings: [note, ...read.data.warnings] },
});

/** The receipts of one file, from the reading of each model. */
export function compareReadings(
  first: Reading[],
  second: Reading[] | undefined,
  catalogs: FinanceCatalogs,
): ScanState[] {
  const mine = allRead(first);
  const theirs = allRead(second ?? []);

  // Read by one only: what does not prove itself is said to be unchecked.
  if (mine.length === 0 || theirs.length === 0) {
    return toStates(second && theirs.length > 0 ? second : first, (read) =>
      read.sure ? read : withNote(read, ONCE),
    );
  }

  if (mine.length !== theirs.length) {
    const sure = (read: Read[]) => read.every((one) => one.sure);
    const note = `Hai lần đọc thấy số hóa đơn trong ảnh khác nhau: ${mine.length} và ${theirs.length}. ${LOOK_AGAIN}`;
    return toStates(
      second && sure(theirs) && !sure(mine) ? second : first,
      (read, index) => (index === 0 ? withNote(read, note) : read),
    );
  }

  // The same receipts, perhaps in another order.
  const left = [...theirs];
  const pairs = mine.map(({ data: { document_number: number } }) => {
    const at = left.findIndex(({ data }) => data.document_number === number);
    return number && at >= 0 ? left.splice(at, 1)[0] : undefined;
  });
  return toStates(first, (read, index) =>
    agree(read, pairs[index] ?? left.shift()!, catalogs),
  );
}
