import type { Database } from "@/types/database";

/**
 * The money books (FR-F29, ADR 0033): every area of the place is a business of its own, with
 * its own incomes, expenses and result. All have the same screens, and no figure ever adds up
 * two of them: every read names its book, and the database refuses a record between them.
 */
export type FinanceBook = Database["public"]["Enums"]["finance_book"];

export type BookScreen = {
  href: string;
  title: string;
  description: string;
};

type BookInfo = {
  /** What people call the area: one word or two, for a switch on a small phone. */
  name: string;
  /** The same where there is room to say what is in it. */
  area: string;
  report: BookScreen;
  incomes: BookScreen;
  expenses: BookScreen;
  /** Title of the report of a day or a week on paper: "Báo cáo resort ngày 23/12/2026" (FR-D12). */
  paper: string;
  /** Name of the Excel file, before its period. */
  file: string;
  /** False where every expense is of the same department, so that nobody is asked for it. */
  departments: boolean;
  /**
   * What its figures are divided into (FR-D14). "departments": each with a profit or loss of its
   * own. "items": one business with one result, by where its money came from and went to. Null: not at all.
   */
  divided: "departments" | "items" | null;
  /** Its people are on the timesheet, so their pay is one of its costs (FR-H11). */
  staff: boolean;
  /** Its report sets what came in against that pay (FR-D17). */
  target: boolean;
  /** Money lies in funds with a balance. Only the resort has some (FR-F30). */
  funds: boolean;
  /** The goods in the stock belong to its report. */
  stock: boolean;
  /** What an expense is asked for: the fund it came from, or who pays it. */
  payer: { label: string; short: string; change: string };
  /** Examples in the forms. */
  examples: {
    sources: string;
    income: string;
    expense: string;
    /** One thing that is bought. */
    bought: string;
  };
};

/** An area without funds: it sells and spends, and the boss pays back what it spent. */
const FARM = {
  target: false,
  funds: false,
  stock: false,
  payer: { label: "Ai trả", short: "Ai trả", change: "Đổi người trả" },
};
const APART = "Sổ riêng, không cộng chung với khu nào khác.";
const COUNTED = "Chỉ khoản “Đã chi” mới tính vào tổng chi.";

export const BOOKS: Record<FinanceBook, BookInfo> = {
  resort: {
    name: "Resort",
    area: "Nhà hàng, phòng nghỉ",
    report: {
      href: "/finance/reports",
      title: "Thu chi resort",
      description: `Nhà hàng, phòng nghỉ và mọi dịch vụ khác. ${APART}`,
    },
    incomes: {
      href: "/finance/incomes",
      title: "Khoản thu resort",
      description:
        "Tiền phòng, nhà hàng và các nguồn khác của resort. Khoản đã xóa không khôi phục được.",
    },
    expenses: {
      href: "/finance/expenses",
      title: "Khoản chi resort",
      description:
        "Chỉ khoản “Đã chi” mới trừ vào quỹ và tính vào tổng chi. Khoản đã xóa không khôi phục được.",
    },
    paper: "Báo cáo resort",
    file: "bao-cao-resort",
    departments: true,
    divided: "items",
    staff: true,
    target: true,
    funds: true,
    stock: true,
    payer: { label: "Chi từ quỹ", short: "Quỹ", change: "Đổi quỹ" },
    examples: {
      sources: "Tiền phòng, nhà hàng, quầy bar, tour...",
      income: "Ví dụ: Doanh thu nhà hàng ca sáng",
      expense: "Ví dụ: Hải sản cho BBQ cuối tuần",
      bought: "Mực",
    },
  },
  fish: {
    ...FARM,
    name: "Tôm, cá",
    area: "Ao tôm, cá",
    report: {
      href: "/fish/money",
      title: "Thu chi tôm, cá",
      description: `Khu ao nuôi tôm, cá. ${APART}`,
    },
    incomes: {
      href: "/fish/money/incomes",
      title: "Khoản thu tôm, cá",
      description:
        "Tiền bán tôm, cá. Tiền của một đợt cân thì bấm “Ghi khoản thu” trong đợt đó để có sẵn số kg và giá.",
    },
    expenses: {
      href: "/fish/money/expenses",
      title: "Khoản chi tôm, cá",
      description: `Con giống, thức ăn, thuốc, công kéo lưới... ${COUNTED}`,
    },
    paper: "Báo cáo tôm, cá",
    file: "bao-cao-tom-ca",
    departments: false,
    divided: null,
    staff: true,
    examples: {
      sources: "Tiền bán tôm, cá của một đợt, hoặc bán lẻ.",
      income: "Ví dụ: Bán cá rô phi cho thương lái",
      expense: "Ví dụ: Thức ăn cá, 20 bao",
      bought: "Thức ăn cá",
    },
  },
  garden: {
    ...FARM,
    name: "Vườn",
    area: "Vườn",
    report: {
      href: "/garden",
      title: "Thu chi vườn",
      description: `Vườn rau, cây trái. ${APART}`,
    },
    incomes: {
      href: "/garden/incomes",
      title: "Khoản thu vườn",
      description: "Tiền bán rau, trái cây.",
    },
    expenses: {
      href: "/garden/expenses",
      title: "Khoản chi vườn",
      description: `Cây giống, phân bón, thuốc, công làm... ${COUNTED}`,
    },
    paper: "Báo cáo vườn",
    file: "bao-cao-vuon",
    departments: false,
    divided: null,
    staff: true,
    examples: {
      sources: "Tiền bán rau, trái cây.",
      income: "Ví dụ: Bán 100 kg xoài",
      expense: "Ví dụ: Phân bò, 20 bao",
      bought: "Phân bò",
    },
  },
  field: {
    ...FARM,
    name: "Ruộng",
    area: "Ruộng",
    report: {
      href: "/field",
      title: "Thu chi ruộng",
      description: `Ruộng lúa. ${APART}`,
    },
    incomes: {
      href: "/field/incomes",
      title: "Khoản thu ruộng",
      description: "Tiền bán lúa.",
    },
    expenses: {
      href: "/field/expenses",
      title: "Khoản chi ruộng",
      description: `Lúa giống, phân, thuốc, công làm, máy cày, máy gặt... ${COUNTED}`,
    },
    paper: "Báo cáo ruộng",
    file: "bao-cao-ruong",
    departments: false,
    divided: null,
    staff: false,
    examples: {
      sources: "Tiền bán lúa.",
      income: "Ví dụ: Bán 2 tấn lúa cho thương lái",
      expense: "Ví dụ: Lúa giống, 5 bao",
      bought: "Lúa giống",
    },
  },
  poultry: {
    ...FARM,
    name: "Gà vịt",
    area: "Nuôi gà, nuôi vịt",
    report: {
      href: "/poultry",
      title: "Thu chi gà vịt",
      description: `Nuôi gà và nuôi vịt. ${APART}`,
    },
    incomes: {
      href: "/poultry/incomes",
      title: "Khoản thu gà vịt",
      description: "Tiền bán gà, vịt, trứng.",
    },
    expenses: {
      href: "/poultry/expenses",
      title: "Khoản chi gà vịt",
      description: `Con giống, thức ăn, thuốc, chuồng trại... ${COUNTED}`,
    },
    paper: "Báo cáo gà vịt",
    file: "bao-cao-ga-vit",
    departments: true,
    divided: "departments",
    staff: false,
    examples: {
      sources: "Tiền bán gà, vịt, trứng.",
      income: "Ví dụ: Bán 50 con vịt",
      expense: "Ví dụ: Cám gà, 5 bao",
      bought: "Cám gà",
    },
  },
};

/** In the order of every list and switch. */
export const BOOK_ORDER: FinanceBook[] = [
  "resort",
  "fish",
  "garden",
  "field",
  "poultry",
];

/** The departments to choose from, under the area that each is a part of (FR-M12). */
export const departmentOptions = (
  departments: Array<{ id: string; name: string; book: FinanceBook }>,
) =>
  BOOK_ORDER.flatMap((book) =>
    departments
      .filter((department) => department.book === book)
      .map(({ id, name }) => ({
        value: id,
        label: name,
        group: BOOKS[book].name,
      })),
  );

/** One record for every book, such as the days of each on the overview. */
export type ByBook<T> = Record<FinanceBook, T>;

/** What a browser sent as the name of a book: the resort's when it says nothing else. */
export const bookOf = (asked: unknown): FinanceBook =>
  BOOK_ORDER.find((book) => book === asked) ?? "resort";

/** The expenses of a month, of one department where the book has several, or of one kind. */
export const expensesPath = (
  book: FinanceBook,
  month: string,
  { department, category }: { department?: string; category?: string } = {},
) =>
  `${BOOKS[book].expenses.href}?month=${month}${
    department && BOOKS[book].departments
      ? `&department=${encodeURIComponent(department)}`
      : ""
  }${category ? `&category=${encodeURIComponent(category)}` : ""}`;

/** The report of a day or a week on paper, and the Excel file, of a book. */
export const paperPath = (book: FinanceBook) =>
  `${BOOKS[book].report.href}/sheet`;
export const exportPath = (book: FinanceBook) =>
  `${BOOKS[book].report.href}/export`;
