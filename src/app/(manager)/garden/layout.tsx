import { InBook } from "@/components/finance/book";
import { BookBar } from "@/components/finance/book-bar";

/** The money of the garden and the fields: three screens behind one item of the menu (FR-F29). */
export default function GardenLayout({ children }: LayoutProps<"/garden">) {
  return (
    <InBook book="garden">
      <BookBar />
      {children}
    </InBook>
  );
}
