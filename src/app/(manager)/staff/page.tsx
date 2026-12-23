import type { Metadata } from "next";
import { prefetch } from "next/cache";
import { Suspense } from "react";

import { CreateStaffSheet } from "@/app/(manager)/staff/create-staff-form";
import { ReviewButtons } from "@/app/(manager)/staff/review-buttons";
import { DataTable } from "@/components/manager/data-table";
import { NoAccess } from "@/components/manager/no-access";
import { PageHeader } from "@/components/manager/page-header";
import {
  CardSkeleton,
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";
import { StatusBadge } from "@/components/manager/status-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCurrentUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/domain";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { loginName, STAFF_ROLES, type StaffRole } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tài khoản · Retreat Tây Ninh" };

const ROLE_SCOPE: Record<StaffRole, string> = {
  manager:
    "Toàn quyền: ghi, sửa và xóa thu chi, xem quỹ và báo cáo, quản lý nhân viên.",
  director: "Xem mọi số liệu và duyệt đề xuất mua hàng, không sửa phần khác.",
  receptionist: "Xem khoản thu, khoản chi, quỹ và báo cáo.",
  housekeeping: "Đăng nhập được, chưa xem được thu chi.",
};

type StaffRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: StaffRole;
  is_active: boolean;
  last_sign_in_at: string | null;
};

export default function StaffPage() {
  return (
    <>
      <PageHeader
        title="Tài khoản"
        description="Tài khoản đăng nhập do quản lý tạo, hoặc nhân viên tự đăng ký rồi chờ quản lý duyệt. Mỗi người có đúng một vai trò; vai trò quyết định dữ liệu được xem và sửa."
      >
        <Suspense
          fallback={<Skeleton className="h-9 w-40 pointer-coarse:h-11" />}
        >
          <AddStaffButton />
        </Suspense>
      </PageHeader>

      {/* Together: sign-ups that came in later would push the list down. */}
      <Suspense fallback={<StaffSkeleton />}>
        <PendingSignUps />
        <StaffList />
      </Suspense>
    </>
  );
}

async function AddStaffButton() {
  const user = await getCurrentUser();
  return user.isManager ? <CreateStaffSheet /> : null;
}

function StaffSkeleton() {
  return (
    <Loading className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <CardSkeleton bodyClassName="h-11" />
        <CardSkeleton bodyClassName="h-11" />
        <CardSkeleton bodyClassName="h-11" />
        <CardSkeleton bodyClassName="h-11" />
      </div>
      <TableSkeleton rows={5} />
    </Loading>
  );
}

type PendingRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  requested_role: StaffRole;
  created_at: string;
};

/** Self sign-ups waiting for a manager (FR-A08). Only managers see rows (RLS). */
async function PendingSignUps() {
  await prefetch();
  const [user, supabase] = await Promise.all([
    getCurrentUser(),
    createClient(),
  ]);
  if (!user.isManager) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, requested_role, created_at")
    .eq("role", "guest")
    .not("requested_role", "is", null)
    .order("created_at");
  const pending = (data ?? []) as PendingRow[];
  if (pending.length === 0) return null;

  return (
    <section aria-labelledby="pending-title" className="mb-6 space-y-3">
      <h2 id="pending-title" className="text-base font-semibold">
        Chờ duyệt ({pending.length})
      </h2>
      <DataTable<PendingRow>
        rows={pending}
        rowKey={(row) => row.id}
        columns={[
          {
            key: "name",
            phone: "title",
            header: "Họ tên",
            cell: (row) => (
              <span>
                <span className="block font-medium">
                  {row.full_name || "—"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {loginName(row.email)}
                </span>
              </span>
            ),
          },
          {
            key: "phone",
            header: "Điện thoại",
            cell: (row) => (
              <span className="whitespace-nowrap">{row.phone || "—"}</span>
            ),
          },
          {
            key: "role",
            header: "Vai trò xin cấp",
            cell: (row) => ROLE_LABELS[row.requested_role],
          },
          {
            key: "created",
            header: "Đăng ký lúc",
            cell: (row) => formatDateTime(row.created_at),
          },
          {
            key: "actions",
            header: "Thao tác",
            align: "right",
            cell: (row) => <ReviewButtons id={row.id} email={row.email} />,
          },
        ]}
      />
    </section>
  );
}

async function StaffList() {
  const [user, supabase] = await Promise.all([
    getCurrentUser(),
    createClient(),
  ]);
  if (!can(user.role, "readPeople")) {
    return (
      <NoAccess>
        Chỉ quản lý và giám đốc xem được tài khoản của nhân viên.
      </NoAccess>
    );
  }
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, is_active, last_sign_in_at")
    .in("role", [...STAFF_ROLES])
    .order("full_name");

  if (error) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Chưa đọc được danh sách nhân viên
          </CardTitle>
          <CardDescription>
            Hãy chạy migration <code>profiles</code> trên Supabase (xem README,
            mục &quot;Tài khoản nhân viên&quot;). Lỗi: {error.message}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const staff = (data ?? []) as StaffRow[];

  return (
    <>
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {STAFF_ROLES.map((role) => (
          <Card key={role}>
            <CardHeader>
              <CardTitle className="text-base">{ROLE_LABELS[role]}</CardTitle>
              <CardDescription>
                {staff.filter((s) => s.role === role && s.is_active).length}{" "}
                người đang hoạt động
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              {ROLE_SCOPE[role]}
            </CardContent>
          </Card>
        ))}
      </div>

      <DataTable<StaffRow>
        rows={staff}
        rowKey={(row) => row.id}
        empty="Chưa có nhân viên. Quản lý bấm “Thêm nhân viên” để tạo tài khoản."
        columns={[
          {
            key: "name",
            phone: "title",
            header: "Họ tên",
            cell: (row) => (
              <span>
                <span className="block font-medium">
                  {row.full_name || "—"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {loginName(row.email)}
                </span>
              </span>
            ),
          },
          {
            key: "phone",
            header: "Điện thoại",
            cell: (row) => (
              <span className="whitespace-nowrap">{row.phone || "—"}</span>
            ),
          },
          {
            key: "role",
            phone: "value",
            header: "Vai trò",
            cell: (row) => ROLE_LABELS[row.role],
          },
          {
            key: "last",
            header: "Đăng nhập gần nhất",
            cell: (row) =>
              row.last_sign_in_at ? formatDateTime(row.last_sign_in_at) : "—",
          },
          {
            key: "status",
            phone: "meta",
            header: "Trạng thái",
            cell: (row) =>
              row.is_active ? (
                <StatusBadge label="Hoạt động" tone="good" />
              ) : (
                <StatusBadge label="Đã khóa" tone="neutral" />
              ),
          },
        ]}
      />
    </>
  );
}
