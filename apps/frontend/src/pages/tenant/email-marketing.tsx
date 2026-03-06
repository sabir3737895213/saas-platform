import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Mail, Upload, Plus, Send, Trash2, BarChart2, Users, FileText, Calendar, CheckCircle, XCircle, Clock, AlertTriangle, FlaskConical,
} from "lucide-react";
import type { Tenant } from "@shared/schema";

interface EmailHealth { resendConfigured: boolean; fromEmailMasked: string | null; redisConfigured: boolean }

interface Contact { id: string; email: string; firstName: string | null; lastName: string | null; unsubscribedAt: string | null; createdAt: string | null }
interface Campaign { id: string; name: string; subject: string; content: string; status: string; scheduledAt: string | null; sentCount: number | null; failedCount: number | null; createdAt: string | null }
interface EmailLog { id: string; email: string; status: string; resendId: string | null; error: string | null; createdAt: string | null }
interface EmailStats { totalContacts: number; emailsSentThisMonth: number; campaignCount: number; monthlyLimit: number; plan: string }

const STATUS_COLORS: Record<string, string> = {
  DRAFT: "bg-slate-500/20 text-slate-300 border-slate-500/30",
  QUEUED: "bg-yellow-500/20 text-yellow-300 border-yellow-500/30",
  SCHEDULED: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  SENT: "bg-green-500/20 text-green-300 border-green-500/30",
  FAILED: "bg-red-500/20 text-red-300 border-red-500/30",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={`text-xs font-medium ${STATUS_COLORS[status] ?? ""}`} data-testid={`badge-status-${status}`}>
      {status}
    </Badge>
  );
}

export default function EmailMarketing() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("contacts");
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [showNewCampaign, setShowNewCampaign] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: tenant } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });
  const paymentVerified = tenant?.paymentVerified;

  const { data: health } = useQuery<EmailHealth>({
    queryKey: ["/api/tenant/email/health"],
    enabled: !!paymentVerified,
    refetchInterval: 30_000,
  });

  const testSendMutation = useMutation({
    mutationFn: () => apiRequest("POST", "/api/tenant/email/test-send"),
    onSuccess: async (res) => {
      const d = await res.json();
      toast({ title: "Test email sent", description: `Delivered to ${d.sentTo} (ID: ${d.resendId})` });
    },
    onError: (e: any) => toast({ title: "Test send failed", description: e.message, variant: "destructive" }),
  });

  const { data: stats, isLoading: statsLoading } = useQuery<EmailStats>({
    queryKey: ["/api/tenant/email/stats"],
    enabled: !!paymentVerified,
  });

  const { data: contacts, isLoading: contactsLoading } = useQuery<Contact[]>({
    queryKey: ["/api/tenant/email/contacts"],
    enabled: !!paymentVerified,
  });

  const { data: campaigns, isLoading: campaignsLoading } = useQuery<Campaign[]>({
    queryKey: ["/api/tenant/email/campaigns"],
    enabled: !!paymentVerified,
  });

  const { data: logs, isLoading: logsLoading } = useQuery<EmailLog[]>({
    queryKey: ["/api/tenant/email/campaigns", selectedCampaign?.id, "logs"],
    queryFn: () => fetch(`/api/tenant/email/campaigns/${selectedCampaign!.id}/logs`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    }).then((r) => r.json()),
    enabled: !!selectedCampaign && !!paymentVerified,
  });

  const importMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/tenant/email/contacts/import", {
        method: "POST",
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
        body: fd,
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error ?? "Import failed"); }
      return res.json();
    },
    onSuccess: (d) => {
      toast({ title: "Contacts imported", description: `${d.imported} imported, ${d.skipped} duplicates skipped` });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Import failed", description: e.message, variant: "destructive" }),
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/tenant/email/contacts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/contacts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const sendMutation = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `/api/tenant/email/campaigns/${id}/send`),
    onSuccess: () => {
      toast({ title: "Campaign queued", description: "Your emails are being sent" });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/stats"] });
    },
    onError: (e: any) => toast({ title: "Send failed", description: e.message, variant: "destructive" }),
  });

  const deleteCampaignMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/tenant/email/campaigns/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] }),
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  if (!paymentVerified) {
    return (
      <div className="p-6 flex items-center justify-center h-full">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-8 pb-8 space-y-4">
            <Mail className="w-12 h-12 mx-auto text-muted-foreground" />
            <h2 className="text-xl font-semibold">Email Marketing</h2>
            <p className="text-muted-foreground text-sm">Upgrade to PRO or BUSINESS to access email marketing features.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Email Marketing</h1>
          <p className="text-muted-foreground text-sm mt-1">Send targeted email campaigns to your contacts</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => testSendMutation.mutate()}
          disabled={testSendMutation.isPending || !health?.resendConfigured}
          className="shrink-0"
          data-testid="button-test-send"
        >
          <FlaskConical className="w-4 h-4 mr-2" />
          {testSendMutation.isPending ? "Sending…" : "Send Test Email"}
        </Button>
      </div>

      {/* Resend config banner */}
      {health && !health.resendConfigured && (
        <div
          className="flex items-start gap-3 p-4 border border-amber-500/20 bg-amber-500/10 rounded-lg"
          data-testid="banner-resend-unconfigured"
        >
          <AlertTriangle className="text-amber-400 h-5 w-5 mt-0.5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold text-amber-400">Email sending is not configured</p>
            <p className="text-muted-foreground mt-0.5">
              Add <code className="bg-amber-500/10 px-1 rounded text-amber-300">RESEND_API_KEY</code> and{" "}
              <code className="bg-amber-500/10 px-1 rounded text-amber-300">RESEND_FROM_EMAIL</code> in your Secrets to enable email delivery.
            </p>
          </div>
        </div>
      )}

      {health?.resendConfigured && health.fromEmailMasked && (
        <div
          className="flex items-center gap-2 px-3 py-2 border border-green-500/20 bg-green-500/10 rounded-lg text-sm text-green-400"
          data-testid="banner-resend-configured"
        >
          <CheckCircle className="w-4 h-4 shrink-0" />
          Resend configured — sending from <code className="ml-1 font-mono">{health.fromEmailMasked}</code>
          {health.redisConfigured && <span className="ml-2 text-xs text-muted-foreground">(BullMQ enabled)</span>}
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statsLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
        ) : (
          <>
            <Card data-testid="stat-total-contacts">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Users className="w-3.5 h-3.5" /> Contacts</div>
                <p className="text-2xl font-bold">{stats?.totalContacts ?? 0}</p>
              </CardContent>
            </Card>
            <Card data-testid="stat-emails-sent">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Send className="w-3.5 h-3.5" /> Sent this month</div>
                <p className="text-2xl font-bold">{stats?.emailsSentThisMonth ?? 0}</p>
              </CardContent>
            </Card>
            <Card data-testid="stat-monthly-limit">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><Mail className="w-3.5 h-3.5" /> Monthly limit</div>
                <p className="text-2xl font-bold">{stats?.monthlyLimit ?? 0}</p>
              </CardContent>
            </Card>
            <Card data-testid="stat-campaigns">
              <CardContent className="pt-5 pb-4">
                <div className="flex items-center gap-2 text-muted-foreground text-xs mb-1"><FileText className="w-3.5 h-3.5" /> Campaigns</div>
                <p className="text-2xl font-bold">{stats?.campaignCount ?? 0}</p>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="contacts" data-testid="tab-contacts">Contacts</TabsTrigger>
          <TabsTrigger value="campaigns" data-testid="tab-campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="analytics" data-testid="tab-analytics">Analytics</TabsTrigger>
        </TabsList>

        {/* ── Contacts Tab ───────────────────────────────────────────────────── */}
        <TabsContent value="contacts" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">{contacts?.length ?? 0} contacts</h2>
            <div className="flex gap-2">
              <input
                type="file"
                accept=".csv"
                ref={fileRef}
                className="hidden"
                data-testid="input-csv-file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) importMutation.mutate(f);
                  e.target.value = "";
                }}
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileRef.current?.click()}
                disabled={importMutation.isPending}
                data-testid="button-import-csv"
              >
                <Upload className="w-4 h-4 mr-2" />
                {importMutation.isPending ? "Importing…" : "Import CSV"}
              </Button>
            </div>
          </div>

          {contactsLoading ? (
            <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : !contacts?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <Upload className="w-8 h-8 mx-auto mb-3 opacity-40" />
                No contacts yet. Import a CSV file with email, first_name, last_name columns.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left px-4 py-2.5 font-medium">Email</th>
                      <th className="text-left px-4 py-2.5 font-medium">Name</th>
                      <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {contacts.map((c) => (
                      <tr key={c.id} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-contact-${c.id}`}>
                        <td className="px-4 py-2.5 font-mono text-xs">{c.email}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">
                          {[c.firstName, c.lastName].filter(Boolean).join(" ") || "—"}
                        </td>
                        <td className="px-4 py-2.5">
                          {c.unsubscribedAt ? (
                            <Badge variant="outline" className="text-xs bg-red-500/10 text-red-400 border-red-500/20">Unsubscribed</Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs bg-green-500/10 text-green-400 border-green-500/20">Active</Badge>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="w-7 h-7 text-muted-foreground hover:text-red-400"
                            onClick={() => deleteContactMutation.mutate(c.id)}
                            data-testid={`button-delete-contact-${c.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>

        {/* ── Campaigns Tab ──────────────────────────────────────────────────── */}
        <TabsContent value="campaigns" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">{campaigns?.length ?? 0} campaigns</h2>
            <Dialog open={showNewCampaign} onOpenChange={setShowNewCampaign}>
              <DialogTrigger asChild>
                <Button size="sm" data-testid="button-new-campaign">
                  <Plus className="w-4 h-4 mr-2" /> New Campaign
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Create Campaign</DialogTitle>
                </DialogHeader>
                <NewCampaignForm
                  onCreated={() => {
                    setShowNewCampaign(false);
                    queryClient.invalidateQueries({ queryKey: ["/api/tenant/email/campaigns"] });
                  }}
                />
              </DialogContent>
            </Dialog>
          </div>

          {campaignsLoading ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : !campaigns?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <FileText className="w-8 h-8 mx-auto mb-3 opacity-40" />
                No campaigns yet. Create your first email campaign.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {campaigns.map((c) => (
                <Card key={c.id} data-testid={`card-campaign-${c.id}`}>
                  <CardContent className="pt-4 pb-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium truncate" data-testid={`text-campaign-name-${c.id}`}>{c.name}</span>
                          <StatusBadge status={c.status} />
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{c.subject}</p>
                        <div className="flex gap-3 mt-1.5 text-xs text-muted-foreground">
                          {c.sentCount != null && c.sentCount > 0 && (
                            <span className="flex items-center gap-1"><CheckCircle className="w-3 h-3 text-green-400" />{c.sentCount} sent</span>
                          )}
                          {c.failedCount != null && c.failedCount > 0 && (
                            <span className="flex items-center gap-1"><XCircle className="w-3 h-3 text-red-400" />{c.failedCount} failed</span>
                          )}
                          {c.scheduledAt && (
                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(c.scheduledAt).toLocaleString()}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(c.status === "SENT" || c.status === "FAILED") && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-xs h-7"
                            onClick={() => { setSelectedCampaign(c); setActiveTab("analytics"); }}
                            data-testid={`button-view-logs-${c.id}`}
                          >
                            <BarChart2 className="w-3.5 h-3.5 mr-1" /> Logs
                          </Button>
                        )}
                        {(c.status === "DRAFT" || c.status === "SCHEDULED") && (
                          <Button
                            size="sm"
                            className="text-xs h-7"
                            onClick={() => sendMutation.mutate(c.id)}
                            disabled={sendMutation.isPending}
                            data-testid={`button-send-campaign-${c.id}`}
                          >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            {c.status === "SCHEDULED" ? "Send Now" : "Send"}
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="w-7 h-7 text-muted-foreground hover:text-red-400"
                          onClick={() => deleteCampaignMutation.mutate(c.id)}
                          disabled={c.status === "QUEUED"}
                          data-testid={`button-delete-campaign-${c.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── Analytics Tab ─────────────────────────────────────────────────── */}
        <TabsContent value="analytics" className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              className="flex h-8 text-sm rounded-md border border-input bg-background px-3 py-1 shadow-sm focus-visible:ring-1 focus-visible:ring-ring"
              value={selectedCampaign?.id ?? ""}
              onChange={(e) => {
                const c = campaigns?.find((x) => x.id === e.target.value) ?? null;
                setSelectedCampaign(c);
              }}
              data-testid="select-campaign-logs"
            >
              <option value="">-- Select a campaign --</option>
              {campaigns?.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {!selectedCampaign ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                <BarChart2 className="w-8 h-8 mx-auto mb-3 opacity-40" />
                Select a campaign to view delivery logs.
              </CardContent>
            </Card>
          ) : logsLoading ? (
            <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}</div>
          ) : !logs?.length ? (
            <Card>
              <CardContent className="pt-10 pb-10 text-center text-muted-foreground text-sm">
                No delivery logs yet for this campaign.
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left px-4 py-2.5 font-medium">Email</th>
                      <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      <th className="text-left px-4 py-2.5 font-medium">Resend ID</th>
                      <th className="text-left px-4 py-2.5 font-medium">Error</th>
                      <th className="text-left px-4 py-2.5 font-medium">Sent at</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-border last:border-0 hover:bg-muted/30" data-testid={`row-log-${l.id}`}>
                        <td className="px-4 py-2.5 font-mono text-xs">{l.email}</td>
                        <td className="px-4 py-2.5">
                          {l.status === "SENT" ? (
                            <span className="flex items-center gap-1 text-green-400 text-xs"><CheckCircle className="w-3 h-3" /> Sent</span>
                          ) : (
                            <span className="flex items-center gap-1 text-red-400 text-xs"><XCircle className="w-3 h-3" /> Failed</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{l.resendId ?? "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-red-400 max-w-xs truncate">{l.error ?? "—"}</td>
                        <td className="px-4 py-2.5 text-xs text-muted-foreground">
                          {l.createdAt ? new Date(l.createdAt).toLocaleString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function NewCampaignForm({ onCreated }: { onCreated: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", "/api/tenant/email/campaigns", {
        name,
        subject,
        content,
        ...(scheduledAt ? { scheduledAt } : {}),
      }),
    onSuccess: () => {
      toast({ title: "Campaign created" });
      onCreated();
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="space-y-4 mt-2">
      <div className="space-y-1.5">
        <Label htmlFor="camp-name">Campaign name</Label>
        <Input id="camp-name" placeholder="Black Friday Promo" value={name} onChange={(e) => setName(e.target.value)} data-testid="input-campaign-name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="camp-subject">Email subject</Label>
        <Input id="camp-subject" placeholder="Exclusive offer just for you!" value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="input-campaign-subject" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="camp-content">HTML content</Label>
        <Textarea
          id="camp-content"
          placeholder="<h1>Hello {{firstName}}</h1><p>Your offer awaits...</p>"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={6}
          className="font-mono text-xs"
          data-testid="input-campaign-content"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="camp-scheduled">Schedule (optional)</Label>
        <Input id="camp-scheduled" type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} data-testid="input-campaign-scheduled" />
      </div>
      <Button
        className="w-full"
        onClick={() => createMutation.mutate()}
        disabled={createMutation.isPending || !name || !subject || !content}
        data-testid="button-create-campaign"
      >
        {createMutation.isPending ? "Creating…" : "Create Campaign"}
      </Button>
    </div>
  );
}
