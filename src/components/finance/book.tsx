"use client";

import { createContext, use, type ReactNode } from "react";

import type { FinanceBook } from "@/lib/finance/books";

const BookContext = createContext<FinanceBook>("resort");

/** The money book that a form, a list or a report belongs to (FR-F29). */
export const useBook = () => use(BookContext);

/** Around the screens of a book other than the resort's. */
export const InBook = ({
  book,
  children,
}: {
  book: FinanceBook;
  children: ReactNode;
}) => <BookContext value={book}>{children}</BookContext>;
