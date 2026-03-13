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
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Zap, Loader2, ArrowLeft } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { queryClient } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth";
import { useToast } from "@/hooks/use-toast";

type View = "auth" | "forgot-email" | "forgot-reset";

export default function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [view, setView] = useState<View>("auth");
  const [forgotEmailUsed, setForgotEmailUsed] = useState("");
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

  const forgotEmailSchema = z.object({
    email: z.string().email("Enter a valid email address"),
  });

  const resetPasswordSchema = z.object({
    code: z.string().length(6, "Enter the 6-digit code"),
    newPassword: z.string().min(8, t("auth.passwordMin")),
    confirmPassword: z.string(),
  }).refine(d => d.newPassword === d.confirmPassword, {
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

  const forgotEmailForm = useForm<z.infer<typeof forgotEmailSchema>>({
    resolver: zodResolver(forgotEmailSchema),
    defaultValues: { email: "" },
  });

  const resetPasswordForm = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { code: "", newPassword: "", confirmPassword: "" },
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

  const handleForgotEmail = async (data: z.infer<typeof forgotEmailSchema>) => {
    try {
      await apiRequest("POST", "/api/auth/forgot-password", { email: data.email }, { skipRedirectOn401: true });
    } catch {
      // Always advance — server also always returns ok (anti-enumeration)
    }
    setForgotEmailUsed(data.email);
    setView("forgot-reset");
  };

  const handleResetPassword = async (data: z.infer<typeof resetPasswordSchema>) => {
    try {
      await apiRequest("POST", "/api/auth/reset-password", {
        email: forgotEmailUsed,
        code: data.code,
        newPassword: data.newPassword,
      }, { skipRedirectOn401: true });
      toast({ title: "Password updated", description: "You can now log in with your new password." });
      resetPasswordForm.reset();
      forgotEmailForm.reset();
      setForgotEmailUsed("");
      setView("auth");
      setTab("login");
    } catch (e: any) {
      let msg = parseError(e);
      try { msg = JSON.parse(msg).error ?? msg; } catch {}
      toast({ title: "Reset failed", description: msg, variant: "destructive" });
    }
  };

  const goBackToAuth = () => {
    setView("auth");
    forgotEmailForm.reset();
    resetPasswordForm.reset();
    setForgotEmailUsed("");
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

          {/* ── Step A: enter email ── */}
          {view === "forgot-email" && (
            <>
              <CardHeader className="pb-2">
                <button
                  type="button"
                  onClick={goBackToAuth}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2 w-fit"
                  data-testid="button-back-to-login"
                >
                  <ArrowLeft className="w-3 h-3" /> Back to login
                </button>
                <CardTitle className="text-lg">Reset password</CardTitle>
                <CardDescription>Enter your account email. We'll send a 6-digit code.</CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...forgotEmailForm}>
                  <form onSubmit={forgotEmailForm.handleSubmit(handleForgotEmail)} className="space-y-4">
                    <FormField control={forgotEmailForm.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="you@company.com" autoComplete="email" data-testid="input-forgot-email" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={forgotEmailForm.formState.isSubmitting} data-testid="button-send-reset-code">
                      {forgotEmailForm.formState.isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                      Send reset code
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </>
          )}

          {/* ── Step B: enter code + new password ── */}
          {view === "forgot-reset" && (
            <>
              <CardHeader className="pb-2">
                <button
                  type="button"
                  onClick={() => setView("forgot-email")}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mb-2 w-fit"
                  data-testid="button-back-to-forgot-email"
                >
                  <ArrowLeft className="w-3 h-3" /> Back
                </button>
                <CardTitle className="text-lg">Enter code & new password</CardTitle>
                <CardDescription>
                  Code sent to <span className="font-medium text-foreground">{forgotEmailUsed}</span>. It expires in 15 minutes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Form {...resetPasswordForm}>
                  <form onSubmit={resetPasswordForm.handleSubmit(handleResetPassword)} className="space-y-4">
                    <FormField control={resetPasswordForm.control} name="code" render={({ field }) => (
                      <FormItem>
                        <FormLabel>6-digit code</FormLabel>
                        <FormControl>
                          <InputOTP maxLength={6} data-testid="input-reset-otp" {...field}>
                            <InputOTPGroup>
                              <InputOTPSlot index={0} />
                              <InputOTPSlot index={1} />
                              <InputOTPSlot index={2} />
                              <InputOTPSlot index={3} />
                              <InputOTPSlot index={4} />
                              <InputOTPSlot index={5} />
                            </InputOTPGroup>
                          </InputOTP>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={resetPasswordForm.control} name="newPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>New password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Min. 8 characters" autoComplete="new-password" data-testid="input-new-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={resetPasswordForm.control} name="confirmPassword" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Confirm new password</FormLabel>
                        <FormControl>
                          <Input type="password" placeholder="Repeat password" autoComplete="new-password" data-testid="input-confirm-new-password" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <Button type="submit" className="w-full" disabled={resetPasswordForm.formState.isSubmitting} data-testid="button-reset-password">
                      {resetPasswordForm.formState.isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                      Reset password
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </>
          )}

          {/* ── Auth: login + register tabs ── */}
          {view === "auth" && (
            <>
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
                            <div className="flex items-center justify-between">
                              <FormLabel>{t("auth.password")}</FormLabel>
                              <button
                                type="button"
                                onClick={() => setView("forgot-email")}
                                className="text-xs text-muted-foreground hover:text-foreground underline-offset-2 hover:underline"
                                data-testid="button-forgot-password"
                              >
                                Forgot password?
                              </button>
                            </div>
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
            </>
          )}

        </Card>
      </div>
    </div>
  );
}
