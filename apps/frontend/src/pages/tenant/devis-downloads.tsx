import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef, useEffect } from "react";
import {
  Download, FileText, Loader2, AlertCircle,
  Bot, Send, X, ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/auth";
import { apiRequest } from "@/lib/queryClient";

interface DevisRow {
  id: string;
  estimateNumber: number | null;
  title: string;
  status: string;
  total: number | null;
  currency: string;
  countryCode: string;
  createdAt: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  isUpdate?: boolean;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  DRAFT: "secondary",
  FINAL: "default",
  SENT: "outline",
  ACCEPTED: "default",
  REJECTED: "destructive",
};

export default function DevisDownloads() {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { data: estimates = [], isLoading, isError } = useQuery<DevisRow[]>({
    queryKey: ["/api/tenant/devis"],
  });

  const filteredEstimates = estimates
    .filter((est) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return est.title.toLowerCase().includes(q) || String(est.estimateNumber ?? "").includes(q);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const selectedEstimate = estimates.find((e) => e.id === selectedId) ?? null;

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat, sending]);

  function openAssistant(id: string) {
    if (selectedId === id) {
      setSelectedId(null);
      return;
    }
    setSelectedId(id);
    setChat([]);
    setInput("");
  }

  async function downloadPdf(id: string, estimateNumber: number | null) {
    setDownloading(id);
    try {
      const resp = await fetch(`/api/tenant/devis/${id}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error("Download failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `devis-${estimateNumber ?? id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
    } finally {
      setDownloading(null);
    }
  }

  async function sendMessage() {
    if (!input.trim() || !selectedId || sending) return;
    const userMsg = input.trim();
    setInput("");
    setChat((prev) => [...prev, { role: "user", content: userMsg }]);
    setSending(true);
    try {
      const res = await apiRequest("POST", `/api/tenant/devis/${selectedId}/assistant`, { message: userMsg });
      const data = await res.json();
      const isUpdate = !!(data.estimate && data.replyText !== undefined);
      setChat((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.replyText ?? t("devis.assistant.errorParse"),
          isUpdate,
        },
      ]);
      if (isUpdate) {
        queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis"] });
      }
    } catch {
      setChat((prev) => [
        ...prev,
        { role: "assistant", content: t("devis.assistant.errorParse") },
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden">

      {/* ── Estimate list ─────────────────────────────────────────────────── */}
      <div
        className={`flex flex-col transition-all duration-300 overflow-hidden ${
          selectedId ? "w-[55%] border-e border-border" : "w-full"
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex-shrink-0">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold text-foreground" data-testid="text-page-title">
                {t("nav.estimate_downloads")}
              </h1>
              <p className="text-sm text-muted-foreground mt-1">
                {t("devis.downloadsSubtitle")}
              </p>
            </div>
            <Input
              data-testid="input-search-estimates"
              placeholder={t("actions.search_estimates")}
              className="max-w-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto px-6 pb-6">
          {isLoading && (
            <div className="flex items-center gap-2 text-muted-foreground py-12 justify-center" data-testid="status-loading">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>{t("common.loading", "Loading…")}</span>
            </div>
          )}

          {isError && (
            <div className="flex items-center gap-2 text-destructive py-8 justify-center" data-testid="status-error">
              <AlertCircle className="h-5 w-5" />
              <span>{t("common.error", "Failed to load estimates")}</span>
            </div>
          )}

          {!isLoading && !isError && estimates.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-muted-foreground" data-testid="status-empty">
              <FileText className="h-12 w-12 opacity-30" />
              <p className="text-sm">{t("devis.noEstimates")}</p>
            </div>
          )}

          {!isLoading && !isError && estimates.length > 0 && filteredEstimates.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground" data-testid="status-no-results">
              <FileText className="h-10 w-10 opacity-30" />
              <p className="text-sm">{t("common.noResults", "No estimates match your search.")}</p>
            </div>
          )}

          {!isLoading && filteredEstimates.length > 0 && (
            <div className="rounded-lg border border-border overflow-hidden" data-testid="list-estimates">
              {filteredEstimates.map((est, idx) => (
                <div
                  key={est.id}
                  data-testid={`row-estimate-${est.id}`}
                  className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                    idx !== filteredEstimates.length - 1 ? "border-b border-border" : ""
                  } ${selectedId === est.id ? "bg-primary/5" : "hover:bg-muted/30"}`}
                >
                  <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate" data-testid={`text-title-${est.id}`}>
                      {est.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      #{est.estimateNumber ?? "—"} · {est.countryCode} · {new Date(est.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    {est.total != null && (
                      <span className="text-sm font-mono text-foreground hidden lg:block" data-testid={`text-total-${est.id}`}>
                        {est.currency} {est.total.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    )}

                    <Badge variant={STATUS_VARIANT[est.status] ?? "secondary"} data-testid={`status-${est.id}`}>
                      {est.status}
                    </Badge>

                    <Button
                      size="sm"
                      variant={selectedId === est.id ? "default" : "outline"}
                      data-testid={`button-assistant-${est.id}`}
                      onClick={() => openAssistant(est.id)}
                      title={t("devis.assistant.openBtn")}
                    >
                      <Bot className="h-3 w-3" />
                      <ChevronRight
                        className={`h-3 w-3 ms-0.5 transition-transform duration-200 ${
                          selectedId === est.id ? "rotate-90" : ""
                        }`}
                      />
                    </Button>

                    <Button
                      size="sm"
                      variant="outline"
                      data-testid={`button-download-${est.id}`}
                      disabled={downloading === est.id}
                      onClick={() => downloadPdf(est.id, est.estimateNumber)}
                    >
                      {downloading === est.id
                        ? <Loader2 className="h-3 w-3 animate-spin" />
                        : <Download className="h-3 w-3" />}
                      <span className="ms-1.5 hidden sm:inline">{t("common.download", "PDF")}</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── AI Assistant panel ────────────────────────────────────────────── */}
      {selectedId && (
        <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background">

          {/* Panel header */}
          <div className="px-4 py-3 border-b border-border flex items-start justify-between gap-2 flex-shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <Bot className="h-3.5 w-3.5 text-primary" />
                </div>
                <span className="text-sm font-semibold text-foreground">
                  {t("devis.assistant.title")}
                </span>
              </div>
              {selectedEstimate && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate ps-8">
                  {selectedEstimate.title} · #{selectedEstimate.estimateNumber ?? "—"}
                </p>
              )}
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="flex-shrink-0 h-7 w-7"
              data-testid="button-close-assistant"
              onClick={() => setSelectedId(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Chat messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3" data-testid="chat-messages">
            {chat.length === 0 && !sending && (
              <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground pb-8">
                <Bot className="h-10 w-10 opacity-20" />
                <p className="text-sm text-center max-w-[220px] leading-relaxed">
                  {t("devis.assistant.subtitle")}
                </p>
              </div>
            )}

            {chat.map((msg, i) => (
              <div
                key={i}
                data-testid={`msg-${msg.role}-${i}`}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-ee-none"
                      : msg.isUpdate
                      ? "bg-teal-500/10 border border-teal-500/25 text-foreground rounded-es-none"
                      : "bg-muted text-foreground rounded-es-none"
                  }`}
                >
                  {msg.isUpdate && (
                    <p className="text-[11px] font-medium text-teal-500 mb-1">
                      {t("devis.assistant.patchNotice")}
                    </p>
                  )}
                  {msg.content}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start" data-testid="status-thinking">
                <div className="bg-muted rounded-xl rounded-es-none px-3 py-2 text-sm text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {t("devis.assistant.thinking")}
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input */}
          <div className="px-4 py-3 border-t border-border flex-shrink-0">
            <div className="flex gap-2">
              <Input
                data-testid="input-assistant"
                className="flex-1 text-sm"
                placeholder={t("devis.assistant.placeholder")}
                value={input}
                disabled={sending}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <Button
                size="icon"
                disabled={!input.trim() || sending}
                data-testid="button-send-message"
                onClick={sendMessage}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
