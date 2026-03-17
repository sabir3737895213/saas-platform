import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect } from "react";
import { Building2, Mail, Save, Loader2, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import type { Tenant } from "@shared/schema";

const settingsSchema = z.object({
  name:  z.string().min(1, "Business name is required"),
  email: z.string().email("Invalid email"),
});
type SettingsForm = z.infer<typeof settingsSchema>;

export default function Settings() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const store = useAuthStore();

  const { data: tenant, isLoading } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });

  const form = useForm<SettingsForm>({
    resolver: zodResolver(settingsSchema),
    defaultValues: { name: "", email: "" },
  });

  useEffect(() => {
    if (tenant) form.reset({ name: tenant.name ?? "", email: tenant.email ?? "" });
  }, [tenant]);

  const saveMutation = useMutation({
    mutationFn: async (data: SettingsForm) => {
      const res = await apiRequest("PATCH", "/api/tenant", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant"] });
      toast({ title: t("settings.savedTitle"), description: t("settings.savedDesc") });
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t("settings.title")}</h1>
        <p className="text-muted-foreground text-sm mt-1">{t("settings.subtitle")}</p>
      </div>

      {/* Organization */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" /> {t("settings.orgTitle")}
          </CardTitle>
          <CardDescription className="text-xs">{t("settings.orgDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit((d) => saveMutation.mutate(d))} className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">{t("settings.fieldBusinessName")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Building2 className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input placeholder="Acme Corp" className="ps-9 bg-muted/30 border-border/60" data-testid="input-business-name" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">{t("settings.fieldEmail")}</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input placeholder="hello@business.com" className="ps-9 bg-muted/30 border-border/60" data-testid="input-email" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="bg-primary hover:bg-primary/90 text-white"
                  data-testid="button-save-settings"
                >
                  {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin me-2" /> : <Save className="w-4 h-4 me-2" />}
                  {t("settings.saveChanges")}
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      {/* Account info */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" /> {t("settings.accountTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between py-3 border-b border-border/40">
            <div>
              <p className="text-sm font-medium">{t("settings.fieldPlan")}</p>
              <p className="text-xs text-muted-foreground">{t("settings.fieldPlanDesc")}</p>
            </div>
            <Badge className="bg-primary/20 text-primary border-primary/30">{tenant?.plan ?? "—"}</Badge>
          </div>
          <div className="flex items-center justify-between py-3 border-b border-border/40">
            <div>
              <p className="text-sm font-medium">{t("settings.fieldTenantId")}</p>
              <p className="text-xs text-muted-foreground">{t("settings.fieldTenantDesc")}</p>
            </div>
            <code className="text-xs bg-muted/60 px-2 py-1 rounded text-muted-foreground">{tenant?.id?.slice(0, 8) ?? "—"}…</code>
          </div>
          <div className="flex items-center justify-between py-3">
            <div>
              <p className="text-sm font-medium text-destructive">{t("settings.dangerZone")}</p>
              <p className="text-xs text-muted-foreground">{t("settings.dangerDesc")}</p>
            </div>
            <Button variant="outline" size="sm" className="border-destructive/40 text-destructive hover:bg-destructive/10" disabled>
              {t("settings.deleteAccount")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
