import { InBook } from "@/components/finance/book";
import { BookBar } from "@/components/finance/book-bar";

/** The money of the chickens and the ducks: three screens behind one item of the menu (FR-F29). */
export default function PoultryLayout({ children }: LayoutProps<"/poultry">) {
  return (
    <InBook book="poultry">
      <BookBar />
      {children}
    </InBook>
  );
}
