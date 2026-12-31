import { BookBar } from "@/components/finance/book-bar";

/** The money of the fish ponds: three screens behind one item of the menu (FR-F29). */
export default function FishMoneyLayout({
  children,
}: LayoutProps<"/fish/money">) {
  return (
    <>
      <BookBar />
      {children}
    </>
  );
}
