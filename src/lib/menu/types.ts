import type { Labelled } from "@/lib/domain";
import type { MenuOptionGroup } from "@/lib/menu/options";
import type { Database } from "@/types/database";

/** {"vi": "Phở bò", "en": "Beef pho", ...}: Vietnamese always, the rest may be missing. */
export type MenuText = Partial<Record<string, string>>;

/** Marks on a dish, shown to guests with a word, never an icon alone. */
export const MENU_TAGS = [
  "signature",
  "spicy",
  "vegetarian",
  "vegan",
  "seafood",
  "nuts",
] as const;
export type MenuTag = (typeof MENU_TAGS)[number];

export const TAG_LABEL: Record<MenuTag, string> = {
  signature: "Bếp trưởng gợi ý",
  spicy: "Cay",
  vegetarian: "Chay",
  vegan: "Thuần chay",
  seafood: "Hải sản",
  nuts: "Có đậu phộng, hạt",
};

/**
 * The requests of the first menu, the same for every dish. Since FR-Q16 a dish has its
 * own choices (options.ts); these are only read, from orders and carts made before.
 * Keep in step with place_menu_order().
 */
export const LINE_OPTIONS = [
  "not_spicy",
  "less_spicy",
  "no_onion",
  "no_coriander",
  "less_sugar",
  "no_ice",
] as const;
export type LineOption = (typeof LINE_OPTIONS)[number];

export const OPTION_LABEL: Record<LineOption, string> = {
  not_spicy: "Không cay",
  less_spicy: "Ít cay",
  no_onion: "Không hành",
  no_coriander: "Không ngò",
  less_sugar: "Ít đường",
  no_ice: "Không đá",
};

export type MenuCategory = {
  id: string;
  name: MenuText;
  sort_order: number;
  is_active: boolean;
};

export type MenuItem = {
  id: string;
  category_id: string;
  name: MenuText;
  description: MenuText;
  price: number;
  image_path: string | null;
  tags: MenuTag[];
  /** The dish's own choices (FR-Q16). */
  options: MenuOptionGroup[];
  is_available: boolean;
  is_active: boolean;
  sort_order: number;
  updated_at: string;
};

/** What whoever writes down an income needs of a dish (FR-F25). */
export type Dish = { name: string; price: number };

/** What a guest sees: active categories and dishes, in their order. */
export type PublicMenu = { categories: MenuCategory[]; items: MenuItem[] };

export type PlaceKind = Database["public"]["Enums"]["menu_place_kind"];

export const PLACE_KIND_LABEL: Record<PlaceKind, string> = {
  table: "Bàn",
  room: "Phòng",
};

export type MenuPlace = {
  id: string;
  kind: PlaceKind;
  label: string;
  token: string;
  is_active: boolean;
  sort_order: number;
};

/** The table or room behind a QR code, for the guest's page. */
export type GuestPlace = {
  kind: PlaceKind;
  label: string;
  ordering_open: boolean;
};

export type OrderStatus = Database["public"]["Enums"]["menu_order_status"];

export const ORDER_STATUS: Record<OrderStatus, Labelled> = {
  new: { label: "Mới", tone: "warning" },
  printed: { label: "Đang làm", tone: "info" },
  done: { label: "Đã phục vụ", tone: "good" },
  cancelled: { label: "Đã hủy", tone: "neutral" },
};

/** A choice as the order keeps it: names and the price it added, as they were. */
export type OrderChoice = {
  /** "size/large", as the guest's phone sends it. */
  key: string;
  group_vi: string;
  name_vi: string;
  name: string;
  price: number;
};

/**
 * A line as the order keeps it: prices and names as they were. `price` is one plate
 * with its choices. Orders from before FR-Q16 have no `choices`.
 */
export type OrderLine = {
  item_id: string;
  name_vi: string;
  name: string;
  quantity: number;
  price: number;
  options: LineOption[];
  choices?: OrderChoice[];
  note: string | null;
};

export type MenuOrder = Omit<
  Database["public"]["Tables"]["menu_orders"]["Row"],
  "lines"
> & { lines: OrderLine[] };

/** "Bàn 5", "Phòng 101". */
export const placeName = (kind: PlaceKind, label: string) =>
  `${PLACE_KIND_LABEL[kind]} ${label}`;
