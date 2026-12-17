import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** Shown instead of a finance screen when its data cannot be read. */
export function LoadError({ message }: { message: string }) {
  return (
    <Card role="alert">
      <CardHeader>
        <CardTitle className="text-base">
          Chưa đọc được dữ liệu thu chi
        </CardTitle>
        <CardDescription>{message}</CardDescription>
      </CardHeader>
    </Card>
  );
}

export function TableSkeleton() {
  return <div className="h-64 animate-pulse rounded-lg bg-muted" />;
}
