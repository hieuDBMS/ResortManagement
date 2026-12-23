import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { NavLink } from "@/components/manager/nav-link";

/** Link in the corner of a dashboard card to the screen with the details. */
export function CardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <NavLink
      href={href}
      className="-mr-1.5 flex items-center gap-0.5 rounded-md px-1.5 text-sm leading-tight text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:-my-3 pointer-coarse:min-h-11"
    >
      {children}
      <ChevronRight aria-hidden className="size-4" />
    </NavLink>
  );
}
