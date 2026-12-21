import type { PurchaseRequest } from "@/lib/purchasing/types";
import { uuid } from "@/test/inventory-fixtures";

/** A request for two items, one of them without a price or link. */
export const REQUEST: PurchaseRequest = {
  id: uuid(71),
  number: "DX-2612-0001",
  request_date: "2026-12-21",
  title: "Mua khăn cho phòng mới",
  reason: "Thay khăn cũ",
  department_id: uuid(72),
  department: "Buồng phòng",
  needed_by: "2026-12-30",
  items: [
    {
      name: "Khăn tắm",
      quantity: 10,
      unit: "cái",
      unit_price: 85_000,
      url: "https://shop.vn/khan?a=1&b=2",
      image_url: null,
      note: "Màu trắng",
    },
    {
      name: "Móc treo",
      quantity: 5,
      unit: "",
      unit_price: null,
      url: null,
      image_url: null,
      note: "",
    },
  ],
  total_amount: 850_000,
  status: "pending",
  version: 4,
  decision_note: null,
  decided_at: null,
  decided_by: null,
  decided_by_name: null,
  created_at: "2026-12-21T02:00:00Z",
  created_by: uuid(73),
  created_by_name: "Lan",
};
