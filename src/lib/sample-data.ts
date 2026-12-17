/**
 * Sample data for the manager console while the database is being built.
 * Shapes follow docs/database-plan.md. Every name, phone number and amount
 * here is made up. Remove a section once its screen reads from Supabase.
 */
import type {
  BookingStatus,
  DocStatus,
  MoneyAccountKind,
  PaymentMethodKind,
  RoomStatus,
  StockDocType,
  UserRole,
} from "@/lib/domain";

/** The fixed "today" the sample data is built around. */
export const SAMPLE_TODAY = "2026-12-17";

// ---------------------------------------------------------------- Rooms

export type RoomType = {
  id: string;
  code: string;
  name: string;
  capacity: number;
  bed: string;
  area_m2: number;
  base_rate: number;
  weekend_rate: number;
  is_active: boolean;
};

export const roomTypes: RoomType[] = [
  {
    id: "rt-dlx",
    code: "DLX",
    name: "Deluxe Garden",
    capacity: 2,
    bed: "1 giường đôi",
    area_m2: 32,
    base_rate: 1_800_000,
    weekend_rate: 2_100_000,
    is_active: true,
  },
  {
    id: "rt-ocv",
    code: "OCV",
    name: "Ocean View",
    capacity: 2,
    bed: "1 giường King",
    area_m2: 38,
    base_rate: 2_600_000,
    weekend_rate: 3_000_000,
    is_active: true,
  },
  {
    id: "rt-bgl",
    code: "BGL",
    name: "Bungalow",
    capacity: 3,
    bed: "1 King + 1 đơn",
    area_m2: 45,
    base_rate: 3_400_000,
    weekend_rate: 3_900_000,
    is_active: true,
  },
  {
    id: "rt-vil",
    code: "VIL",
    name: "Family Villa",
    capacity: 6,
    bed: "3 phòng ngủ",
    area_m2: 120,
    base_rate: 6_800_000,
    weekend_rate: 7_800_000,
    is_active: true,
  },
  {
    id: "rt-std",
    code: "STD",
    name: "Standard (ngừng bán)",
    capacity: 2,
    bed: "2 giường đơn",
    area_m2: 24,
    base_rate: 1_200_000,
    weekend_rate: 1_400_000,
    is_active: false,
  },
];

export type Room = {
  id: string;
  number: string;
  room_type_id: string;
  zone: string;
  status: RoomStatus;
  guest_name?: string;
  check_out?: string;
  note?: string;
};

const roomPlan: Array<
  [string, string, string, RoomStatus, string?, string?, string?]
> = [
  ["101", "rt-dlx", "Khu A", "occupied", "Nguyễn Minh Anh", "2026-12-19"],
  ["102", "rt-dlx", "Khu A", "available"],
  [
    "103",
    "rt-dlx",
    "Khu A",
    "cleaning",
    undefined,
    undefined,
    "Khách trả 10:40",
  ],
  ["104", "rt-dlx", "Khu A", "occupied", "Trần Thu Hà", "2026-12-18"],
  ["105", "rt-dlx", "Khu A", "available"],
  ["106", "rt-dlx", "Khu A", "occupied", "Emily Carter", "2026-12-21"],
  [
    "107",
    "rt-dlx",
    "Khu A",
    "maintenance",
    undefined,
    undefined,
    "Hỏng điều hòa",
  ],
  ["108", "rt-dlx", "Khu A", "available"],
  ["109", "rt-dlx", "Khu A", "occupied", "Lê Quốc Bảo", "2026-12-17"],
  ["110", "rt-dlx", "Khu A", "available"],
  ["201", "rt-ocv", "Khu B", "occupied", "Phạm Gia Huy", "2026-12-20"],
  ["202", "rt-ocv", "Khu B", "occupied", "Kim Ji-woo", "2026-12-18"],
  ["203", "rt-ocv", "Khu B", "available"],
  [
    "204",
    "rt-ocv",
    "Khu B",
    "cleaning",
    undefined,
    undefined,
    "Khách trả 11:15",
  ],
  ["205", "rt-ocv", "Khu B", "occupied", "Võ Thanh Tâm", "2026-12-22"],
  ["206", "rt-ocv", "Khu B", "available"],
  ["207", "rt-ocv", "Khu B", "occupied", "Daniel Schmidt", "2026-12-19"],
  ["208", "rt-ocv", "Khu B", "available"],
  ["B01", "rt-bgl", "Bãi biển", "occupied", "Đặng Hoài Nam", "2026-12-20"],
  ["B02", "rt-bgl", "Bãi biển", "available"],
  ["B03", "rt-bgl", "Bãi biển", "occupied", "Hoàng Mai Linh", "2026-12-18"],
  ["B04", "rt-bgl", "Bãi biển", "cleaning"],
  ["V01", "rt-vil", "Đồi thông", "occupied", "Bùi Đức Thịnh", "2026-12-23"],
  ["V02", "rt-vil", "Đồi thông", "available"],
];

export const rooms: Room[] = roomPlan.map(
  ([number, room_type_id, zone, status, guest_name, check_out, note]) => ({
    id: `room-${number}`,
    number,
    room_type_id,
    zone,
    status,
    guest_name,
    check_out,
    note,
  }),
);

export function roomTypeOf(room: Room): RoomType {
  return roomTypes.find((type) => type.id === room.room_type_id)!;
}

// ---------------------------------------------------------------- Guests

export type Guest = {
  id: string;
  full_name: string;
  phone: string;
  email: string;
  nationality: string;
  stays: number;
  total_spent: number;
  last_stay: string;
  tags: string[];
};

export const guests: Guest[] = [
  {
    id: "g1",
    full_name: "Nguyễn Minh Anh",
    phone: "0901 234 567",
    email: "minhanh@example.com",
    nationality: "Việt Nam",
    stays: 3,
    total_spent: 18_400_000,
    last_stay: "2026-12-15",
    tags: ["Khách quen"],
  },
  {
    id: "g2",
    full_name: "Trần Thu Hà",
    phone: "0912 888 102",
    email: "thuha@example.com",
    nationality: "Việt Nam",
    stays: 1,
    total_spent: 5_400_000,
    last_stay: "2026-12-15",
    tags: [],
  },
  {
    id: "g3",
    full_name: "Emily Carter",
    phone: "+44 7700 900123",
    email: "emily.c@example.com",
    nationality: "Anh",
    stays: 1,
    total_spent: 12_600_000,
    last_stay: "2026-12-16",
    tags: ["Booking.com"],
  },
  {
    id: "g4",
    full_name: "Lê Quốc Bảo",
    phone: "0987 456 321",
    email: "quocbao@example.com",
    nationality: "Việt Nam",
    stays: 2,
    total_spent: 9_900_000,
    last_stay: "2026-12-14",
    tags: [],
  },
  {
    id: "g5",
    full_name: "Phạm Gia Huy",
    phone: "0938 112 233",
    email: "giahuy@example.com",
    nationality: "Việt Nam",
    stays: 5,
    total_spent: 46_200_000,
    last_stay: "2026-12-16",
    tags: ["VIP", "Khách quen"],
  },
  {
    id: "g6",
    full_name: "Kim Ji-woo",
    phone: "+82 10 5555 0101",
    email: "jiwoo.k@example.com",
    nationality: "Hàn Quốc",
    stays: 1,
    total_spent: 7_800_000,
    last_stay: "2026-12-15",
    tags: ["Agoda"],
  },
  {
    id: "g7",
    full_name: "Võ Thanh Tâm",
    phone: "0909 777 456",
    email: "thanhtam@example.com",
    nationality: "Việt Nam",
    stays: 1,
    total_spent: 0,
    last_stay: "2026-12-17",
    tags: [],
  },
  {
    id: "g8",
    full_name: "Daniel Schmidt",
    phone: "+49 151 2345 6789",
    email: "d.schmidt@example.com",
    nationality: "Đức",
    stays: 2,
    total_spent: 21_000_000,
    last_stay: "2026-12-16",
    tags: [],
  },
  {
    id: "g9",
    full_name: "Bùi Đức Thịnh",
    phone: "0976 321 654",
    email: "ducthinh@example.com",
    nationality: "Việt Nam",
    stays: 1,
    total_spent: 0,
    last_stay: "2026-12-17",
    tags: ["Đoàn gia đình"],
  },
  {
    id: "g10",
    full_name: "Ngô Bảo Châu",
    phone: "0933 456 789",
    email: "baochau@example.com",
    nationality: "Việt Nam",
    stays: 0,
    total_spent: 0,
    last_stay: "",
    tags: ["Sắp đến"],
  },
];

// ---------------------------------------------------------------- Bookings

export type Booking = {
  id: string;
  code: string;
  guest_name: string;
  rooms: string[];
  check_in: string;
  check_out: string;
  adults: number;
  children: number;
  channel: string;
  status: BookingStatus;
  total_amount: number;
  paid_amount: number;
};

export const bookings: Booking[] = [
  {
    id: "b1",
    code: "BK-2612-031",
    guest_name: "Ngô Bảo Châu",
    rooms: ["102"],
    check_in: "2026-12-17",
    check_out: "2026-12-19",
    adults: 2,
    children: 0,
    channel: "Trực tiếp",
    status: "confirmed",
    total_amount: 3_600_000,
    paid_amount: 1_000_000,
  },
  {
    id: "b2",
    code: "BK-2612-032",
    guest_name: "Sarah Nguyen",
    rooms: ["203"],
    check_in: "2026-12-17",
    check_out: "2026-12-20",
    adults: 2,
    children: 1,
    channel: "Booking.com",
    status: "confirmed",
    total_amount: 7_800_000,
    paid_amount: 0,
  },
  {
    id: "b3",
    code: "BK-2612-033",
    guest_name: "Công ty Hòa Phát Travel",
    rooms: ["V02", "B02"],
    check_in: "2026-12-18",
    check_out: "2026-12-21",
    adults: 8,
    children: 2,
    channel: "Đại lý",
    status: "pending",
    total_amount: 30_600_000,
    paid_amount: 0,
  },
  {
    id: "b4",
    code: "BK-2612-021",
    guest_name: "Võ Thanh Tâm",
    rooms: ["205"],
    check_in: "2026-12-17",
    check_out: "2026-12-22",
    adults: 2,
    children: 0,
    channel: "Agoda",
    status: "checked_in",
    total_amount: 13_000_000,
    paid_amount: 13_000_000,
  },
  {
    id: "b5",
    code: "BK-2612-018",
    guest_name: "Bùi Đức Thịnh",
    rooms: ["V01"],
    check_in: "2026-12-17",
    check_out: "2026-12-23",
    adults: 4,
    children: 2,
    channel: "Điện thoại",
    status: "checked_in",
    total_amount: 40_800_000,
    paid_amount: 20_000_000,
  },
  {
    id: "b6",
    code: "BK-2612-012",
    guest_name: "Phạm Gia Huy",
    rooms: ["201"],
    check_in: "2026-12-16",
    check_out: "2026-12-20",
    adults: 2,
    children: 0,
    channel: "Trực tiếp",
    status: "checked_in",
    total_amount: 10_400_000,
    paid_amount: 5_000_000,
  },
  {
    id: "b7",
    code: "BK-2612-009",
    guest_name: "Lê Quốc Bảo",
    rooms: ["109"],
    check_in: "2026-12-14",
    check_out: "2026-12-17",
    adults: 2,
    children: 0,
    channel: "Trực tiếp",
    status: "checked_in",
    total_amount: 5_400_000,
    paid_amount: 5_400_000,
  },
  {
    id: "b8",
    code: "BK-2612-007",
    guest_name: "Trần Thu Hà",
    rooms: ["104"],
    check_in: "2026-12-15",
    check_out: "2026-12-18",
    adults: 1,
    children: 0,
    channel: "Booking.com",
    status: "checked_in",
    total_amount: 5_400_000,
    paid_amount: 5_400_000,
  },
  {
    id: "b9",
    code: "BK-2612-004",
    guest_name: "Hồ Thị Lan",
    rooms: ["103"],
    check_in: "2026-12-13",
    check_out: "2026-12-17",
    adults: 2,
    children: 0,
    channel: "Trực tiếp",
    status: "checked_out",
    total_amount: 7_200_000,
    paid_amount: 7_200_000,
  },
  {
    id: "b10",
    code: "BK-2612-002",
    guest_name: "Mark Johnson",
    rooms: ["204"],
    check_in: "2026-12-12",
    check_out: "2026-12-17",
    adults: 2,
    children: 0,
    channel: "Agoda",
    status: "checked_out",
    total_amount: 13_000_000,
    paid_amount: 13_000_000,
  },
  {
    id: "b11",
    code: "BK-2612-026",
    guest_name: "Đỗ Văn Khoa",
    rooms: ["108"],
    check_in: "2026-12-20",
    check_out: "2026-12-22",
    adults: 2,
    children: 0,
    channel: "Điện thoại",
    status: "cancelled",
    total_amount: 3_600_000,
    paid_amount: 0,
  },
  {
    id: "b12",
    code: "BK-2612-015",
    guest_name: "Lý Thanh Vân",
    rooms: ["110"],
    check_in: "2026-12-16",
    check_out: "2026-12-18",
    adults: 2,
    children: 0,
    channel: "Booking.com",
    status: "no_show",
    total_amount: 3_600_000,
    paid_amount: 0,
  },
];

// ---------------------------------------------------------------- Services and invoices

export type Service = {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  is_active: boolean;
  used_this_month: number;
};

export const services: Service[] = [
  {
    id: "s1",
    name: "Buffet sáng",
    category: "Ẩm thực",
    unit: "suất",
    price: 250_000,
    is_active: true,
    used_this_month: 412,
  },
  {
    id: "s2",
    name: "BBQ hải sản tối",
    category: "Ẩm thực",
    unit: "suất",
    price: 650_000,
    is_active: true,
    used_this_month: 86,
  },
  {
    id: "s3",
    name: "Massage thư giãn 60 phút",
    category: "Spa",
    unit: "lượt",
    price: 550_000,
    is_active: true,
    used_this_month: 64,
  },
  {
    id: "s4",
    name: "Xông hơi đá muối",
    category: "Spa",
    unit: "lượt",
    price: 300_000,
    is_active: true,
    used_this_month: 29,
  },
  {
    id: "s5",
    name: "Đưa đón sân bay",
    category: "Di chuyển",
    unit: "chuyến",
    price: 450_000,
    is_active: true,
    used_this_month: 51,
  },
  {
    id: "s6",
    name: "Thuê xe máy",
    category: "Di chuyển",
    unit: "ngày",
    price: 150_000,
    is_active: true,
    used_this_month: 38,
  },
  {
    id: "s7",
    name: "Tour 3 đảo",
    category: "Hoạt động",
    unit: "khách",
    price: 890_000,
    is_active: true,
    used_this_month: 44,
  },
  {
    id: "s8",
    name: "Giặt ủi",
    category: "Tiện ích",
    unit: "kg",
    price: 60_000,
    is_active: true,
    used_this_month: 120,
  },
  {
    id: "s9",
    name: "Câu cá đêm",
    category: "Hoạt động",
    unit: "khách",
    price: 400_000,
    is_active: false,
    used_this_month: 0,
  },
];

// ---------------------------------------------------------------- Finance

export type PaymentMethod = {
  id: string;
  code: string;
  name: string;
  kind: PaymentMethodKind;
  default_account_id: string;
  is_active: boolean;
};

export const paymentMethods: PaymentMethod[] = [
  {
    id: "pm-cash",
    code: "CASH",
    name: "Tiền mặt",
    kind: "cash",
    default_account_id: "acc-frontdesk",
    is_active: true,
  },
  {
    id: "pm-bank",
    code: "BANK",
    name: "Chuyển khoản",
    kind: "bank",
    default_account_id: "acc-vcb",
    is_active: true,
  },
  {
    id: "pm-card",
    code: "CARD",
    name: "Thẻ (POS)",
    kind: "card",
    default_account_id: "acc-tcb",
    is_active: true,
  },
  {
    id: "pm-momo",
    code: "MOMO",
    name: "Ví MoMo",
    kind: "ewallet",
    default_account_id: "acc-momo",
    is_active: true,
  },
  {
    id: "pm-vnpay",
    code: "VNPAY",
    name: "VNPay QR",
    kind: "ewallet",
    default_account_id: "acc-vcb",
    is_active: true,
  },
  {
    id: "pm-ota",
    code: "OTA",
    name: "OTA thu hộ",
    kind: "ota",
    default_account_id: "acc-ota",
    is_active: true,
  },
];

export type MoneyAccount = {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  bank_name?: string;
  account_no?: string;
  balance: number;
  in_month: number;
  out_month: number;
};

export const moneyAccounts: MoneyAccount[] = [
  {
    id: "acc-frontdesk",
    name: "Quỹ tiền mặt lễ tân",
    kind: "cash",
    balance: 18_450_000,
    in_month: 96_300_000,
    out_month: 92_850_000,
  },
  {
    id: "acc-safe",
    name: "Két chính",
    kind: "cash",
    balance: 142_000_000,
    in_month: 85_000_000,
    out_month: 61_400_000,
  },
  {
    id: "acc-vcb",
    name: "Vietcombank",
    kind: "bank",
    bank_name: "Vietcombank",
    account_no: "•••• 4821",
    balance: 1_284_600_000,
    in_month: 612_400_000,
    out_month: 388_200_000,
  },
  {
    id: "acc-tcb",
    name: "Techcombank",
    kind: "bank",
    bank_name: "Techcombank",
    account_no: "•••• 0937",
    balance: 356_900_000,
    in_month: 188_700_000,
    out_month: 74_100_000,
  },
  {
    id: "acc-momo",
    name: "Ví MoMo",
    kind: "ewallet",
    balance: 12_350_000,
    in_month: 31_200_000,
    out_month: 25_000_000,
  },
  {
    id: "acc-ota",
    name: "OTA chờ thanh toán",
    kind: "clearing",
    balance: 96_800_000,
    in_month: 142_500_000,
    out_month: 118_900_000,
  },
];

export type Transfer = {
  id: string;
  txn_date: string;
  from_account: string;
  to_account: string;
  amount: number;
  note: string;
  created_by: string;
};

export const transfers: Transfer[] = [
  {
    id: "t1",
    txn_date: "2026-12-17",
    from_account: "Quỹ tiền mặt lễ tân",
    to_account: "Két chính",
    amount: 15_000_000,
    note: "Nộp tiền cuối ca đêm 16/12",
    created_by: "Phạm Thùy Dung",
  },
  {
    id: "t2",
    txn_date: "2026-12-16",
    from_account: "Két chính",
    to_account: "Vietcombank",
    amount: 80_000_000,
    note: "Nộp tiền mặt vào ngân hàng",
    created_by: "Lâm Ngọc Diệp",
  },
  {
    id: "t3",
    txn_date: "2026-12-15",
    from_account: "OTA chờ thanh toán",
    to_account: "Vietcombank",
    amount: 64_300_000,
    note: "Booking.com thanh toán kỳ 1/12",
    created_by: "Lâm Ngọc Diệp",
  },
  {
    id: "t4",
    txn_date: "2026-12-14",
    from_account: "Ví MoMo",
    to_account: "Techcombank",
    amount: 20_000_000,
    note: "Rút tiền ví về tài khoản",
    created_by: "Lâm Ngọc Diệp",
  },
  {
    id: "t5",
    txn_date: "2026-12-12",
    from_account: "Vietcombank",
    to_account: "Quỹ tiền mặt lễ tân",
    amount: 10_000_000,
    note: "Bổ sung quỹ đổi tiền lễ tân",
    created_by: "Lâm Ngọc Diệp",
  },
];

// ---------------------------------------------------------------- Inventory

export type Warehouse = {
  id: string;
  code: string;
  name: string;
  department: string;
};

export const warehouses: Warehouse[] = [
  { id: "wh-main", code: "KC", name: "Kho chính", department: "Hành chính" },
  { id: "wh-kitchen", code: "KB", name: "Kho bếp", department: "Nhà hàng" },
  { id: "wh-bar", code: "BAR", name: "Quầy bar", department: "Quầy bar" },
  {
    id: "wh-hk",
    code: "BP",
    name: "Kho buồng phòng",
    department: "Buồng phòng",
  },
  { id: "wh-tech", code: "KT", name: "Kho kỹ thuật", department: "Kỹ thuật" },
];

export type Item = {
  id: string;
  sku: string;
  name: string;
  category: string;
  base_unit: string;
  purchase_unit?: string;
  factor?: number;
  min_stock: number;
  avg_cost: number;
  track_expiry: boolean;
  is_active: boolean;
};

export const items: Item[] = [
  {
    id: "it1",
    sku: "AM-001",
    name: "Bộ bàn chải kem đánh răng",
    category: "Đồ dùng phòng",
    base_unit: "bộ",
    purchase_unit: "thùng",
    factor: 200,
    min_stock: 300,
    avg_cost: 4_500,
    track_expiry: false,
    is_active: true,
  },
  {
    id: "it2",
    sku: "AM-002",
    name: "Dầu gội chai 30ml",
    category: "Đồ dùng phòng",
    base_unit: "chai",
    purchase_unit: "thùng",
    factor: 100,
    min_stock: 400,
    avg_cost: 3_800,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it3",
    sku: "LN-001",
    name: "Khăn tắm lớn",
    category: "Đồ vải",
    base_unit: "cái",
    min_stock: 150,
    avg_cost: 145_000,
    track_expiry: false,
    is_active: true,
  },
  {
    id: "it4",
    sku: "LN-002",
    name: "Ga giường King",
    category: "Đồ vải",
    base_unit: "cái",
    min_stock: 60,
    avg_cost: 420_000,
    track_expiry: false,
    is_active: true,
  },
  {
    id: "it5",
    sku: "HC-001",
    name: "Nước tẩy rửa đa năng 5L",
    category: "Hóa chất",
    base_unit: "can",
    min_stock: 10,
    avg_cost: 185_000,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it6",
    sku: "FB-001",
    name: "Gạo ST25",
    category: "Thực phẩm",
    base_unit: "kg",
    purchase_unit: "bao",
    factor: 25,
    min_stock: 80,
    avg_cost: 32_000,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it7",
    sku: "FB-002",
    name: "Dầu ăn 5L",
    category: "Thực phẩm",
    base_unit: "can",
    min_stock: 8,
    avg_cost: 210_000,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it8",
    sku: "BV-001",
    name: "Bia Sài Gòn lon",
    category: "Đồ uống",
    base_unit: "lon",
    purchase_unit: "thùng",
    factor: 24,
    min_stock: 240,
    avg_cost: 14_500,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it9",
    sku: "BV-002",
    name: "Nước suối 500ml",
    category: "Đồ uống",
    base_unit: "chai",
    purchase_unit: "thùng",
    factor: 24,
    min_stock: 480,
    avg_cost: 4_200,
    track_expiry: true,
    is_active: true,
  },
  {
    id: "it10",
    sku: "MT-001",
    name: "Bóng đèn LED 9W",
    category: "Vật tư kỹ thuật",
    base_unit: "cái",
    min_stock: 40,
    avg_cost: 38_000,
    track_expiry: false,
    is_active: true,
  },
  {
    id: "it11",
    sku: "MT-002",
    name: "Gas lạnh R32",
    category: "Vật tư kỹ thuật",
    base_unit: "bình",
    min_stock: 2,
    avg_cost: 1_650_000,
    track_expiry: false,
    is_active: true,
  },
  {
    id: "it12",
    sku: "OF-001",
    name: "Giấy in A4",
    category: "Văn phòng phẩm",
    base_unit: "ram",
    min_stock: 10,
    avg_cost: 72_000,
    track_expiry: false,
    is_active: false,
  },
];

export type StockBalance = {
  item_id: string;
  warehouse_id: string;
  qty: number;
  nearest_expiry?: string;
};

export const stockBalances: StockBalance[] = [
  { item_id: "it1", warehouse_id: "wh-main", qty: 820 },
  { item_id: "it1", warehouse_id: "wh-hk", qty: 140 },
  {
    item_id: "it2",
    warehouse_id: "wh-main",
    qty: 260,
    nearest_expiry: "2027-08-01",
  },
  {
    item_id: "it2",
    warehouse_id: "wh-hk",
    qty: 95,
    nearest_expiry: "2027-06-15",
  },
  { item_id: "it3", warehouse_id: "wh-hk", qty: 212 },
  { item_id: "it4", warehouse_id: "wh-hk", qty: 48 },
  {
    item_id: "it5",
    warehouse_id: "wh-hk",
    qty: 14,
    nearest_expiry: "2027-11-30",
  },
  {
    item_id: "it6",
    warehouse_id: "wh-kitchen",
    qty: 65,
    nearest_expiry: "2027-03-01",
  },
  {
    item_id: "it7",
    warehouse_id: "wh-kitchen",
    qty: 12,
    nearest_expiry: "2026-12-28",
  },
  {
    item_id: "it8",
    warehouse_id: "wh-main",
    qty: 480,
    nearest_expiry: "2027-05-20",
  },
  {
    item_id: "it8",
    warehouse_id: "wh-bar",
    qty: 96,
    nearest_expiry: "2027-04-10",
  },
  {
    item_id: "it9",
    warehouse_id: "wh-main",
    qty: 1_200,
    nearest_expiry: "2027-09-01",
  },
  {
    item_id: "it9",
    warehouse_id: "wh-bar",
    qty: 144,
    nearest_expiry: "2027-07-01",
  },
  { item_id: "it10", warehouse_id: "wh-tech", qty: 26 },
  { item_id: "it11", warehouse_id: "wh-tech", qty: 1 },
  { item_id: "it12", warehouse_id: "wh-main", qty: 18 },
];

/** Stock of each item summed over all warehouses, with its value and low-stock flag. */
export function stockByItem() {
  return items.map((item) => {
    const balances = stockBalances.filter((b) => b.item_id === item.id);
    const qty = balances.reduce((sum, b) => sum + b.qty, 0);
    const expiries = balances
      .map((b) => b.nearest_expiry)
      .filter((d): d is string => Boolean(d))
      .sort();
    return {
      item,
      qty,
      value: qty * item.avg_cost,
      isLow: item.is_active && qty < item.min_stock,
      nearestExpiry: expiries[0] as string | undefined,
    };
  });
}

export type StockDocument = {
  id: string;
  doc_no: string;
  doc_type: StockDocType;
  doc_date: string;
  warehouse: string;
  counterpart: string;
  lines: number;
  value: number;
  status: DocStatus;
  created_by: string;
};

export const stockDocuments: StockDocument[] = [
  {
    id: "sd1",
    doc_no: "NK-2612-014",
    doc_type: "receipt",
    doc_date: "2026-12-17",
    warehouse: "Kho bếp",
    counterpart: "Hải sản Biển Xanh",
    lines: 6,
    value: 18_600_000,
    status: "draft",
    created_by: "Trần Văn Lực",
  },
  {
    id: "sd2",
    doc_no: "XK-2612-031",
    doc_type: "issue",
    doc_date: "2026-12-17",
    warehouse: "Kho buồng phòng",
    counterpart: "Bộ phận Buồng phòng",
    lines: 4,
    value: 1_240_000,
    status: "posted",
    created_by: "Mai Thị Hồng",
  },
  {
    id: "sd3",
    doc_no: "CK-2612-008",
    doc_type: "transfer",
    doc_date: "2026-12-16",
    warehouse: "Kho chính → Quầy bar",
    counterpart: "Quầy bar",
    lines: 3,
    value: 2_880_000,
    status: "posted",
    created_by: "Nguyễn Hữu Tài",
  },
  {
    id: "sd4",
    doc_no: "NK-2612-013",
    doc_type: "receipt",
    doc_date: "2026-12-16",
    warehouse: "Kho chính",
    counterpart: "Amenity Việt",
    lines: 2,
    value: 4_750_000,
    status: "posted",
    created_by: "Mai Thị Hồng",
  },
  {
    id: "sd5",
    doc_no: "XK-2612-030",
    doc_type: "issue",
    doc_date: "2026-12-15",
    warehouse: "Kho bếp",
    counterpart: "Hủy hàng hết hạn",
    lines: 2,
    value: 640_000,
    status: "posted",
    created_by: "Trần Văn Lực",
  },
  {
    id: "sd6",
    doc_no: "DC-2612-002",
    doc_type: "adjustment",
    doc_date: "2026-12-14",
    warehouse: "Kho buồng phòng",
    counterpart: "Kiểm kê tháng 12",
    lines: 5,
    value: -1_310_000,
    status: "posted",
    created_by: "Mai Thị Hồng",
  },
  {
    id: "sd7",
    doc_no: "NK-2612-012",
    doc_type: "receipt",
    doc_date: "2026-12-13",
    warehouse: "Kho kỹ thuật",
    counterpart: "Điện lạnh Minh Phát",
    lines: 3,
    value: 5_460_000,
    status: "void",
    created_by: "Đinh Công Sơn",
  },
];

export type Supplier = {
  id: string;
  name: string;
  category: string;
  tax_code: string;
  phone: string;
  payment_terms_days: number;
  payable: number;
  last_purchase: string;
};

export const suppliers: Supplier[] = [
  {
    id: "su1",
    name: "Hải sản Biển Xanh",
    category: "Thực phẩm",
    tax_code: "4201234567",
    phone: "0258 3821 456",
    payment_terms_days: 7,
    payable: 18_600_000,
    last_purchase: "2026-12-17",
  },
  {
    id: "su2",
    name: "Amenity Việt",
    category: "Đồ dùng phòng",
    tax_code: "0312345678",
    phone: "028 3925 7788",
    payment_terms_days: 30,
    payable: 0,
    last_purchase: "2026-12-16",
  },
  {
    id: "su3",
    name: "Điện lạnh Minh Phát",
    category: "Kỹ thuật",
    tax_code: "4209876543",
    phone: "0905 112 334",
    payment_terms_days: 15,
    payable: 12_400_000,
    last_purchase: "2026-12-13",
  },
  {
    id: "su4",
    name: "Bia Sài Gòn - NPP Nha Trang",
    category: "Đồ uống",
    tax_code: "4200456789",
    phone: "0258 3555 222",
    payment_terms_days: 14,
    payable: 6_960_000,
    last_purchase: "2026-12-10",
  },
  {
    id: "su5",
    name: "Hóa chất Sạch Xanh",
    category: "Hóa chất",
    tax_code: "0315556677",
    phone: "028 3811 9090",
    payment_terms_days: 30,
    payable: 0,
    last_purchase: "2026-11-28",
  },
];

// ---------------------------------------------------------------- Staff and settings

export type StaffMember = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  department: string;
  is_active: boolean;
  last_sign_in?: string;
};

export const staff: StaffMember[] = [
  {
    id: "u1",
    full_name: "Lâm Ngọc Diệp",
    email: "diep.lam@resort.example",
    phone: "0905 100 200",
    role: "manager",
    department: "Hành chính",
    is_active: true,
    last_sign_in: "2026-12-17T08:02:00+07:00",
  },
  {
    id: "u2",
    full_name: "Phạm Thùy Dung",
    email: "dung.pham@resort.example",
    phone: "0905 100 201",
    role: "receptionist",
    department: "Lễ tân",
    is_active: true,
    last_sign_in: "2026-12-17T06:55:00+07:00",
  },
  {
    id: "u3",
    full_name: "Hồ Gia Bảo",
    email: "bao.ho@resort.example",
    phone: "0905 100 202",
    role: "receptionist",
    department: "Lễ tân",
    is_active: true,
    last_sign_in: "2026-12-16T22:10:00+07:00",
  },
  {
    id: "u4",
    full_name: "Mai Thị Hồng",
    email: "hong.mai@resort.example",
    phone: "0905 100 203",
    role: "housekeeping",
    department: "Buồng phòng",
    is_active: true,
    last_sign_in: "2026-12-17T07:30:00+07:00",
  },
  {
    id: "u5",
    full_name: "Lò Văn Pao",
    email: "pao.lo@resort.example",
    phone: "0905 100 204",
    role: "housekeeping",
    department: "Buồng phòng",
    is_active: true,
    last_sign_in: "2026-12-17T07:41:00+07:00",
  },
  {
    id: "u6",
    full_name: "Trần Văn Lực",
    email: "luc.tran@resort.example",
    phone: "0905 100 205",
    role: "manager",
    department: "Nhà hàng",
    is_active: true,
    last_sign_in: "2026-12-16T18:20:00+07:00",
  },
  {
    id: "u7",
    full_name: "Đinh Công Sơn",
    email: "son.dinh@resort.example",
    phone: "0905 100 206",
    role: "housekeeping",
    department: "Kỹ thuật",
    is_active: true,
    last_sign_in: "2026-12-15T09:05:00+07:00",
  },
  {
    id: "u8",
    full_name: "Võ Kim Ngân",
    email: "ngan.vo@resort.example",
    phone: "0905 100 207",
    role: "receptionist",
    department: "Lễ tân",
    is_active: false,
  },
];

export const departments = [
  { code: "FO", name: "Lễ tân", staff: 3 },
  { code: "HK", name: "Buồng phòng", staff: 2 },
  { code: "FB", name: "Nhà hàng", staff: 1 },
  { code: "BAR", name: "Quầy bar", staff: 0 },
  { code: "SPA", name: "Spa", staff: 0 },
  { code: "ENG", name: "Kỹ thuật", staff: 1 },
  { code: "ADM", name: "Hành chính", staff: 1 },
  { code: "SAL", name: "Kinh doanh", staff: 0 },
];

export const expenseCategories = [
  "Lương & bảo hiểm",
  "Thực phẩm",
  "Đồ uống",
  "Vật tư buồng phòng",
  "Điện, nước, gas",
  "Sửa chữa & bảo trì",
  "Marketing & hoa hồng OTA",
  "Văn phòng phẩm",
  "Thuế & phí",
  "Đầu tư tài sản",
];

export const appSettings = {
  resort_name: "Resort mẫu",
  approval_threshold: 5_000_000,
  check_in_time: "14:00",
  check_out_time: "12:00",
  currency: "VND",
  time_zone: "Asia/Ho_Chi_Minh",
};
