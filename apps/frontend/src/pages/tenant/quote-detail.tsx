import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Loader2, FileText, FileSpreadsheet, Share2, Check, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuthStore } from "@/store/auth";

interface LineResult {
  tradeId: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  pricePoint: string;
}

interface QuoteDetail {
  quoteId: string;
  publicId?: string;
  createdAt: string;
  countryName: string;
  currency: string;
  cityType: string;
  marginPct: number;
  lines: LineResult[];
  subtotalExclVat: number;
  vatRate: number;
  vatAmount: number;
  totalInclVat: number;
  inputs: {
    clientName: string;
    projectName: string;
    notes?: string;
    countryId: string;
  };
}

function downloadFile(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export default function QuoteDetail() {
  const { id } = useParams<{ id: string }>();
  const [copied, setCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const { t } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const token = useAuthStore((s) => s.token);

  async function downloadPdf() {
    if (!id) return;
    setDownloadingPdf(true);
    try {
      const resp = await fetch(`/api/quotes/${id}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 422) {
        const body = await resp.json().catch(() => ({}));
        toast({
          variant: "destructive",
          title: "Company Profile incomplete",
          description: body.error ?? "Please set your company name to enable PDF export.",
        });
        navigate("/company-profile");
        return;
      }
      if (!resp.ok) throw new Error("Download failed");
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `quote-${id.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast({ variant: "destructive", title: "PDF download failed" });
    } finally {
      setDownloadingPdf(false);
    }
  }

  const { data: quote, isLoading, isError } = useQuery<QuoteDetail>({
    queryKey: ["/api/quotes", id],
    queryFn: async () => {
      const res = await fetch(`/api/quotes/${id}`);
      if (!res.ok) throw new Error("Quote not found");
      return res.json();
    },
  });

  const { data: companyProfile } = useQuery<{ companyName?: string | null }>({
    queryKey: ["/api/tenant/devis-settings/company-profile"],
  });
  const missingCompany = companyProfile !== undefined && !companyProfile?.companyName;

  function copyShareLink() {
    if (!quote?.publicId) return;
    const url = `${window.location.origin}/q/${quote.publicId}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !quote) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <p className="text-destructive">Quote not found.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/quotes">{t("devis.backToQuotes")}</Link>
        </Button>
      </div>
    );
  }

  const shareUrl = quote.publicId ? `${window.location.origin}/q/${quote.publicId}` : null;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon" data-testid="button-back">
          <Link to="/quotes"><ArrowLeft className="w-4 h-4" /></Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold" data-testid="text-project-name">{quote.inputs.projectName}</h1>
          <p className="text-muted-foreground text-sm">{quote.inputs.clientName}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={downloadPdf}
            disabled={downloadingPdf}
            data-testid="button-download-pdf"
          >
            {downloadingPdf
              ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              : <FileText className="w-4 h-4 mr-1.5" />
            }
            PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadFile(`/api/quotes/${id}/xlsx`)}
            data-testid="button-download-xlsx"
          >
            <FileSpreadsheet className="w-4 h-4 mr-1.5" />
            Excel
          </Button>
        </div>
      </div>

      {missingCompany && (
        <div
          data-testid="banner-missing-company-profile-quote"
          className="flex items-center gap-3 px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-sm"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            PDF download is disabled — company name is required for branding.{" "}
            <Link to="/company-profile" className="underline font-medium hover:text-amber-500">
              Set up your Company Profile
            </Link>{" "}
            to unlock PDF export.
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Quote Details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-muted-foreground text-xs">Country</p>
            <p className="font-medium" data-testid="text-country">{quote.countryName}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">City Type</p>
            <p className="font-medium capitalize" data-testid="text-city-type">{quote.cityType}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Margin</p>
            <p className="font-medium" data-testid="text-margin">{(quote.marginPct * 100).toFixed(0)}%</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Date</p>
            <p className="font-medium">{new Date(quote.createdAt).toLocaleDateString()}</p>
          </div>
          {quote.inputs.notes && (
            <div className="col-span-2 md:col-span-4">
              <p className="text-muted-foreground text-xs">Notes</p>
              <p className="font-medium" data-testid="text-notes">{quote.inputs.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {shareUrl && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Share2 className="w-4 h-4" />
              Share Link
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <code
                className="flex-1 text-xs bg-muted rounded px-3 py-2 overflow-auto whitespace-nowrap"
                data-testid="text-share-url"
              >
                {shareUrl}
              </code>
              <Button
                size="sm"
                variant="outline"
                onClick={copyShareLink}
                data-testid="button-copy-link"
              >
                {copied ? <Check className="w-4 h-4 text-green-500" /> : <Share2 className="w-4 h-4" />}
                {copied ? "Copied!" : "Copy"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Line Items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-md border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-start px-3 py-2">Trade</th>
                  <th className="text-end px-3 py-2">Qty</th>
                  <th className="text-end px-3 py-2">Unit</th>
                  <th className="text-end px-3 py-2">
                    <Badge variant="outline" className="text-xs font-normal">price point</Badge>
                  </th>
                  <th className="text-end px-3 py-2">Unit Price</th>
                  <th className="text-end px-3 py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {quote.lines.map((l, i) => (
                  <tr key={i} className="border-t" data-testid={`row-line-${i}`}>
                    <td className="px-3 py-2 font-medium">{l.tradeId}</td>
                    <td className="px-3 py-2 text-end">{l.quantity}</td>
                    <td className="px-3 py-2 text-end text-muted-foreground">{l.unit}</td>
                    <td className="px-3 py-2 text-end">
                      <Badge variant="secondary" className="text-xs">{l.pricePoint}</Badge>
                    </td>
                    <td className="px-3 py-2 text-end">{l.unitPrice.toFixed(2)}</td>
                    <td className="px-3 py-2 text-end font-semibold">{l.lineTotal.toFixed(2)} {quote.currency}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Separator />

          <div className="space-y-1 text-sm max-w-xs ml-auto">
            <div className="flex justify-between gap-8">
              <span className="text-muted-foreground">Subtotal (excl. VAT)</span>
              <span data-testid="text-subtotal">{quote.subtotalExclVat.toFixed(2)} {quote.currency}</span>
            </div>
            <div className="flex justify-between gap-8">
              <span className="text-muted-foreground">VAT ({(quote.vatRate * 100).toFixed(1)}%)</span>
              <span data-testid="text-vat">{quote.vatAmount.toFixed(2)} {quote.currency}</span>
            </div>
            <Separator />
            <div className="flex justify-between gap-8 font-bold text-base">
              <span>Total incl. VAT</span>
              <span data-testid="text-total-incl-vat">{quote.totalInclVat.toFixed(2)} {quote.currency}</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
