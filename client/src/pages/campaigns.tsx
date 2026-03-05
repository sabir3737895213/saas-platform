import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { insertCampaignSchema, type Campaign, type Instance, type Template, type Contact } from "@shared/schema";
import { z } from "zod";
import { Plus, Megaphone, Play, Trash2, Users, Clock, CheckCircle2, XCircle, BarChart3 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow, format } from "date-fns";

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "secondary",
  running: "default",
  completed: "outline",
  failed: "destructive",
};

const statusIcon: Record<string, React.ElementType> = {
  draft: Clock,
  running: Play,
  completed: CheckCircle2,
  failed: XCircle,
};

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  instanceId: z.string().min(1, "Instance is required"),
  templateId: z.string().optional(),
  contactIds: z.array(z.string()).min(1, "Select at least one contact"),
});

export default function Campaigns() {
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [detailCampaign, setDetailCampaign] = useState<Campaign | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: campaigns, isLoading } = useQuery<Campaign[]>({ queryKey: ["/api/campaigns"] });
  const { data: instances } = useQuery<Instance[]>({ queryKey: ["/api/instances"] });
  const { data: templates } = useQuery<Template[]>({ queryKey: ["/api/templates"] });
  const { data: contacts } = useQuery<Contact[]>({ queryKey: ["/api/contacts"] });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", instanceId: "", templateId: "", contactIds: [] },
  });

  const createMutation = useMutation({
    mutationFn: (data: z.infer<typeof formSchema>) => apiRequest("POST", "/api/campaigns", {
      name: data.name,
      instanceId: data.instanceId,
      templateId: data.templateId || undefined,
      status: "draft",
      contactIds: data.contactIds,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      setCreateOpen(false);
      form.reset();
      toast({ title: "Campaign created" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const launchMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/campaigns/${id}/launch`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      toast({ title: "Campaign launched!", description: "Messages are being sent." });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] }), 4000);
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/campaigns/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      setDeleteId(null);
      toast({ title: "Campaign deleted" });
    },
  });

  const selectedContactIds = form.watch("contactIds");

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Campaigns</h1>
          <p className="text-muted-foreground text-sm mt-1">Send bulk messages to your contacts</p>
        </div>
        <Button onClick={() => { form.reset(); setCreateOpen(true); }} data-testid="button-create-campaign">
          <Plus className="w-4 h-4 mr-2" /> New Campaign
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-52" />)}
        </div>
      ) : !campaigns?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Megaphone className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">No campaigns yet</p>
          <p className="text-sm mb-6">Create your first campaign to send bulk messages</p>
          <Button onClick={() => { form.reset(); setCreateOpen(true); }} data-testid="button-create-campaign-empty">
            <Plus className="w-4 h-4 mr-2" /> New Campaign
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {campaigns.map(c => {
            const StatusIcon = statusIcon[c.status] ?? Clock;
            const total = c.totalRecipients ?? 0;
            const success = c.successCount ?? 0;
            const fail = c.failCount ?? 0;
            const progress = total > 0 ? Math.round(((success + fail) / total) * 100) : 0;
            return (
              <Card key={c.id} className="hover-elevate flex flex-col" data-testid={`card-campaign-${c.id}`}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-sm font-semibold truncate">{c.name}</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {c.createdAt ? formatDistanceToNow(new Date(c.createdAt), { addSuffix: true }) : ""}
                    </p>
                  </div>
                  <Badge variant={statusVariant[c.status] ?? "secondary"} className="capitalize text-xs flex items-center gap-1">
                    <StatusIcon className="w-3 h-3" />
                    {c.status}
                  </Badge>
                </CardHeader>
                <CardContent className="flex flex-col flex-1 gap-4">
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <Users className="w-4 h-4 flex-shrink-0" />
                    <span>{total} recipients</span>
                  </div>

                  {(c.status === "completed" || c.status === "running") && total > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-chart-2">{success} sent</span>
                        {fail > 0 && <span className="text-destructive">{fail} failed</span>}
                      </div>
                      <Progress value={progress} className="h-1.5" />
                    </div>
                  )}

                  <div className="flex gap-2 mt-auto">
                    {c.status === "draft" && (
                      <Button
                        size="sm"
                        onClick={() => launchMutation.mutate(c.id)}
                        disabled={launchMutation.isPending}
                        className="flex-1"
                        data-testid={`button-launch-campaign-${c.id}`}
                      >
                        <Play className="w-3.5 h-3.5 mr-1.5" />
                        Launch
                      </Button>
                    )}
                    {c.status === "completed" && (
                      <Button size="sm" variant="outline" className="flex-1" onClick={() => setDetailCampaign(c)} data-testid={`button-view-campaign-${c.id}`}>
                        <BarChart3 className="w-3.5 h-3.5 mr-1.5" />
                        Results
                      </Button>
                    )}
                    {c.status === "running" && (
                      <Button size="sm" variant="secondary" className="flex-1" disabled>
                        <Play className="w-3.5 h-3.5 mr-1.5 animate-pulse" />
                        Running…
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" onClick={() => setDeleteId(c.id)} data-testid={`button-delete-campaign-${c.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Campaign</DialogTitle>
            <DialogDescription>Create a broadcast campaign to send messages to multiple contacts.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Campaign Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Summer Promo 2025" data-testid="input-campaign-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="instanceId" render={({ field }) => (
                <FormItem>
                  <FormLabel>WhatsApp Instance</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger data-testid="select-campaign-instance">
                        <SelectValue placeholder="Select instance" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {instances?.map(i => (
                        <SelectItem key={i.id} value={i.id}>{i.name} {i.status === "connected" ? "" : "(disconnected)"}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="templateId" render={({ field }) => (
                <FormItem>
                  <FormLabel>Message Template (optional)</FormLabel>
                  <Select value={field.value ?? ""} onValueChange={v => field.onChange(v || undefined)}>
                    <FormControl>
                      <SelectTrigger data-testid="select-campaign-template">
                        <SelectValue placeholder="Select template" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {templates?.map(t => (
                        <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="contactIds" render={() => (
                <FormItem>
                  <FormLabel>Recipients ({selectedContactIds.length} selected)</FormLabel>
                  <div className="border rounded-md max-h-48 overflow-y-auto p-2 space-y-1">
                    {!contacts?.length ? (
                      <p className="text-sm text-muted-foreground p-2">No contacts available. Add contacts first.</p>
                    ) : contacts.map(c => (
                      <div key={c.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover-elevate cursor-pointer" onClick={() => {
                        const current = form.getValues("contactIds");
                        if (current.includes(c.id)) {
                          form.setValue("contactIds", current.filter(id => id !== c.id));
                        } else {
                          form.setValue("contactIds", [...current, c.id]);
                        }
                      }} data-testid={`checkbox-contact-${c.id}`}>
                        <Checkbox checked={selectedContactIds.includes(c.id)} readOnly />
                        <span className="text-sm">{c.name}</span>
                        <span className="text-xs text-muted-foreground ml-auto">{c.phone}</span>
                      </div>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-campaign">
                  {createMutation.isPending ? "Creating…" : "Create Campaign"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailCampaign} onOpenChange={() => setDetailCampaign(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailCampaign?.name}</DialogTitle>
            <DialogDescription>Campaign results</DialogDescription>
          </DialogHeader>
          {detailCampaign && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <Card><CardContent className="p-4 text-center">
                  <p className="text-2xl font-bold">{detailCampaign.totalRecipients}</p>
                  <p className="text-xs text-muted-foreground mt-1">Total</p>
                </CardContent></Card>
                <Card><CardContent className="p-4 text-center">
                  <p className="text-2xl font-bold text-chart-2">{detailCampaign.successCount}</p>
                  <p className="text-xs text-muted-foreground mt-1">Delivered</p>
                </CardContent></Card>
                <Card><CardContent className="p-4 text-center">
                  <p className="text-2xl font-bold text-destructive">{detailCampaign.failCount}</p>
                  <p className="text-xs text-muted-foreground mt-1">Failed</p>
                </CardContent></Card>
              </div>
              {(detailCampaign.totalRecipients ?? 0) > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Delivery rate</span>
                    <span>{Math.round(((detailCampaign.successCount ?? 0) / (detailCampaign.totalRecipients ?? 1)) * 100)}%</span>
                  </div>
                  <Progress value={Math.round(((detailCampaign.successCount ?? 0) / (detailCampaign.totalRecipients ?? 1)) * 100)} />
                </div>
              )}
              {detailCampaign.startedAt && (
                <p className="text-xs text-muted-foreground">
                  Sent: {format(new Date(detailCampaign.startedAt), "MMM d, yyyy 'at' h:mm a")}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Campaign?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete this campaign.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-campaign">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
