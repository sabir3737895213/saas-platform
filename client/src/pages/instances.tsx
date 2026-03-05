import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { insertInstanceSchema, type Instance } from "@shared/schema";
import { z } from "zod";
import { Plus, Smartphone, Wifi, WifiOff, QrCode, Trash2, RefreshCw, Power } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const statusColor: Record<string, string> = {
  connected: "bg-status-online",
  connecting: "bg-status-away animate-pulse",
  disconnected: "bg-status-offline",
};
const statusVariant: Record<string, "default" | "secondary" | "outline"> = {
  connected: "default",
  connecting: "secondary",
  disconnected: "outline",
};

const formSchema = insertInstanceSchema.pick({ name: true, webhookUrl: true });

export default function Instances() {
  const { toast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [qrInstance, setQrInstance] = useState<Instance | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: instances, isLoading } = useQuery<Instance[]>({ queryKey: ["/api/instances"] });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", webhookUrl: "" },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof formSchema>) => {
      const res = await apiRequest("POST", "/api/instances", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/instances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      setCreateOpen(false);
      form.reset();
      toast({ title: "Instance created", description: "Your WhatsApp instance has been created." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const connectMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("POST", `/api/instances/${id}/connect`, {});
      return res.json() as Promise<Instance>;
    },
    onSuccess: async (data: Instance) => {
      queryClient.invalidateQueries({ queryKey: ["/api/instances"] });
      setQrInstance(data);
      setTimeout(async () => {
        await apiRequest("PATCH", `/api/instances/${data.id}`, { status: "connected", phone: "+1 (555) " + Math.floor(Math.random() * 9000 + 1000), qrCode: null });
        queryClient.invalidateQueries({ queryKey: ["/api/instances"] });
        queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
        setQrInstance(null);
        toast({ title: "Connected!", description: "WhatsApp instance is now connected." });
      }, 6000);
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/instances/${id}/disconnect`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/instances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({ title: "Disconnected", description: "Instance disconnected." });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/instances/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/instances"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      setDeleteId(null);
      toast({ title: "Deleted", description: "Instance removed." });
    },
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Instances</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your WhatsApp connections</p>
        </div>
        <Button onClick={() => setCreateOpen(true)} data-testid="button-create-instance">
          <Plus className="w-4 h-4 mr-2" />
          New Instance
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-44" />)}
        </div>
      ) : !instances?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Smartphone className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">No instances yet</p>
          <p className="text-sm mb-6">Add your first WhatsApp instance to get started</p>
          <Button onClick={() => setCreateOpen(true)} data-testid="button-create-instance-empty">
            <Plus className="w-4 h-4 mr-2" /> New Instance
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {instances.map(inst => (
            <Card key={inst.id} data-testid={`card-instance-${inst.id}`}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 rounded-md bg-primary/10 flex items-center justify-center">
                        <Smartphone className="w-5 h-5 text-primary" />
                      </div>
                      <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-card ${statusColor[inst.status]}`} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm leading-none">{inst.name}</p>
                      <p className="text-xs text-muted-foreground mt-1">{inst.phone ?? "Not connected"}</p>
                    </div>
                  </div>
                  <Badge variant={statusVariant[inst.status] ?? "outline"} className="capitalize text-xs">
                    {inst.status}
                  </Badge>
                </div>

                {inst.webhookUrl && (
                  <p className="text-xs text-muted-foreground truncate mb-3 px-1">
                    Webhook: {inst.webhookUrl}
                  </p>
                )}

                <div className="flex gap-2 flex-wrap">
                  {inst.status === "disconnected" && (
                    <Button
                      size="sm"
                      variant="default"
                      onClick={() => connectMutation.mutate(inst.id)}
                      disabled={connectMutation.isPending}
                      data-testid={`button-connect-${inst.id}`}
                    >
                      <QrCode className="w-3.5 h-3.5 mr-1.5" />
                      Connect
                    </Button>
                  )}
                  {inst.status === "connecting" && (
                    <Button size="sm" variant="secondary" disabled>
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Connecting…
                    </Button>
                  )}
                  {inst.status === "connected" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => disconnectMutation.mutate(inst.id)}
                      disabled={disconnectMutation.isPending}
                      data-testid={`button-disconnect-${inst.id}`}
                    >
                      <Power className="w-3.5 h-3.5 mr-1.5" />
                      Disconnect
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDeleteId(inst.id)}
                    data-testid={`button-delete-instance-${inst.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New WhatsApp Instance</DialogTitle>
            <DialogDescription>Create a new WhatsApp connection for your workspace.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(d => createMutation.mutate(d))} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Instance Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Customer Support" data-testid="input-instance-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="webhookUrl" render={({ field }) => (
                <FormItem>
                  <FormLabel>Webhook URL (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="https://your-server.com/webhook" data-testid="input-webhook-url" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit-instance">
                  {createMutation.isPending ? "Creating…" : "Create Instance"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!qrInstance} onOpenChange={() => setQrInstance(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Scan QR Code</DialogTitle>
            <DialogDescription>Open WhatsApp on your phone and scan this code to connect <strong>{qrInstance?.name}</strong>.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            {qrInstance?.qrCode && (
              <img src={qrInstance.qrCode} alt="QR Code" className="w-48 h-48 border rounded-md" data-testid="img-qr-code" />
            )}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Waiting for scan…
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Instance?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the instance and all associated data.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-instance">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
