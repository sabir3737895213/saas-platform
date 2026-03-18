import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Smartphone, Wifi, WifiOff, RefreshCw, CheckCircle, Loader2, Server, HardDrive, AlertTriangle, Info, Phone, KeyRound, Copy } from "lucide-react";
import { Input } from "@/components/ui/input";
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

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m < 60) return `${m}m ${s}s`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return `${h}h ${rm}m`;
}

function formatBytes(bytes: number | null): string | null {
  if (bytes === null || bytes === undefined) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

  // ── Pairing code state ──────────────────────────────────────────────────────
  const [pairingMode, setPairingMode] = useState(false);
  const [pairingPhone, setPairingPhone] = useState("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);

  const pairingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/whatsapp/request-pairing-code", { phoneNumber: pairingPhone });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any).error ?? "Failed to get pairing code");
      return body as { code: string };
    },
    onSuccess: (data) => {
      setPairingCode(data.code);
      setActive(true);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/whatsapp/status"] });
    },
    onError: (e: any) => toast({ title: "Pairing code failed", description: e.message, variant: "destructive" }),
  });

  const { data: qrData } = useQuery<QrResponse>({
    queryKey: ["/api/tenant/whatsapp/qr"],
    refetchInterval: 2000,
    enabled: active && !isConnected,
    staleTime: 0,
  });

  useEffect(() => {
    if (isConnected && active) {
      toast({
        title: isSimulated ? "DEV simulation connected" : t("whatsapp.connected"),
        description: isSimulated
          ? "Simulated session — not a real WhatsApp connection."
          : `${t("common.phone") ?? "Phone"}: ${statusData?.phone ?? ""}`,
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
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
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
      toast({ title: t("whatsapp.disconnectedToast"), description: t("whatsapp.disconnectedToastDesc") });
    },
    onError: (e: any) => toast({ title: t("common.error"), description: e.message, variant: "destructive" }),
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

  const statusLabel = isConnected && isSimulated
    ? "Dev Simulation"
    : isConnected
    ? t("whatsapp.connected")
    : isScanning
    ? t("whatsapp.waitingForScan")
    : isReconnecting
    ? t("whatsapp.connecting")
    : t("whatsapp.disconnected");

  const badgeLabel = isConnected && isSimulated
    ? "🟡 Simulated"
    : isConnected
    ? `🟢 ${t("whatsapp.online")}`
    : isScanning
    ? `🟡 ${t("whatsapp.scanning")}`
    : isReconnecting
    ? `🔵 ${t("whatsapp.connecting")}`
    : `🔴 ${t("whatsapp.offline")}`;

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">{t("whatsapp.title")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t("whatsapp.pageSubtitle")}
        </p>
      </div>

      {/* Status Card */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="w-4 h-4" /> {t("whatsapp.connectionStatus")}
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
                    {statusLabel}
                  </p>
                  <Badge
                    variant={isConnected ? "default" : (isScanning || isReconnecting) ? "secondary" : "outline"}
                    className={isConnected && !isSimulated ? "bg-green-600 text-white" : isConnected && isSimulated ? "bg-amber-500 text-white" : ""}
                    data-testid="badge-wa-status"
                  >
                    {badgeLabel}
                  </Badge>
                  {isSimulated && (
                    <Badge className="bg-amber-500 text-white text-[10px] font-bold tracking-wide" data-testid="badge-dev-sim">
                      DEV SIM
                    </Badge>
                  )}
                </div>
                {isConnected && !isSimulated && statusData?.phone ? (
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {t("common.phone") ?? "Phone"}: <strong className="text-foreground" data-testid="text-wa-phone">{statusData.phone}</strong>
                    </p>
                  </div>
                ) : isConnected && isSimulated ? (
                  <p className="text-sm text-amber-600 dark:text-amber-400" data-testid="text-sim-no-number">
                    No real WhatsApp number connected — simulation only
                  </p>
                ) : isScanning && isSimulated ? (
                  <p className="text-sm text-muted-foreground">
                    Dev simulation active — auto-connects in <strong>{simCountdown ?? "…"}s</strong>
                  </p>
                ) : isScanning ? (
                  <p className="text-sm text-muted-foreground">{t("whatsapp.connectDesc")}</p>
                ) : isReconnecting ? (
                  <div className="space-y-0.5">
                    <p className="text-sm text-muted-foreground">{t("whatsapp.connectingDesc")}</p>
                    <p className="text-xs text-muted-foreground/70 italic" data-testid="text-reconnect-hint">{t("whatsapp.stuckReconnectHint")}</p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("whatsapp.noSession")}</p>
                )}
              </div>
            </div>

            {/* Disconnected recovery hint — shown only when fully disconnected and not yet started */}
            {!active && !isConnected && (
              <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-4 py-3" data-testid="banner-disconnected-hint">
                <Info className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">{t("whatsapp.disconnectedHint")}</p>
              </div>
            )}

            {/* Connection panel — QR or pairing code, shown while not connected */}
            {active && !isConnected && (
              <div className="flex flex-col items-center py-6 gap-4 border rounded-xl bg-muted/20">
                {isSimulated && (
                  <div className="w-full px-4">
                    <div className="rounded-lg border border-amber-400/40 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-center space-y-1" data-testid="banner-dev-sim">
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-widest">⚠ DEV SIMULATION</p>
                      <p className="text-xs text-amber-700/80 dark:text-amber-400/80">Real WhatsApp QR is not available in this environment. Use <strong>Pairing Code</strong> for a real connection on Replit.</p>
                    </div>
                  </div>
                )}

                {/* Mode toggle — only shown before pairing code is received */}
                {!pairingCode && (
                  <div className="flex rounded-lg border overflow-hidden" data-testid="toggle-connection-mode">
                    <button
                      onClick={() => setPairingMode(false)}
                      className={`px-4 py-1.5 text-sm font-medium transition-colors ${!pairingMode ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:bg-muted"}`}
                      data-testid="button-mode-qr"
                    >
                      QR Code
                    </button>
                    <button
                      onClick={() => { setPairingMode(true); setPairingCode(null); }}
                      className={`px-4 py-1.5 text-sm font-medium transition-colors ${pairingMode ? "bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground hover:bg-muted"}`}
                      data-testid="button-mode-pairing"
                    >
                      Pairing Code
                    </button>
                  </div>
                )}

                {/* ── QR mode ── */}
                {!pairingMode && !pairingCode && (
                  <>
                    {qrData?.qrDataUrl ? (
                      <>
                        {isSimulated ? (
                          <p className="text-sm font-medium text-muted-foreground">Simulated QR — for UI testing only</p>
                        ) : (
                          <div className="w-full px-4 space-y-1.5" data-testid="scan-steps">
                            {([
                              t("whatsapp.scanStep1"),
                              t("whatsapp.scanStep2"),
                              t("whatsapp.scanStep3"),
                              t("whatsapp.scanStep4"),
                            ] as string[]).map((step, i) => (
                              <div key={i} className="flex items-center gap-2.5">
                                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                                  {i + 1}
                                </span>
                                <p className="text-sm text-muted-foreground">{step}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <img
                          src={qrData.qrDataUrl}
                          alt="WhatsApp QR Code"
                          className={`w-48 h-48 rounded-lg border bg-white p-2 ${isSimulated ? "border-amber-400 opacity-60" : "border-border"}`}
                          data-testid="img-wa-qr"
                        />
                        {isSimulated ? (
                          <p className="text-xs text-muted-foreground">{`Simulated connection in ${simCountdown ?? "…"}s…`}</p>
                        ) : (
                          <div className="text-center space-y-0.5">
                            <p className="text-xs text-muted-foreground">{t("whatsapp.qrRefreshes")}</p>
                            <p className="text-xs text-muted-foreground/60 italic" data-testid="text-qr-expiry">{t("whatsapp.qrExpiryHint")}</p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <Loader2 className="w-8 h-8 text-muted-foreground animate-spin" />
                        <p className="text-sm text-muted-foreground">
                          {isSimulated ? "Starting dev simulator…" : t("whatsapp.generatingQr")}
                        </p>
                      </>
                    )}
                  </>
                )}

                {/* ── Pairing code mode ── */}
                {pairingMode && !pairingCode && (
                  <div className="w-full px-4 space-y-4" data-testid="section-pairing-input">
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium">Your WhatsApp phone number</p>
                      <p className="text-xs text-muted-foreground">Include country code, digits only — e.g. <span className="font-mono">15551234567</span></p>
                      <div className="flex gap-2">
                        <Input
                          type="tel"
                          placeholder="15551234567"
                          value={pairingPhone}
                          onChange={(e) => setPairingPhone(e.target.value)}
                          className="flex-1"
                          data-testid="input-pairing-phone"
                        />
                        <Button
                          onClick={() => pairingMutation.mutate()}
                          disabled={pairingMutation.isPending || !pairingPhone.trim()}
                          data-testid="button-get-pairing-code"
                        >
                          {pairingMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                          <span className="ml-1.5">{pairingMutation.isPending ? "Requesting…" : "Get Code"}</span>
                        </Button>
                      </div>
                    </div>
                    <div className="rounded-lg bg-muted/40 border px-4 py-3 space-y-1.5">
                      <p className="text-xs font-semibold text-foreground/70 uppercase tracking-wide">How to use</p>
                      {[
                        "Open WhatsApp on your phone",
                        "Go to Settings → Linked Devices → Link a Device",
                        'Tap "Link with phone number instead"',
                        "Enter the 8-digit code shown here",
                      ].map((step, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <span className="w-4 h-4 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                          <p className="text-xs text-muted-foreground">{step}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── Pairing code display ── */}
                {pairingCode && (
                  <div className="w-full px-4 space-y-4 text-center" data-testid="section-pairing-code">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Enter this code in WhatsApp</p>
                      <p className="text-xs text-muted-foreground">Settings → Linked Devices → Link a Device → Link with phone number instead</p>
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <span
                        className="text-4xl font-mono font-bold tracking-[0.3em] text-primary select-all"
                        data-testid="text-pairing-code"
                      >
                        {pairingCode}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => { navigator.clipboard.writeText(pairingCode); toast({ title: "Code copied" }); }}
                        data-testid="button-copy-code"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">Waiting for you to enter the code in WhatsApp…</p>
                    <button
                      className="text-xs text-muted-foreground underline underline-offset-2"
                      onClick={() => { setPairingCode(null); setPairingPhone(""); }}
                      data-testid="button-request-new-code"
                    >
                      Request a new code
                    </button>
                  </div>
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
                  {t("whatsapp.connectWhatsApp")}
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
                  {t("whatsapp.refreshQr")}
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
                  {t("whatsapp.disconnect")}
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

      {/* How It Works Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("whatsapp.howItWorks")}</CardTitle>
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
                t("whatsapp.connectWhatsApp") + " — starts a Baileys session and generates a real QR code",
                t("whatsapp.connectDesc"),
                "Scan the QR — status updates to Connected automatically within seconds",
                "Once connected, the AI bot auto-replies using your configured model",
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
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Server className="w-4 h-4" />
            {t("whatsapp.worker_status")}
          </CardTitle>
          <CardDescription>{t("whatsapp.backup_status")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Worker health warning */}
          {healthData && !healthData.ok && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/20 dark:border-red-800 px-3 py-3" data-testid="banner-worker-health-warning">
              <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-red-700 dark:text-red-400">{t("whatsapp.workerHealthWarning")}</p>
                <p className="text-xs text-red-600/80 dark:text-red-400/70" data-testid="text-worker-health-action">{t("whatsapp.workerHealthAction")}</p>
              </div>
            </div>
          )}

          {/* Health stats */}
          <div className="grid grid-cols-3 gap-3" data-testid="worker-health-stats">
            {healthData ? (
              <>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">{t("whatsapp.workerUptime")}</p>
                  <p className="text-sm font-semibold" data-testid="text-worker-uptime">{formatUptime(healthData.uptime)}</p>
                </div>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">{t("whatsapp.workerMemory")}</p>
                  <p className="text-sm font-semibold" data-testid="text-worker-memory">{healthData.memoryMB} MB</p>
                </div>
                <div className="rounded-lg bg-muted/40 px-3 py-2 text-center">
                  <p className="text-xs text-muted-foreground">{t("whatsapp.workerSessions")}</p>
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
              <span className="flex items-center gap-2 flex-wrap">
                <span>
                  {t("whatsapp.last_backup")}:{" "}
                  <span className="text-foreground font-medium" data-testid="text-last-backup-time">
                    {new Date(backupData.lastBackupAt).toLocaleString()}
                  </span>
                </span>
                {formatBytes(backupData.lastBackupSize) && (
                  <span className="text-xs text-muted-foreground/70" data-testid="text-backup-size">
                    · {t("whatsapp.backupSize")}: {formatBytes(backupData.lastBackupSize)}
                  </span>
                )}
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
