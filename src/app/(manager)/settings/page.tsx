import type { Metadata } from "next";

import { PageHeader } from "@/components/manager/page-header";
import { StatusBadge } from "@/components/manager/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PAYMENT_METHOD_KIND } from "@/lib/domain";
import { formatVND } from "@/lib/format";
import {
  appSettings,
  departments,
  expenseCategories,
  moneyAccounts,
  paymentMethods,
  warehouses,
} from "@/lib/sample-data";

export const metadata: Metadata = { title: "Cài đặt · ResortManagement" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Thông tin resort, quy tắc duyệt chi và các danh mục dùng chung."
      />

      <Tabs defaultValue="general">
        <TabsList className="flex-wrap">
          <TabsTrigger value="general">Chung</TabsTrigger>
          <TabsTrigger value="payments">Phương thức thanh toán</TabsTrigger>
          <TabsTrigger value="departments">Bộ phận và kho</TabsTrigger>
          <TabsTrigger value="categories">Hạng mục chi</TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle>Thông tin chung</CardTitle>
              <CardDescription>
                Sẽ lưu được khi nối với database.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field
                id="resort_name"
                label="Tên resort"
                value={appSettings.resort_name}
              />
              <Field
                id="approval_threshold"
                label="Ngưỡng cần duyệt chi"
                value={formatVND(appSettings.approval_threshold)}
              />
              <Field
                id="check_in"
                label="Giờ nhận phòng"
                value={appSettings.check_in_time}
              />
              <Field
                id="check_out"
                label="Giờ trả phòng"
                value={appSettings.check_out_time}
              />
              <Field
                id="currency"
                label="Tiền tệ"
                value={appSettings.currency}
              />
              <Field
                id="time_zone"
                label="Múi giờ"
                value={appSettings.time_zone}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Phương thức thanh toán</CardTitle>
              <CardDescription>
                Mỗi phương thức ghi tiền vào một quỹ mặc định.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {paymentMethods.map((method) => (
                  <li
                    key={method.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <span>
                      <span className="block font-medium">{method.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {PAYMENT_METHOD_KIND[method.kind]} · vào quỹ{" "}
                        {
                          moneyAccounts.find(
                            (a) => a.id === method.default_account_id,
                          )?.name
                        }
                      </span>
                    </span>
                    <StatusBadge
                      label={method.is_active ? "Đang dùng" : "Tắt"}
                      tone={method.is_active ? "good" : "neutral"}
                    />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent
          value="departments"
          className="mt-4 grid gap-4 lg:grid-cols-2"
        >
          <Card>
            <CardHeader>
              <CardTitle>Bộ phận</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {departments.map((d) => (
                  <li
                    key={d.code}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span>
                      <span className="mr-2 font-mono text-xs text-muted-foreground">
                        {d.code}
                      </span>
                      {d.name}
                    </span>
                    <span className="text-muted-foreground">
                      {d.staff} nhân viên
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Kho</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {warehouses.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span>
                      <span className="mr-2 font-mono text-xs text-muted-foreground">
                        {w.code}
                      </span>
                      {w.name}
                    </span>
                    <span className="text-muted-foreground">
                      {w.department}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Hạng mục chi</CardTitle>
              <CardDescription>
                Theo chuẩn USALI cho khách sạn, rút gọn.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {expenseCategories.map((category) => (
                <Badge key={category} variant="secondary">
                  {category}
                </Badge>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}

function Field({
  id,
  label,
  value,
}: {
  id: string;
  label: string;
  value: string;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} defaultValue={value} disabled />
    </div>
  );
}
