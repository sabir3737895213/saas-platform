import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { type Campaign } from "@shared/schema";
import { z } from "zod";
import { Plus, Megaphone, Play, Trash2, CheckCircle2, Clock, Loader2, Ban } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  message: z.string().min(10, "Message must be at least 10 characters"),
});

export default function Campaigns() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const statusConfig: Record<string, { label: string; color: "default" | "secondary" | "outline" | "destructive"; Icon: React.ElementType }> = {
    PENDING:   { label: t("campaigns.status.PENDING"),   color: "secondary",   Icon: Clock },
    RUNNING:   { label: t("campaigns.status.RUNNING"),   color: "default",     Icon: Loader2 },
    COMPLETED: { label: t("campaigns.status.COMPLETED"), color: "outline",     Icon: CheckCircle2 },
    FAILED:    { label: "Failed",                        color: "destructive", Icon: Ban },
  };

  const { data: campaigns, isLoading } = useQuery<Campaign[]>({ queryKey: ["/api/tenant/campaigns"] });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", message: "" },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof formSchema>) => {
      const res = await apiRequest("POST", "/api/tenant/campaigns", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/stats"] });
      setDialogOpen(false);
      form.reset();
      toast({ title: "Campaign created" });
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const runMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/tenant/campaigns/${id}/run`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/campaigns"] });
      toast({ title: "Campaign started", description: "Messages are being sent…" });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["/api/tenant/campaigns"] }), 6000);
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/tenant/campaigns/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/campaigns"] });
      setDeleteId(null);
      toast({ title: "Campaign deleted" });
    },
  });

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{t("campaigns.title")}</h1>
          <p className="text-muted-foreground text-sm mt-1">Broadcast messages to all customers at once</p>
        </div>
        <Button onClick={() => { form.reset(); setDialogOpen(true); }} data-testid="button-create-campaign">
          <Plus className="w-4 h-4 mr-2" /> {t("campaigns.create")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-4">{[1, 2, 3].map(i => <Skeleton key={i} className="h-32" />)}</div>
      ) : !campaigns?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Megaphone className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">{t("campaigns.empty")}</p>
          <p className="text-sm mb-6">Create your first broadcast campaign</p>
          <Button onClick={() => { form.reset(); setDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-2" /> {t("campaigns.create")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {campaigns.map(c => {
            const cfg = statusConfig[c.status] ?? statusConfig.PENDING;
            const { Icon } = cfg;
            const pct = c.tasks > 0 ? Math.round((c.completed / c.tasks) * 100) : 0;
            return (
              <Card key={c.id} data-testid={`card-campaign-${c.id}`}>
                <CardContent className="p-5">
                  <div className="flex items-start gap-4 flex-wrap sm:flex-nowrap">
                    <div className="flex-1 min-w-0 space-y-3">
                      <div className="flex items-center gap-3 flex-wrap">
                        <p className="font-semibold text-base" data-testid={`text-campaign-name-${c.id}`}>{c.name}</p>
                        <Badge variant={cfg.color} className="text-xs flex items-center gap-1">
                          <Icon className="w-3 h-3" /> {cfg.label}
                        </Badge>
                        {c.createdAt && (
                          <p className="text-xs text-muted-foreground">
                            {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                          </p>
                        )}
                      </div>
                      {c.message && (
                        <p className="text-sm text-muted-foreground line-clamp-2 bg-muted/40 px-3 py-2 rounded-md">
                          {c.message}
                        </p>
                      )}
                      {c.tasks > 0 && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs text-muted-foreground">
                            <span>{t("campaigns.progress")}</span>
                            <span className="tabular-nums">{c.completed}/{c.tasks} sent ({pct}%)</span>
                          </div>
                          <Progress value={pct} className="h-2" />
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2 flex-shrink-0 mt-1">
                      {c.status === "PENDING" && (
                        <Button size="sm" onClick={() => runMutation.mutate(c.id)} disabled={runMutation.isPending} data-testid={`button-run-campaign-${c.id}`}>
                          <Play className="w-3.5 h-3.5 mr-1.5" /> {t("campaigns.run")}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setDeleteId(c.id)} data-testid={`button-delete-campaign-${c.id}`}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("campaigns.create")}</DialogTitle>
            <DialogDescription>
              Create a broadcast campaign. Use <code className="bg-muted px-1 rounded text-xs">{"{name}"}</code> as a placeholder for the customer name.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("campaigns.name")}</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Summer Promo" data-testid="input-campaign-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="message" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("campaigns.message")}</FormLabel>
                  <FormControl>
                    <Textarea placeholder={`Hey {name}! ...`} rows={5} data-testid="input-campaign-message" {...field} />
                  </FormControl>
                  <FormDescription className="text-xs">
                    Use <code className="bg-muted px-1 rounded">{"{name}"}</code> to personalize each message.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>{t("common.cancel")}</Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-campaign">
                  {t("campaigns.create")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Campaign?</AlertDialogTitle>
            <AlertDialogDescription>This campaign will be permanently deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete">
              {t("campaigns.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
