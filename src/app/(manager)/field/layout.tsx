import { InBook } from "@/components/finance/book";
import { BookBar } from "@/components/finance/book-bar";

/** The money of the rice fields: three screens behind one item of the menu (FR-F29). */
export default function FieldLayout({ children }: LayoutProps<"/field">) {
  return (
    <InBook book="field">
      <BookBar />
      {children}
    </InBook>
  );
}
