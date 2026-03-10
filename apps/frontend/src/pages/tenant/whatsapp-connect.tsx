import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Smartphone, Wifi, WifiOff, RefreshCw, CheckCircle, Loader2, Server, HardDrive } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { useState, useEffect } from "react";

interface WorkerHealth {
  ok: boolean;
  uptime: number;
  memoryMB: number;
  sessionsCount: number;
  time: string;
}

interface BackupStatus {
  ok: boolean;
  lastBackupAt: string | null;
  lastBackupSize: number | null;
  lastBackupStatus: string;
  backupExists: boolean;
}

type WAStatus = "CONNECTED" | "WAITING_FOR_SCAN" | "RECONNECTING" | "DISCONNECTED";

interface StatusResponse {
  status: WAStatus;
  phone: string | null;
  simulated?: boolean;
}

interface QrResponse {
  status: WAStatus;
  qr: string | null;
  qrDataUrl: string | null;
  phone?: string | null;
}

export default function WhatsApp() {
  const { toast } = useToast();
  const { t } = useTranslation();
  const [active, setActive] = useState(false);

  useEffect(() => {
    apiRequest("GET", "/api/tenant/whatsapp/status")
      .then((r) => r.json())
      .then((data: StatusResponse) => { if (data.status !== "DISCONNECTED") setActive(true); })
      .catch(() => {});
  }, []);

  const { data: statusData, isLoading: statusLoading } = useQuery<StatusResponse>({
    queryKey: ["/api/tenant/whatsapp/status"],
    refetchInterval: 2000,
    enabled: active,
  });

  const status: WAStatus = statusData?.status ?? "DISCONNECTED";
  const isConnected = status === "CONNECTED";
  const isScanning = status === "WAITING_FOR_SCAN";
  const isReconnecting = status === "RECONNECTING";
  const isSimulated = statusData?.simulated === true;
  const [simCountdown, setSimCountdown] = useState<number | null>(null);

  const { data: qrData } = useQuery<QrResponse>({
    queryKey: ["/api/tenant/whatsapp/qr"],
    refetchInterval: 2000,
    enabled: active && !isConnected,
    staleTime: 0,
  });

  useEffect(() => {
    if (isConnected && active) {
      toast({
        title: isSimulated ? "DEV simulation connected" : "WhatsApp connected!",
        description: isSimulated ? "Simulated session — not a real WhatsApp connection." : `Phone: ${statusData?.phone ?? ""}`,
      });
      setSimCountdown(null);
    }
  }, [isConnected]);

  useEffect(() => {
    if (!isSimulated || !isScanning) { setSimCountdown(null); return; }
    setSimCountdown(20);
    const id = setInterval(() => setSimCountdown((c) => (c !== null && c > 0 ? c - 1 : null)), 1000);
    return () => clearInterval(id);
  }, [isSimulated, isScanning]);

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/session/connect", {});
      return res.json();
    },
    onSuccess: () => {
      setActive(true);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/qr"] });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/session/disconnect", {});
      return res.json();
    },
    onSuccess: () => {
      setActive(false);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/status"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/qr"] });
      toast({ title: "Disconnected", description: "Your WhatsApp session has been closed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const { data: healthData } = useQuery<WorkerHealth>({
    queryKey: ["/api/tenant/whatsapp/health"],
    refetchInterval: 30_000,
  });

  const { data: backupData } = useQuery<BackupStatus>({
    queryKey: ["/api/tenant/whatsapp/session/backup/status"],
    refetchInterval: 30_000,
  });

  const backupMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/whatsapp/session/backup", {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/session/backup/status"] });
      toast({ title: t("common.success"), description: t("whatsapp.backup_status") });
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  const restoreMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/whatsapp/session/restore", {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/status"] });
      toast({ title: t("common.success"), description: t("whatsapp.restore_session") });
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
  });

  function handleConnect() {
    connectMutation.mutate();
  }

  function handleReconnect() {
    queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/qr"] });
    if (!active) {
      connectMutation.mutate();
    }
  }

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">WhatsApp Session</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Manage your WhatsApp connection powered by Baileys
        </p>
      </div>

      {/* Status Card */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="w-4 h-4" /> Connection Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-5">
            {/* Status banner */}
            <div className={`flex items-center gap-4 p-5 rounded-xl border transition-colors ${
              isConnected
                ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800"
                : isScanning
                ? "bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20 dark:border-yellow-800"
                : isReconnecting
                ? "bg-blue-50 border-blue-200 dark:bg-blue-950/20 dark:border-blue-800"
                : "bg-muted/40 border"
            }`}>
              <div className={`w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 ${
                isConnected ? "bg-green-100 dark:bg-green-900"
                : isScanning ? "bg-yellow-100 dark:bg-yellow-900"
                : isReconnecting ? "bg-blue-100 dark:bg-blue-900"
                : "bg-muted"
              }`}>
                {(isScanning || isReconnecting) ? (
                  <Loader2 className={`w-7 h-7 animate-spin ${isScanning ? "text-yellow-600 dark:text-yellow-400" : "text-blue-600 dark:text-blue-400"}`} />
                ) : isConnected ? (
                  <Wifi className="w-7 h-7 text-green-600 dark:text-green-400" />
                ) : (
                  <WifiOff className="w-7 h-7 text-muted-foreground" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <p className="font-semibold" data-testid="text-wa-status">
                    {isConnected ? "Connected" : isScanning ? "Waiting for Scan" : isReconnecting ? "Connecting…" : "Disconnected"}
                  </p>
                  <Badge
                    variant={isConnected ? "default" : (isScanning || isReconnecting) ? "secondary" : "outline"}
                    className={isConnected ? "bg-green-600 text-white" : ""}
                    data-testid="badge-wa-status"
                  >
                    {isConnected ? "🟢 Online" : isScanning ? "🟡 Scanning" : isReconnecting ? "🔵 Connecting" : "🔴 Offline"}
                  </Badge>
                  {isSimulated && (
                    <Badge className="bg-amber-500 text-white text-[10px] font-bold tracking-wide" data-testid="badge-dev-sim">
                      DEV SIM
                    </Badge>
                  )}
                </div>
                {isConnected && statusData?.phone ? (
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Phone: <strong className="text-foreground" data-testid="text-wa-phone">{statusData.phone}</strong>
                    </p>
                    {isSimulated && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">Simulated session — not a real WhatsApp connection</p>
                    )}
                  </div>
                ) : isScanning && isSimulated ? (
                  <p className="text-sm text-muted-foreground">
                    Dev simulation active — auto-connects in <strong>{simCountdown ?? "…"}s</strong>
                  </p>
                ) : isScanning ? (
                  <p className="text-sm text-muted-foreground">Open WhatsApp → Linked Devices → Link a Device</p>
                ) : isReconnecting ? (
                  <p className="text-sm text-muted-foreground">Establishing connection to WhatsApp servers…</p>
                ) : (
                  <p className="text-sm text-muted-foreground">No active WhatsApp session</p>
                )}
              </div>
            </div>

            {/* QR Code panel — shown while waiting for scan */}
            {active && !isConnected && (
              <div className="flex flex-col items-center py-6 gap-4 border rounded-xl bg-muted/20">
                {isSimulated && (
                  <div className="w-full px-4">
                    <div className="rounded-lg border border-amber-400/40 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-center space-y-1" data-testid="banner-dev-sim">
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-widest">⚠ DEV SIMULATION</p>
                      <p className="text-xs text-amber-700/80 dark:text-amber-400/80">Real WhatsApp QR is not available in this environment. A real server with a non-datacenter IP is required in production.</p>
                    </div>
                  </div>
                )}
                {qrData?.qrDataUrl ? (
                  <>
                    <p className="text-sm font-medium text-muted-foreground">
                      {isSimulated ? "Simulated QR — for UI testing only" : "Scan this QR code with WhatsApp on your phone"}
                    </p>
                    <img
                      src={qrData.qrDataUrl}
                      alt="WhatsApp QR Code"
                      className={`w-48 h-48 rounded-lg border bg-white p-2 ${isSimulated ? "border-amber-400 opacity-60" : "border-border"}`}
                      data-testid="img-wa-qr"
                    />
                    <p className="text-xs text-muted-foreground">
                      {isSimulated
                        ? `Simulated connection in ${simCountdown ?? "…"}s…`
                        : "QR refreshes automatically"}
                    </p>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-8 h-8 text-muted-foreground animate-spin" />
                    <p className="text-sm text-muted-foreground">
                      {isSimulated ? "Starting dev simulator…" : "Generating QR code…"}
                    </p>
                  </>
                )}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-3 flex-wrap">
              {!active && !isConnected && (
                <Button
                  onClick={handleConnect}
                  disabled={connectMutation.isPending}
                  data-testid="button-connect-whatsapp"
                >
                  {connectMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Wifi className="w-4 h-4 mr-2" />
                  )}
                  Connect WhatsApp
                </Button>
              )}

              {active && !isConnected && (
                <Button
                  variant="outline"
                  onClick={handleReconnect}
                  disabled={connectMutation.isPending}
                  data-testid="button-reconnect-whatsapp"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Reconnect / Refresh QR
                </Button>
              )}

              {(isConnected || active) && (
                <Button
                  variant="destructive"
                  onClick={() => disconnectMutation.mutate()}
                  disabled={disconnectMutation.isPending}
                  data-testid="button-disconnect-whatsapp"
                >
                  <WifiOff className="w-4 h-4 mr-2" />
                  Disconnect
                </Button>
              )}

              {active && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/status"] });
                    queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/qr"] });
                  }}
                  data-testid="button-refresh-session"
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">How It Works</CardTitle>
          <CardDescription>
            {isSimulated
              ? "Running in DEV simulation mode — real WhatsApp is unavailable here"
              : "Powered by Baileys — the WhatsApp Web API library"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isSimulated ? (
            <>
              <div className="rounded-lg border border-amber-400/40 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 space-y-2">
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-widest">⚠ Dev Environment Limitations</p>
                <p className="text-sm text-amber-700/80 dark:text-amber-400/80">Real WhatsApp connections are blocked in Replit's datacenter by WhatsApp's servers (HTTP 405). This is expected.</p>
              </div>
              {[
                "In production, deploy on a VPS or cloud VM with a residential/non-datacenter IP",
                "The simulator generates a placeholder QR and auto-connects after 20 seconds",
                "The [DEV] phone number and session are fake — no real messages are sent or received",
                "AI token billing and credit logic behave normally; only the WhatsApp transport is simulated",
                "All other platform features (Devis, AI control, tenant management) work normally",
              ].map((text, i) => (
                <div key={i} className="flex items-start gap-3">
                  <CheckCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              ))}
            </>
          ) : (
            <>
              {[
                "Click 'Connect WhatsApp' to start a Baileys session and generate a real QR code",
                "Open WhatsApp on your phone → Settings → Linked Devices → Link a Device",
                "Scan the QR code — status updates to Connected automatically within seconds",
                "Once connected, the AI bot auto-replies to incoming messages using your configured model",
                "Token usage is tracked per message and deducted from your plan balance",
              ].map((text, i) => (
                <div key={i} className="flex items-start gap-3">
                  <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-muted-foreground">{text}</p>
                </div>
              ))}
            </>
          )}
        </CardContent>
      </Card>

      {/* Worker Health & Backup Card */}
      <Card className="border-slate-700 bg-slate-900/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Server className="w-4 h-4" />
            {t("whatsapp.worker_status")}
          </CardTitle>
          <CardDescription>{t("whatsapp.backup_status")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Health stats */}
          <div className="grid grid-cols-3 gap-3" data-testid="worker-health-stats">
            {healthData ? (
              <>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">Uptime</p>
                  <p className="text-sm font-semibold" data-testid="text-worker-uptime">{Math.floor(healthData.uptime)}s</p>
                </div>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">Memory</p>
                  <p className="text-sm font-semibold" data-testid="text-worker-memory">{healthData.memoryMB} MB</p>
                </div>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">Sessions</p>
                  <p className="text-sm font-semibold" data-testid="text-worker-sessions">{healthData.sessionsCount}</p>
                </div>
              </>
            ) : (
              <>
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
                <Skeleton className="h-12 rounded-lg" />
              </>
            )}
          </div>

          {/* Last backup info */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="backup-last-info">
            <HardDrive className="w-4 h-4 flex-shrink-0" />
            {backupData?.backupExists && backupData.lastBackupAt ? (
              <span>
                {t("whatsapp.last_backup")}:{" "}
                <span className="text-foreground font-medium" data-testid="text-last-backup-time">
                  {new Date(backupData.lastBackupAt).toLocaleString()}
                </span>
              </span>
            ) : (
              <span data-testid="text-backup-missing">{t("whatsapp.backup_missing")}</span>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex gap-2 flex-wrap">
            <Button
              size="sm"
              disabled={backupMutation.isPending || restoreMutation.isPending}
              onClick={() => backupMutation.mutate()}
              data-testid="button-backup-now"
            >
              {backupMutation.isPending ? <Loader2 className="w-3 h-3 mr-1.5 animate-spin" /> : <HardDrive className="w-3 h-3 mr-1.5" />}
              {t("whatsapp.backup_now")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={backupMutation.isPending || restoreMutation.isPending}
              onClick={() => restoreMutation.mutate()}
              data-testid="button-restore-session"
            >
              {restoreMutation.isPending ? <Loader2 className="w-3 h-3 mr-1.5 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1.5" />}
              {t("whatsapp.restore_session")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
