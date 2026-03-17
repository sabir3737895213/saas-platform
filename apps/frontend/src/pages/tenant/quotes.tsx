import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, Plus, Loader2 } from "lucide-react";

interface QuoteListItem {
  id: string;
  clientName: string;
  projectName: string;
  countryId: string;
  totalInclVat: number;
  currency: string;
  createdAt: string;
}

export default function QuotesList() {
  const { t } = useTranslation();
  const { data: quotes, isLoading } = useQuery<QuoteListItem[]>({
    queryKey: ["/api/quotes"],
  });

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("nav.estimates")}</h1>
          <p className="text-muted-foreground text-sm mt-1">All your saved pricing estimates</p>
        </div>
        <Button asChild data-testid="button-new-quote">
          <Link to="/estimate-calc">
            <Plus className="w-4 h-4 mr-2" />
            New Quote
          </Link>
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {!isLoading && (!quotes || quotes.length === 0) && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 gap-3">
            <FileText className="w-10 h-10 text-muted-foreground" />
            <p className="text-muted-foreground">{t("devis.noEstimates")}</p>
            <Button asChild variant="outline" data-testid="button-go-calc">
              <Link to="/estimate-calc">Open Calculator</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {quotes && quotes.length > 0 && (
        <div className="space-y-3">
          {quotes.map((q) => (
            <Link key={q.id} to={`/quotes/${q.id}`} data-testid={`link-quote-${q.id}`}>
              <Card className="hover:border-primary/50 transition-colors cursor-pointer">
                <CardContent className="flex items-center justify-between py-4">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-sm" data-testid={`text-project-${q.id}`}>{q.projectName}</p>
                    <p className="text-muted-foreground text-xs">{q.clientName}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" data-testid={`badge-country-${q.id}`}>{q.countryId}</Badge>
                    <div className="text-right">
                      <p className="font-bold text-sm" data-testid={`text-total-${q.id}`}>
                        {q.totalInclVat.toFixed(2)} {q.currency}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {new Date(q.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
