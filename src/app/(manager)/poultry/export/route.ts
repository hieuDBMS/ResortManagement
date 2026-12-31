import type { NextRequest } from "next/server";

import { exportReport } from "@/lib/finance/export-report";

export const GET = (request: NextRequest) => exportReport("poultry", request);
