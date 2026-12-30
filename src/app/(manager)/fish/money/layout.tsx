import { BookTabs } from "@/components/finance/book-tabs";

/** The money of the fish ponds: three screens behind one item of the menu (FR-F29). */
export default function FishMoneyLayout({
  children,
}: LayoutProps<"/fish/money">) {
  return (
    <>
      <BookTabs />
      {children}
    </>
  );
}
