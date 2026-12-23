import { NoAccess } from "@/components/manager/no-access";

/** Attendance and employee records are for managers and directors; row level security agrees. */
export function ManagersOnly() {
  return (
    <NoAccess>
      Chỉ quản lý và giám đốc xem được hồ sơ nhân viên, chấm công và lương.
    </NoAccess>
  );
}
