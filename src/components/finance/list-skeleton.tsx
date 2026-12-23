import {
  Loading,
  Skeleton,
  TableSkeleton,
} from "@/components/manager/skeletons";

/** Same boxes as ListSummary, FilterChips, the tools and the days of a list. */
export function ListSkeleton({
  chipRows,
  children,
}: {
  chipRows: number;
  /** What this list has between its filters and its days. */
  children?: React.ReactNode;
}) {
  return (
    <Loading className="space-y-4">
      <div className="flex h-47 flex-col gap-2 panel p-4 sm:p-5 lg:h-31">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="space-y-3">
        <div className="-mt-1 mb-2">
          {Array.from({ length: chipRows }, (_, i) => (
            <div key={i} className="py-1">
              <Skeleton className="h-9 rounded-full" />
            </div>
          ))}
        </div>
        {children}
        <Skeleton className="h-21 sm:h-9 sm:pointer-coarse:h-11" />
        <TableSkeleton />
      </div>
    </Loading>
  );
}
