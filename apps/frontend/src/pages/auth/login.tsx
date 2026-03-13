import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Zap, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState<"login" | "register">("login");
  const store = useAuthStore();

  const loginSchema = z.object({
    email: z.string().email(t("auth.invalidEmail")),
    password: z.string().min(1, t("auth.passwordRequired")),
  });

  const registerSchema = z.object({
    name: z.string().min(1, "Business name is required"),
    email: z.string().email(t("auth.invalidEmail")),
    phone: z.string()
      .trim()
      .regex(/^\+?[\d\s\-().]+$/, "Phone must contain only digits, +, spaces, or dashes")
      .refine(v => v.replace(/\D/g, "").length >= 8, "Phone must contain at least 8 digits"),
    password: z.string().min(8, t("auth.passwordMin")),
    confirmPassword: z.string(),
  }).refine(d => d.password === d.confirmPassword, {
    message: t("auth.passwordsNoMatch"),
    path: ["confirmPassword"],
  });

  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", phone: "", password: "", confirmPassword: "" },
  });

  const parseError = (e: any): string => {
    const raw: string = e.message ?? "";
    const match = raw.match(/^\d+: (.+)$/);
    return match ? match[1] : raw;
  };

  const handleLogin = async (data: z.infer<typeof loginSchema>) => {
    try {
      const res = await apiRequest("POST", "/api/auth/login", data, { skipRedirectOn401: true });
      const body = await res.json();
      store.setToken(body.token);
      store.setAdminToken("");
      queryClient.clear();
      navigate("/dashboard");
    } catch (e: any) {
      let msg = parseError(e);
      try { msg = JSON.parse(msg).error ?? msg; } catch {}
      toast({ title: t("auth.loginFailed"), description: msg, variant: "destructive" });
    }
  };

  const handleRegister = async (data: z.infer<typeof registerSchema>) => {
    try {
      const res = await apiRequest("POST", "/api/auth/register", {
        name: data.name,
        email: data.email,
        phone: data.phone,
        password: data.password,
      }, { skipRedirectOn401: true });
      const body = await res.json();
      store.setToken(body.token);
      store.setAdminToken("");
      queryClient.clear();
      navigate("/onboarding");
    } catch (e: any) {
      let msg = parseError(e);
      try { msg = JSON.parse(msg).error ?? msg; } catch {}
      toast({ title: t("auth.registerFailed"), description: msg, variant: "destructive" });
    }
  };


  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
              <Zap className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-2xl font-bold">WhatsDash</span>
          </div>
          <p className="text-muted-foreground text-sm">WhatsApp AI business platform</p>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Welcome</CardTitle>
            <CardDescription>Sign in to your account or create a new one</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs value={tab} onValueChange={v => setTab(v as any)}>
              <TabsList className="w-full mb-4">
                <TabsTrigger value="login" className="flex-1" data-testid="tab-login">{t("auth.login")}</TabsTrigger>
                <TabsTrigger value="register" className="flex-1" data-testid="tab-register">{t("auth.register")}</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <Form {...loginForm}>
                  <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4">
                    <FormField control={loginForm.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.email")}</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="you@company.com" autoComplete="email" data-testid="input-login-email" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={loginForm.control} name="password" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.password")}</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="••••••••" autoComplete="current-password" data-testid="input-login-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={loginForm.formState.isSubmitting} data-testid="button-login-submit">
                      {loginForm.formState.isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                      {t("auth.login")}
                    </Button>
                  </form>
                </Form>
              </TabsContent>

              <TabsContent value="register">
                <Form {...registerForm}>
                  <form onSubmit={registerForm.handleSubmit(handleRegister)} className="space-y-4">
                    <FormField control={registerForm.control} name="name" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.businessName")}</FormLabel>
                        <FormControl>
                          <Input placeholder="Acme Inc." autoComplete="organization" data-testid="input-register-name" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={registerForm.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.email")}</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="you@company.com" autoComplete="email" data-testid="input-register-email" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={registerForm.control} name="phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone Number</FormLabel>
                        <FormControl>
                          <Input type="tel" placeholder="+1 234 567 8900" autoComplete="tel" data-testid="input-register-phone" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={registerForm.control} name="password" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.password")}</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Min. 8 characters" autoComplete="new-password" data-testid="input-register-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={registerForm.control} name="confirmPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("auth.confirmPassword")}</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Repeat password" autoComplete="new-password" data-testid="input-register-confirm" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={registerForm.formState.isSubmitting} data-testid="button-register-submit">
                      {registerForm.formState.isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                      {t("auth.register")}
                    </Button>
                  </form>
                </Form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
