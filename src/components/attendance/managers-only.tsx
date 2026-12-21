/** Attendance and employee records are for managers and directors; row level security agrees. */
export function ManagersOnly() {
  return (
    <p className="rounded-xl border bg-card px-4 py-10 text-center text-sm text-muted-foreground">
      Chỉ quản lý và giám đốc xem được hồ sơ nhân viên, chấm công và lương.
    </p>
  );
}
