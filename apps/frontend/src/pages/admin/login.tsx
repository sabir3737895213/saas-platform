import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ShieldCheck, Loader2 } from "lucide-react";
import { adminApiClient } from "@/services/api-client";
import { useAuthStore } from "@/store/auth";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const schema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

export default function AdminLogin() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const store = useAuthStore();
  const isAlreadyAdmin = useAuthStore((s) => s.isAdmin());

  if (isAlreadyAdmin) return <Navigate to="/admin" replace />;

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  const fillDemo = () => {
    form.setValue("email", "admin@whatsdash.com");
    form.setValue("password", "admin1234");
  };

  const handleSubmit = async (data: z.infer<typeof schema>) => {
    try {
      const res = await adminApiClient.post("/api/admin/login", data, { skipRedirectOn401: true });
      const body = await res.json();
      store.setAdminToken(body.token);
      store.setToken("");
      queryClient.clear();
      navigate("/admin", { replace: true });
    } catch (e: any) {
      let msg = e.message ?? "";
      try { msg = JSON.parse(msg.replace(/^\d+: /, "")).error ?? msg; } catch {}
      toast({ title: "Login failed", description: msg, variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-3">
          <div className="flex items-center justify-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-destructive flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-destructive-foreground" />
            </div>
            <span className="text-2xl font-bold">WhatsDash</span>
          </div>
          <p className="text-muted-foreground text-sm">Admin portal — restricted access</p>
          <button
            onClick={fillDemo}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-muted hover:bg-muted/80 transition-colors duration-200 text-xs font-medium"
            data-testid="button-fill-admin-demo"
          >
            Fill demo credentials →
          </button>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Admin Sign In</CardTitle>
            <CardDescription>Enter your admin credentials to continue</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <FormField control={form.control} name="email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Admin Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="admin@whatsdash.com" data-testid="input-admin-email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="password" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" data-testid="input-admin-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button
                  type="submit"
                  className="w-full transition-colors duration-200"
                  disabled={form.formState.isSubmitting}
                  data-testid="button-admin-login-submit"
                >
                  {form.formState.isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                  Sign In as Admin
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Demo: <span className="font-mono">admin@whatsdash.com</span> / <span className="font-mono">admin1234</span>
        </p>
      </div>
    </div>
  );
}
