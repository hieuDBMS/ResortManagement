import { InBook } from "@/components/finance/book";

/** Every form and link under /fish belongs to the book of the fish ponds (FR-F29). */
export default function FishLayout({ children }: LayoutProps<"/fish">) {
  return <InBook book="fish">{children}</InBook>;
}
