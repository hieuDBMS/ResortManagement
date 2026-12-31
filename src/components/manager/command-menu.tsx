"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  CornerDownLeft,
  FileSpreadsheet,
  Fish,
  Loader2,
  PackagePlus,
  Search,
  ShoppingCart,
  Sprout,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
} from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UserRole } from "@/lib/domain";
import { BOOK_ORDER, BOOKS } from "@/lib/finance/books";
import { MANAGER_NAV } from "@/lib/navigation";
import { dialogOpen } from "@/lib/open-dialog";
import { can } from "@/lib/permissions";
import { matchesSearch } from "@/lib/search";
import { cn } from "@/lib/utils";

export type Command = {
  title: string;
  /** Other words that people look for it by. */
  words?: string;
  /** Shown at the right, and searched too. */
  group: string;
  href: string;
  icon: LucideIcon;
  /** Who may do it; everybody when left out. */
  allowed?: (role: UserRole) => boolean;
};

const managers = (role: UserRole) => role === "manager";

const SHORTCUTS: Command[] = [
  ...BOOK_ORDER.flatMap((book): Command[] => {
    const { name, area, incomes, expenses } = BOOKS[book];
    return [
      {
        words: area,
        title: `Ghi khoản thu ${name.toLowerCase()}`,
        group: "Thao tác",
        href: `${incomes.href}?new=1`,
        icon: ArrowDownLeft,
        allowed: managers,
      },
      {
        words: area,
        title: `Ghi khoản chi ${name.toLowerCase()}`,
        group: "Thao tác",
        href: `${expenses.href}?new=1`,
        icon: ArrowUpRight,
        allowed: managers,
      },
    ];
  }),
  {
    title: "Thêm, sửa nguồn thu",
    group: "Thao tác",
    href: "/finance/incomes?new=source",
    icon: Sprout,
    allowed: managers,
  },
  {
    title: "Nhập khoản chi từ Excel",
    group: "Thao tác",
    href: "/finance/expenses?new=excel",
    icon: FileSpreadsheet,
    allowed: managers,
  },
  {
    title: "Cân cá: đợt mới",
    group: "Thao tác",
    href: "/fish?new=1",
    icon: Fish,
    allowed: managers,
  },
  {
    title: "Nuôi cá: thêm ao",
    group: "Thao tác",
    href: "/fish/ponds?new=1",
    icon: Waves,
    allowed: managers,
  },
  {
    title: "Lập phiếu nhập kho",
    group: "Thao tác",
    href: "/inventory/documents?new=receipt",
    icon: PackagePlus,
    allowed: managers,
  },
  {
    title: "Tạo đề xuất mua hàng",
    group: "Thao tác",
    href: "/purchasing?new=1",
    icon: ShoppingCart,
    allowed: (role) => can(role, "requestPurchases"),
  },
  {
    title: "Sổ thu chi theo ngày",
    group: "Báo cáo",
    href: "/finance/reports?view=ngay",
    icon: CalendarDays,
  },
  {
    title: "Phân tích thu chi",
    group: "Báo cáo",
    href: "/finance/reports?view=phan-tich",
    icon: ChartNoAxesCombined,
  },
];

const SCREENS: Command[] = MANAGER_NAV.flatMap((group) =>
  group.items.map(({ title, words, href, icon }) => ({
    title,
    words,
    href,
    icon,
    group: group.title,
  })),
);

/** What matches, in a fixed order: things to do first, then the screens of the menu. */
export function findCommands(query: string, role: UserRole): Command[] {
  return [...SHORTCUTS, ...SCREENS].filter(
    ({ title, words = "", group, allowed }) =>
      (allowed?.(role) ?? true) &&
      matchesSearch(`${title} ${words} ${group}`, query),
  );
}

/**
 * Jumps to any screen from the keyboard (FR-M09): Ctrl K or ⌘ K, a few letters without
 * accents, Enter. A phone has the board of screens under "Menu" instead.
 */
export function CommandMenu({ role }: { role: UserRole }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key.toLowerCase() !== "k") return;
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.altKey || event.shiftKey) return;
      event.preventDefault();
      // Not over a form that is being filled in.
      if (dialogOpen('[role="dialog"]:not([data-command-menu])')) {
        return;
      }
      setOpen((shown) => !shown);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <CommandButton onClick={() => setOpen(true)} />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-command-menu
          showCloseButton={false}
          className="gap-0 overflow-hidden p-0 sm:top-[14vh] sm:max-w-xl sm:translate-y-0 sm:p-0"
        >
          <DialogTitle className="sr-only">Tìm nhanh</DialogTitle>
          <DialogDescription className="sr-only">
            Gõ tên màn hình hoặc thao tác, rồi nhấn Enter để mở.
          </DialogDescription>
          <CommandList role={role} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Looks like a search box; the box itself opens in the middle of the screen. */
export function CommandButton({ onClick }: { onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      aria-keyshortcuts="Control+K Meta+K"
      className="flex h-9 w-72 items-center gap-2 rounded-full border border-(--panel-line) bg-(--panel-tint) px-3.5 text-sm text-muted-foreground shadow-card transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring max-lg:hidden pointer-coarse:h-10"
    >
      <Search aria-hidden className="size-4" />
      <span className="flex-1 text-left">Tìm màn hình, thao tác</span>
      <kbd className="rounded-md border px-1.5 py-0.5 font-sans text-[0.6875rem] leading-none">
        Ctrl K
      </kbd>
    </button>
  );
}

function CommandList({ role, onDone }: { role: UserRole; onDone: () => void }) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [opening, setOpening] = useState<string>();
  const [pending, startTransition] = useTransition();
  const list = useRef<HTMLUListElement>(null);

  const found = findCommands(query, role);
  const current = Math.min(active, found.length - 1);

  // Stays with its spinner until the new screen is there (NFR-10).
  const started = useRef(false);
  useEffect(() => {
    if (pending) started.current = true;
    else if (started.current) onDone();
  }, [pending, onDone]);

  function go(command: Command) {
    setOpening(command.href);
    startTransition(() => router.push(command.href));
  }

  function move(to: number) {
    const next = (to + found.length) % found.length;
    setActive(next);
    list.current?.children[next]?.scrollIntoView?.({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (found.length === 0) return;
    if (event.key === "ArrowDown") move(current + 1);
    else if (event.key === "ArrowUp") move(current - 1);
    else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      go(found[current]);
    } else return;
    event.preventDefault();
  }

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4">
        <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-activedescendant={
            found.length > 0 ? `${id}-${current}` : undefined
          }
          aria-label="Tìm màn hình hoặc thao tác"
          placeholder="Tìm màn hình hoặc thao tác, không cần gõ dấu"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-13 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>
      {found.length > 0 ? (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label="Kết quả"
          className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain p-2"
        >
          {found.map((command, index) => (
            <li
              key={command.href}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === current}
              onMouseMove={() => setActive(index)}
              onClick={() => go(command)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                index === current && "bg-accent text-accent-foreground",
              )}
            >
              {pending && opening === command.href ? (
                <Loader2
                  aria-hidden
                  className="size-4.5 shrink-0 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <command.icon
                  aria-hidden
                  className="size-4.5 shrink-0 text-primary"
                />
              )}
              <span className="flex-1 truncate font-medium">
                {command.title}
              </span>
              <span className="text-xs text-muted-foreground">
                {command.group}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">
          Không có màn hình nào tên như vậy.
        </p>
      )}
      <p className="flex items-center gap-1.5 border-t bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <CornerDownLeft aria-hidden className="size-3.5" />
        Enter để mở, mũi tên lên xuống để chọn, Esc để đóng
      </p>
    </>
  );
}
