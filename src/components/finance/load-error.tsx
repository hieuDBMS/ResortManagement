import { RetryButton } from "@/components/manager/retry-button";
import {
  Card,
  CardContent,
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
      <CardContent>
        <RetryButton />
      </CardContent>
    </Card>
  );
}
