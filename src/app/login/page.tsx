import type { Metadata } from "next";

import { LoginForm } from "@/app/login/login-form";
import { SignUpForm } from "@/app/login/sign-up-form";
import { Brand } from "@/components/manager/brand";
import { BrandBackdrop } from "@/components/manager/brand-scene";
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

export const metadata: Metadata = { title: "Đăng nhập · Retreat Tây Ninh" };

export default function LoginPage() {
  return (
    <main className="relative isolate flex flex-1 items-center justify-center px-4 pt-16 pb-40 sm:pb-48">
      <BrandBackdrop />
      <FestiveBackdrop />
      <div data-festive-surface="scene" className="absolute top-3 right-3">
        <FestiveMenu />
      </div>
      <div className="w-full max-w-sm animate-rise space-y-6 motion-reduce:animate-none">
        <div
          data-festive-surface="scene"
          className="flex flex-col items-center gap-4 text-center"
        >
          <Brand size="lg" />
          <p className="text-sm text-balance text-muted-foreground">
            Bảng quản lý dành cho đội ngũ resort.
          </p>
        </div>
        <Tabs defaultValue="sign-in" className="gap-4">
          <TabsList className="w-full bg-secondary/80">
            <TabsTrigger value="sign-in">Đăng nhập</TabsTrigger>
            <TabsTrigger value="sign-up">Đăng ký</TabsTrigger>
          </TabsList>

          <TabsContent value="sign-in">
            <Card className="shadow-lg shadow-brand-deep/5">
              <CardHeader>
                <CardTitle className="font-display text-xl">
                  Chào mừng trở lại
                </CardTitle>
                <CardDescription>Dành cho nhân viên resort.</CardDescription>
              </CardHeader>
              <CardContent>
                <LoginForm />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sign-up">
            <Card className="shadow-lg shadow-brand-deep/5">
              <CardHeader>
                <CardTitle className="font-display text-xl">
                  Đăng ký tài khoản nhân viên
                </CardTitle>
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
