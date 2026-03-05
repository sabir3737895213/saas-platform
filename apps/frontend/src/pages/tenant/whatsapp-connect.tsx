import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { type WhatsAppSession } from "@shared/schema";
import { Smartphone, Wifi, WifiOff, RefreshCw, CheckCircle, XCircle, Loader2, QrCode } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";

export default function WhatsApp() {
  const { toast } = useToast();
  const [connecting, setConnecting] = useState(false);
  const [pollInterval, setPollInterval] = useState<number | undefined>(undefined);

  const { data: session, isLoading, refetch } = useQuery<WhatsAppSession | null>({
    queryKey: ["/api/tenant/session"],
    refetchInterval: connecting ? 2000 : undefined,
  });

  useEffect(() => {
    if (connecting && session?.connected) {
      setConnecting(false);
      toast({ title: "WhatsApp connected!", description: `Phone: ${session.phone}` });
    }
  }, [session?.connected, connecting]);

  const connectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/session/connect", {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/session"] });
      setConnecting(true);
      toast({ title: "Scanning QR code…", description: "Your WhatsApp is connecting. This takes a few seconds." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/session/disconnect", {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/session"] });
      setConnecting(false);
      toast({ title: "Disconnected", description: "Your WhatsApp session has been closed." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const isConnected = session?.connected ?? false;
  const isConnecting = connecting && !isConnected;

  return (
    <div className="p-6 space-y-6 overflow-auto h-full max-w-2xl">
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
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-10 w-32" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className={`flex items-center gap-4 p-5 rounded-xl border ${
                isConnected ? "bg-green-50 border-green-200 dark:bg-green-950/20 dark:border-green-800" :
                isConnecting ? "bg-yellow-50 border-yellow-200 dark:bg-yellow-950/20 dark:border-yellow-800" :
                "bg-muted/40 border"
              }`}>
                <div className={`w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 ${
                  isConnected ? "bg-green-100 dark:bg-green-900" :
                  isConnecting ? "bg-yellow-100 dark:bg-yellow-900" :
                  "bg-muted"
                }`}>
                  {isConnecting ? (
                    <Loader2 className="w-7 h-7 text-yellow-600 dark:text-yellow-400 animate-spin" />
                  ) : isConnected ? (
                    <Wifi className="w-7 h-7 text-green-600 dark:text-green-400" />
                  ) : (
                    <WifiOff className="w-7 h-7 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-semibold">
                      {isConnecting ? "Connecting…" : isConnected ? "Connected" : "Disconnected"}
                    </p>
                    <Badge
                      variant={isConnected ? "default" : isConnecting ? "secondary" : "outline"}
                      className={`text-xs ${isConnected ? "bg-green-600" : ""}`}
                    >
                      {isConnecting ? "Pending" : isConnected ? "Online" : "Offline"}
                    </Badge>
                  </div>
                  {isConnected && session?.phone ? (
                    <p className="text-sm text-muted-foreground">Phone: <strong className="text-foreground">{session.phone}</strong></p>
                  ) : isConnecting ? (
                    <p className="text-sm text-muted-foreground">Waiting for QR code scan…</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No active WhatsApp session</p>
                  )}
                </div>
              </div>

              {isConnecting && (
                <div className="flex flex-col items-center py-8 gap-4 border rounded-xl bg-muted/20">
                  <QrCode className="w-12 h-12 text-muted-foreground" />
                  <div className="text-center">
                    <p className="font-medium text-sm">QR Code pending</p>
                    <p className="text-xs text-muted-foreground mt-1">In production, a QR code would appear here to scan with your phone</p>
                  </div>
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              )}

              <div className="flex gap-3">
                {!isConnected && !isConnecting && (
                  <Button
                    onClick={() => connectMutation.mutate()}
                    disabled={connectMutation.isPending}
                    data-testid="button-connect-whatsapp"
                  >
                    <Wifi className="w-4 h-4 mr-2" />
                    Connect WhatsApp
                  </Button>
                )}
                {(isConnected || isConnecting) && (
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
                <Button variant="outline" size="icon" onClick={() => refetch()} data-testid="button-refresh-session">
                  <RefreshCw className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">How It Works</CardTitle>
          <CardDescription>Powered by Baileys — the WhatsApp Web API library</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            { icon: CheckCircle, text: "Click 'Connect WhatsApp' to generate a QR code", ok: true },
            { icon: CheckCircle, text: "Scan the QR code with your WhatsApp mobile app", ok: true },
            { icon: CheckCircle, text: "Once connected, the AI bot will automatically reply to incoming messages", ok: true },
            { icon: CheckCircle, text: "Your session stays active until you disconnect or the token expires", ok: true },
          ].map((item, i) => (
            <div key={i} className="flex items-start gap-3">
              <item.icon className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-muted-foreground">{item.text}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
