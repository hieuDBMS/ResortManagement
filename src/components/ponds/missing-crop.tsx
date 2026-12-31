import { NavLink } from "@/components/manager/nav-link";
import { Button } from "@/components/ui/button";

export const MissingCrop = () => (
  <div className="mx-auto max-w-md space-y-3 py-16 text-center">
    <h1 className="text-lg font-semibold">Không có vụ nuôi này</h1>
    <p className="text-sm text-muted-foreground">
      Vụ nuôi có thể đã bị xóa, hoặc đường dẫn chưa đúng.
    </p>
    <Button asChild variant="outline">
      <NavLink href="/fish/ponds">Về danh sách ao</NavLink>
    </Button>
  </div>
);
