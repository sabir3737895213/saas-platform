import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, FileText, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/store/auth";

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
  const [downloading, setDownloading] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: estimates = [], isLoading, isError } = useQuery<DevisRow[]>({
    queryKey: ["/api/tenant/devis"],
  });

  const filteredEstimates = estimates
    .filter((est) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        est.title.toLowerCase().includes(q) ||
        String(est.estimateNumber ?? "").includes(q)
      );
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  async function downloadPdf(id: string, estimateNumber: number | null, title: string) {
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

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="text-page-title">
            {t("nav.estimate_downloads")}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("devis.downloadsSubtitle", "Download your generated estimates as PDF")}
          </p>
        </div>
        <Input
          data-testid="input-search-estimates"
          placeholder={t("devis.searchPlaceholder", "Search number or title…")}
          className="max-w-xs"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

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
          <p className="text-sm">{t("devis.noEstimates", "No estimates yet. Generate one from Devis Builder.")}</p>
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
              className={`flex items-center justify-between gap-4 px-4 py-3 ${idx !== filteredEstimates.length - 1 ? "border-b border-border" : ""} hover:bg-muted/30 transition-colors`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate" data-testid={`text-title-${est.id}`}>
                    {est.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    #{est.estimateNumber ?? "—"} · {est.countryCode} · {new Date(est.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 flex-shrink-0">
                {est.total != null && (
                  <span className="text-sm font-mono text-foreground hidden sm:block" data-testid={`text-total-${est.id}`}>
                    {est.currency} {est.total.toLocaleString("fr-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
                <Badge variant={STATUS_VARIANT[est.status] ?? "secondary"} data-testid={`status-${est.id}`}>
                  {est.status}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  data-testid={`button-download-${est.id}`}
                  disabled={downloading === est.id}
                  onClick={() => downloadPdf(est.id, est.estimateNumber, est.title)}
                >
                  {downloading === est.id
                    ? <Loader2 className="h-3 w-3 animate-spin" />
                    : <Download className="h-3 w-3" />}
                  <span className="ml-1.5 hidden sm:inline">{t("common.download", "PDF")}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
