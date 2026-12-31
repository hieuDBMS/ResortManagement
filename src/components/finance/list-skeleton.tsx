import {
  ControlSkeleton,
  Loading,
  Skeleton,
  TableSkeleton,
  TabsSkeleton,
} from "@/components/manager/skeletons";
import { cn } from "@/lib/utils";

type Props = {
  /** The list has "Đã chi / Chưa chi" beside its search box. */
  tabs?: boolean;
  /** Rows of FilterChips that it is likely to have. */
  filters?: number;
};

/** Same boxes as ListSummary, FilterChips, the tools and the days of a list. */
export function ListSkeleton({ tabs = false, filters = 2 }: Props) {
  return (
    <Loading className="space-y-4">
      <div className="flex h-44 flex-col gap-1 panel p-4 sm:p-5 lg:h-29">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="space-y-3">
        <div className="-mt-1 mb-2">
          {Array.from({ length: filters }, (_, i) => (
            <div key={i} className="py-1">
              <ControlSkeleton className="pointer-coarse:h-9" />
            </div>
          ))}
        </div>
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-2",
            tabs ? "gap-y-2" : "gap-y-1",
          )}
        >
          <ControlSkeleton
            className={cn(
              "basis-full",
              tabs ? "lg:flex-1 lg:basis-0" : "sm:flex-1 sm:basis-0",
            )}
          />
          {tabs ? (
            <TabsSkeleton className="max-sm:basis-full sm:mr-auto lg:mr-0" />
          ) : null}
          <ControlSkeleton
            className={cn(
              "w-44 max-sm:ml-auto",
              !tabs && "pointer-coarse:h-10",
            )}
          />
        </div>
        <TableSkeleton />
      </div>
    </Loading>
  );
}
