import type { Database } from "@/types/database";

/**
 * The money books (FR-F29, ADR 0029): the resort's, and the one of the fish ponds, which is
 * a business of its own. Both have the same screens, and no figure ever adds up the two:
 * every read names its book, and the database refuses a record between them.
 */
export type FinanceBook = Database["public"]["Enums"]["finance_book"];

export type BookScreen = {
  href: string;
  title: string;
  description: string;
};

type BookInfo = {
  report: BookScreen;
  incomes: BookScreen;
  expenses: BookScreen;
  /** Title of the report of a day or a week on paper: "Báo cáo ngày 23/12/2026" (FR-D12). */
  paper: string;
  /** Name of the Excel file, before its period. */
  file: string;
  /**
   * False where every expense is of the same department: nothing is compared between them,
   * and neither the payroll nor an Excel file with a sheet for each (FR-E08) belongs there.
   */
  departments: boolean;
  /** Money lies in funds with a balance. Only the resort has some (FR-F30). */
  funds: boolean;
  /** The goods in the stock belong to its report. */
  stock: boolean;
  /** What an expense is asked for: the fund it came from, or who pays it. */
  payer: { label: string; short: string; change: string };
  /** Examples in the forms. */
  examples: { sources: string; income: string; expense: string };
};

export const BOOKS: Record<FinanceBook, BookInfo> = {
  resort: {
    report: {
      href: "/finance/reports",
      title: "Báo cáo thu chi",
      description:
        "Tính từ các khoản thu và các khoản đã chi. Không gồm thu chi cá.",
    },
    incomes: {
      href: "/finance/incomes",
      title: "Khoản thu",
      description:
        "Mọi khoản tiền vào của khu nghỉ: tiền phòng, nhà hàng và các nguồn khác. Khoản đã xóa không khôi phục được.",
    },
    expenses: {
      href: "/finance/expenses",
      title: "Khoản chi",
      description:
        "Chỉ khoản “Đã chi” mới trừ vào quỹ và tính vào tổng chi. Khoản đã xóa không khôi phục được.",
    },
    paper: "Báo cáo",
    file: "bao-cao-thu-chi",
    departments: true,
    funds: true,
    stock: true,
    payer: { label: "Chi từ quỹ", short: "Quỹ", change: "Đổi quỹ" },
    examples: {
      sources: "Tiền phòng, nhà hàng, bán lúa, bán tôm...",
      income: "Ví dụ: Doanh thu nhà hàng ca sáng",
      expense: "Ví dụ: Hải sản cho BBQ cuối tuần",
    },
  },
  fish: {
    report: {
      href: "/fish/money",
      title: "Thu chi cá",
      description:
        "Sổ riêng của ao cá, không cộng vào thu chi của khu nghỉ và nhà hàng.",
    },
    incomes: {
      href: "/fish/money/incomes",
      title: "Khoản thu cá",
      description:
        "Tiền bán cá. Tiền của một đợt cân thì bấm “Ghi khoản thu” trong đợt đó để có sẵn số kg và giá.",
    },
    expenses: {
      href: "/fish/money/expenses",
      title: "Khoản chi cá",
      description:
        "Cá giống, thức ăn, thuốc, công kéo cá... Chỉ khoản “Đã chi” mới tính vào tổng chi.",
    },
    paper: "Báo cáo thu chi cá",
    file: "bao-cao-thu-chi-ca",
    departments: false,
    funds: false,
    stock: false,
    payer: { label: "Ai trả", short: "Ai trả", change: "Đổi người trả" },
    examples: {
      sources: "Tiền bán cá của một đợt, hoặc bán lẻ.",
      income: "Ví dụ: Bán cá rô phi cho thương lái",
      expense: "Ví dụ: Thức ăn cá, 20 bao",
    },
  },
};

/** The expenses of a month, of one department where the book has several. */
export const expensesPath = (
  book: FinanceBook,
  month: string,
  department?: string,
) =>
  `${BOOKS[book].expenses.href}?month=${month}${
    department && BOOKS[book].departments
      ? `&department=${encodeURIComponent(department)}`
      : ""
  }`;

/** The report of a day or a week on paper, and the Excel file, of a book. */
export const paperPath = (book: FinanceBook) =>
  `${BOOKS[book].report.href}/sheet`;
export const exportPath = (book: FinanceBook) =>
  `${BOOKS[book].report.href}/export`;
