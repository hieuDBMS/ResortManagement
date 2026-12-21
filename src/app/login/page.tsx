import type { Metadata } from "next";

import { LoginForm } from "@/app/login/login-form";
import { SignUpForm } from "@/app/login/sign-up-form";
import { Brand } from "@/components/manager/brand";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FestiveMenu } from "@/festive/components/festive-menu";
import { FestiveBackdrop } from "@/festive/components/festive-parts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const metadata: Metadata = { title: "Đăng nhập · ResortManagement" };

export default function LoginPage() {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center bg-muted/40 px-4 py-16">
      <FestiveBackdrop />
      <div data-festive-surface="scene" className="absolute top-3 right-3">
        <FestiveMenu />
      </div>
      <div className="w-full max-w-sm space-y-6">
        <div data-festive-surface="scene" className="flex justify-center">
          <Brand />
        </div>
        <Tabs defaultValue="sign-in" className="gap-4">
          <TabsList className="w-full">
            <TabsTrigger value="sign-in">Đăng nhập</TabsTrigger>
            <TabsTrigger value="sign-up">Đăng ký</TabsTrigger>
          </TabsList>

          <TabsContent value="sign-in">
            <Card>
              <CardHeader>
                <CardTitle>Đăng nhập</CardTitle>
                <CardDescription>Dành cho nhân viên resort.</CardDescription>
              </CardHeader>
              <CardContent>
                <LoginForm />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sign-up">
            <Card>
              <CardHeader>
                <CardTitle>Đăng ký tài khoản nhân viên</CardTitle>
                <CardDescription>
                  Tự nhập email, mật khẩu và chọn vai trò. Quản lý sẽ duyệt
                  trước khi bạn đăng nhập được.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SignUpForm />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}
