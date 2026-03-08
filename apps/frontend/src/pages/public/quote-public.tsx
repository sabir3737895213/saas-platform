import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Loader2 } from "lucide-react";

interface LineResult {
  tradeId: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  pricePoint: string;
}

interface PublicQuote {
  publicId: string;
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

export default function QuotePublic() {
  const { publicId } = useParams<{ publicId: string }>();

  const { data: quote, isLoading, isError } = useQuery<PublicQuote>({
    queryKey: ["/api/public/quotes", publicId],
    queryFn: async () => {
      const res = await fetch(`/api/public/quotes/${publicId}`);
      if (!res.ok) throw new Error("Quote not found");
      return res.json();
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !quote) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-2">
          <p className="text-lg font-semibold">Quote not found</p>
          <p className="text-muted-foreground text-sm">This link may have expired or the quote doesn't exist.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/20 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Devis / Quote</p>
          <h1 className="text-2xl font-bold" data-testid="text-project-name">{quote.inputs.projectName}</h1>
          <p className="text-muted-foreground">{quote.inputs.clientName}</p>
        </div>

        <Card>
          <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm pt-5">
            <div>
              <p className="text-muted-foreground text-xs">Country</p>
              <p className="font-medium" data-testid="text-country">{quote.countryName}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">City Type</p>
              <p className="font-medium capitalize">{quote.cityType}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Margin</p>
              <p className="font-medium">{(quote.marginPct * 100).toFixed(0)}%</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Date</p>
              <p className="font-medium">{new Date(quote.createdAt).toLocaleDateString()}</p>
            </div>
            {quote.inputs.notes && (
              <div className="col-span-2 md:col-span-4">
                <p className="text-muted-foreground text-xs">Notes</p>
                <p className="font-medium">{quote.inputs.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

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
                <span>{quote.vatAmount.toFixed(2)} {quote.currency}</span>
              </div>
              <Separator />
              <div className="flex justify-between gap-8 font-bold text-base">
                <span>Total incl. VAT</span>
                <span data-testid="text-total-incl-vat">{quote.totalInclVat.toFixed(2)} {quote.currency}</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground text-center pt-2">Valid for 30 days from the date above.</p>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Generated by WhatsDash · Quote ref: {quote.publicId}
        </p>
      </div>
    </div>
  );
}
