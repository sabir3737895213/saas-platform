import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Download, FileText, Loader2, AlertCircle,
  Bot, Send, X, ChevronRight, Search, Plus,
  RefreshCw, Receipt,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  vatRate: number | null;
  createdAt: string;
}

interface FactureRow {
  id: string;
  devisId: string;
  factureNumber: string | null;
  status: string;
  issuedAt: string;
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

function fmtMoney(value: number | null | undefined, currency: string) {
  if (value == null) return null;
  return `${currency} ${value.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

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
  const [chatSearch, setChatSearch] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { data: estimates = [], isLoading, isError } = useQuery<DevisRow[]>({
    queryKey: ["/api/tenant/devis"],
  });

  const { data: factures = [] } = useQuery<FactureRow[]>({
    queryKey: ["/api/tenant/factures"],
  });

  const facturesByDevisId = factures.reduce<Record<string, FactureRow>>((acc, f) => {
    acc[f.devisId] = f;
    return acc;
  }, {});

  const filteredEstimates = estimates
    .filter((est) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return est.title.toLowerCase().includes(q) || String(est.estimateNumber ?? "").includes(q);
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const selectedEstimate = estimates.find((e) => e.id === selectedId) ?? null;

  const visibleChat = chatSearch.trim()
    ? chat.filter((m) => m.content.toLowerCase().includes(chatSearch.toLowerCase()))
    : chat;

  useEffect(() => {
    if (!chatSearch.trim()) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [chat, sending, chatSearch]);

  function openAssistant(id: string) {
    if (selectedId === id) {
      setSelectedId(null);
      return;
    }
    setSelectedId(id);
    setChat([]);
    setInput("");
    setChatSearch("");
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

  async function downloadFacturePdf(devisId: string, factureId: string, factureNumber: string | null) {
    setDownloading(factureId);
    try {
      const resp = await fetch(`/api/tenant/devis/${devisId}/pdf?type=facture&factureId=${factureId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) throw new Error("Download failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `facture-${factureNumber ?? factureId.slice(0, 8)}.pdf`;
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

        {/* ── Estimate list ──────────────────────────────────────────────── */}
        <div
          className={`flex flex-col transition-all duration-300 overflow-hidden ${
            selectedId ? "w-[55%] border-e border-border" : "w-full"
          }`}
        >
          {/* Page header */}
          <div className="px-6 pt-6 pb-4 flex-shrink-0">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h1
                  className="text-2xl font-bold text-foreground"
                  data-testid="text-page-title"
                >
                  {t("devis.downloads.title")}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  {t("devis.downloads.subtitle")}
                </p>
              </div>
              <div className="relative">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  data-testid="input-search-estimates"
                  placeholder={t("actions.search_estimates")}
                  className="ps-8 w-56"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Scrollable list */}
          <div className="flex-1 overflow-y-auto px-6 pb-6">

            {/* Loading */}
            {isLoading && (
              <div
                className="flex items-center gap-2 text-muted-foreground py-12 justify-center"
                data-testid="status-loading"
              >
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>{t("common.loading")}</span>
              </div>
            )}

            {/* Error */}
            {isError && (
              <div
                className="flex items-center gap-2 text-destructive py-8 justify-center"
                data-testid="status-error"
              >
                <AlertCircle className="h-5 w-5" />
                <span>{t("common.error")}</span>
              </div>
            )}

            {/* Pro empty state */}
            {!isLoading && !isError && estimates.length === 0 && (
              <div
                className="flex items-center justify-center py-16"
                data-testid="status-empty"
              >
                <div className="rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-xl shadow-black/10 px-10 py-10 flex flex-col items-center gap-4 max-w-sm w-full text-center">
                  <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                    <FileText className="h-7 w-7 text-primary opacity-60" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-foreground">
                      {t("devis.downloads.empty_title")}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                      {t("devis.downloads.empty_subtitle")}
                    </p>
                  </div>
                  <Link href="/devis-builder">
                    <Button data-testid="button-create-estimate" className="gap-2">
                      <Plus className="h-4 w-4" />
                      {t("devis.downloads.empty_cta")}
                    </Button>
                  </Link>
                </div>
              </div>
            )}

            {/* No search results */}
            {!isLoading && !isError && estimates.length > 0 && filteredEstimates.length === 0 && (
              <div
                className="flex flex-col items-center gap-3 py-12 text-muted-foreground"
                data-testid="status-no-results"
              >
                <Search className="h-10 w-10 opacity-20" />
                <p className="text-sm">{t("common.noResults")}</p>
              </div>
            )}

            {/* Estimate rows + linked factures */}
            {!isLoading && filteredEstimates.length > 0 && (
              <div
                className="rounded-lg border border-border overflow-hidden"
                data-testid="list-estimates"
              >
                {filteredEstimates.map((est, idx) => {
                  const facture = facturesByDevisId[est.id] ?? null;
                  const isLast = idx === filteredEstimates.length - 1 && !facture;
                  return (
                    <div key={est.id}>
                      {/* ── Devis row ────────────────────────────────────── */}
                      <div
                        data-testid={`row-estimate-${est.id}`}
                        className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                          !isLast ? "border-b border-border" : ""
                        } ${selectedId === est.id ? "bg-primary/5" : "hover:bg-muted/30"}`}
                      >
                        <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate" data-testid={`text-title-${est.id}`}>
                            {est.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            #{est.estimateNumber ?? "—"} · {est.countryCode} ·{" "}
                            {new Date(est.createdAt).toLocaleDateString()}
                          </p>
                        </div>

                        {est.total != null && (
                          <span className="text-sm font-mono text-foreground hidden lg:block flex-shrink-0" data-testid={`text-total-${est.id}`}>
                            {fmtMoney(est.total, est.currency)}
                          </span>
                        )}

                        <Badge variant={STATUS_VARIANT[est.status] ?? "secondary"} data-testid={`status-${est.id}`} className="flex-shrink-0">
                          {est.status}
                        </Badge>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button size="icon" variant={selectedId === est.id ? "default" : "ghost"} className="h-8 w-8" data-testid={`button-assistant-${est.id}`} onClick={() => openAssistant(est.id)}>
                                <Bot className="h-4 w-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">{t("devis.assistant.title")}</TooltipContent>
                          </Tooltip>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button size="icon" variant="ghost" className="h-8 w-8" data-testid={`button-download-${est.id}`} disabled={downloading === est.id} onClick={() => downloadPdf(est.id, est.estimateNumber)}>
                                {downloading === est.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">{t("devis.assistant.download_pdf")}</TooltipContent>
                          </Tooltip>
                        </div>
                      </div>

                      {/* ── Facture row (if exists) ───────────────────────── */}
                      {facture && (
                        <div
                          data-testid={`row-facture-${facture.id}`}
                          className={`flex items-center gap-3 pl-10 pr-4 py-2.5 bg-teal-500/5 border-t border-teal-500/15 ${!isLast || idx !== filteredEstimates.length - 1 ? "border-b border-border" : ""}`}
                        >
                          <Receipt className="h-3.5 w-3.5 text-teal-500 flex-shrink-0" />

                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-teal-500">
                              {facture.factureNumber ?? "—"}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              Facture · {new Date(facture.issuedAt).toLocaleDateString()}
                            </p>
                          </div>

                          <Badge variant="outline" className="text-[10px] flex-shrink-0 border-teal-500/30 text-teal-500">
                            {facture.status}
                          </Badge>

                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 hover:text-teal-500"
                                data-testid={`button-download-facture-${facture.id}`}
                                disabled={downloading === facture.id}
                                onClick={() => downloadFacturePdf(est.id, facture.id, facture.factureNumber)}
                              >
                                {downloading === facture.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">Download Facture PDF</TooltipContent>
                          </Tooltip>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── AI Assistant panel ─────────────────────────────────────────── */}
        {selectedId && (
          <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-background">

            {/* Panel header */}
            <div className="px-4 py-3 border-b border-border flex-shrink-0 space-y-2">
              {/* Top row: title + close */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <Bot className="h-4 w-4 text-primary" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    {t("devis.assistant.title")}
                  </span>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {selectedEstimate && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          data-testid="button-regenerate-pdf"
                          disabled={downloading === selectedEstimate.id}
                          onClick={() => downloadPdf(selectedEstimate.id, selectedEstimate.estimateNumber)}
                        >
                          {downloading === selectedEstimate.id
                            ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            : <RefreshCw className="h-3.5 w-3.5" />}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="left">
                        {t("devis.assistant.regenerate_pdf")}
                      </TooltipContent>
                    </Tooltip>
                  )}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        data-testid="button-close-assistant"
                        onClick={() => setSelectedId(null)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="left">
                      {t("devis.assistant.close")}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Estimate context */}
              {selectedEstimate && (
                <div className="rounded-lg bg-muted/50 px-3 py-2 space-y-0.5">
                  <p className="text-xs font-medium text-foreground truncate" data-testid="text-assistant-estimate-title">
                    {selectedEstimate.title}
                  </p>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xs text-muted-foreground">
                      #{selectedEstimate.estimateNumber ?? "—"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {selectedEstimate.countryCode}
                      {selectedEstimate.vatRate != null && ` · VAT ${selectedEstimate.vatRate}%`}
                    </span>
                    {selectedEstimate.total != null && (
                      <span className="text-xs font-mono font-medium text-foreground" data-testid="text-assistant-total">
                        {fmtMoney(selectedEstimate.total, selectedEstimate.currency)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Server-side totals badge */}
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-teal-600 dark:text-teal-400 bg-teal-500/8 border border-teal-500/20 rounded-full px-2 py-0.5">
                  <ChevronRight className="h-2.5 w-2.5" />
                  {t("devis.assistant.totals_server_badge")}
                </span>
              </div>
            </div>

            {/* Chat search */}
            <div className="px-4 pt-3 pb-1 flex-shrink-0">
              <div className="relative">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                <Input
                  data-testid="input-chat-search"
                  className="ps-8 h-8 text-xs"
                  placeholder={t("devis.assistant.search_placeholder")}
                  value={chatSearch}
                  onChange={(e) => setChatSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Chat messages */}
            <div
              className="flex-1 overflow-y-auto px-4 py-3 space-y-3"
              data-testid="chat-messages"
            >
              {chat.length === 0 && !sending && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground pb-8">
                  <Bot className="h-10 w-10 opacity-15" />
                  <p className="text-sm text-center max-w-[220px] leading-relaxed">
                    {t("devis.assistant.subtitle")}
                  </p>
                </div>
              )}

              {chatSearch.trim() && visibleChat.length === 0 && chat.length > 0 && (
                <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
                  <Search className="h-8 w-8 opacity-20" />
                  <p className="text-xs">{t("common.noResults")}</p>
                </div>
              )}

              {visibleChat.map((msg, i) => (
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
                      <p className="text-[10px] font-medium text-teal-500 mb-1">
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

            {/* Input footer */}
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
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon"
                      disabled={!input.trim() || sending}
                      data-testid="button-send-message"
                      onClick={sendMessage}
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    {t("devis.assistant.send")}
                  </TooltipContent>
                </Tooltip>
              </div>
            </div>
          </div>
        )}
      </div>
  );
}
