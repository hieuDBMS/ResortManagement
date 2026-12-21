import { RetryButton } from "@/components/manager/retry-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** Shown instead of a finance screen when its data cannot be read. */
export function LoadError({
  message,
  title = "Chưa đọc được dữ liệu thu chi",
}: {
  message: string;
  title?: string;
}) {
  return (
    <Card role="alert">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{message}</CardDescription>
      </CardHeader>
      <CardContent>
        <RetryButton />
      </CardContent>
    </Card>
  );
}
