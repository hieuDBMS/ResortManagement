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
      className="text-sm underline-offset-4 hover:underline pointer-coarse:-my-3 pointer-coarse:flex pointer-coarse:min-h-11 pointer-coarse:items-center pointer-coarse:pl-2 pointer-coarse:underline"
    >
      {children}
    </NavLink>
  );
}
