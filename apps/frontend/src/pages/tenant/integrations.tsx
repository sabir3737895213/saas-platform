import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Plug, Info, CheckCircle2 } from "lucide-react";
import { SiShopify, SiStripe, SiSlack, SiHubspot, SiGooglesheets, SiZapier } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { INTEGRATION_MONTHLY_EUR, type IntegrationStatusResponse } from "@/lib/integrationBilling";

const INTEGRATION_META = [
  { name: "Shopify",       icon: SiShopify,      desc: "Sync your store products and orders",      color: "text-emerald-500" },
  { name: "Stripe",        icon: SiStripe,        desc: "Accept payments via WhatsApp chat",        color: "text-violet-400" },
  { name: "Slack",         icon: SiSlack,         desc: "Get notifications in your Slack channels", color: "text-pink-400" },
  { name: "HubSpot",       icon: SiHubspot,       desc: "Sync contacts and deals with HubSpot CRM", color: "text-orange-400" },
  { name: "Google Sheets", icon: SiGooglesheets,  desc: "Export customer data to spreadsheets",     color: "text-green-400" },
  { name: "Zapier",        icon: SiZapier,        desc: "Connect 5000+ apps with no code",          color: "text-orange-500" },
];

export default function Integrations() {
  const { toast } = useToast();

  const { data: statusData, isLoading } = useQuery<IntegrationStatusResponse>({
    queryKey: ["/api/tenant/integrations/status"],
  });

  const statusMap = new Map(
    (statusData?.integrations ?? []).map((i) => [i.name, i])
  );

  const handleNotify = (name: string) => {
    toast({
      title: "We'll let you know!",
      description: `You'll be notified when the ${name} integration is ready to connect.`,
    });
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground text-sm mt-1">Connect your favourite tools to WhatsDash</p>
        <div className="flex items-center gap-1.5 mt-2 text-xs text-muted-foreground">
          <Info className="w-3.5 h-3.5 flex-shrink-0" />
          <span>
            Each connected integration is billed at{" "}
            <span className="font-semibold text-foreground">€{INTEGRATION_MONTHLY_EUR}/month</span>,
            separate from AI token usage.
            {statusData && statusData.activeCount > 0 && (
              <span className="ms-1 font-semibold text-foreground">
                {statusData.activeCount} active · €{statusData.monthlyEur.toFixed(2)}/month total
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {INTEGRATION_META.map((intg) => {
          const status = statusMap.get(intg.name);
          const connected  = status?.connected ?? false;
          const available  = status?.available ?? false;

          return (
            <Card
              key={intg.name}
              className={`rounded-xl border-border/60 transition-colors ${connected ? "border-emerald-500/30 bg-emerald-500/3" : "hover:border-primary/30"}`}
              data-testid={`integration-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center flex-shrink-0">
                    <intg.icon className={`w-5 h-5 ${intg.color}`} />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{intg.name}</p>
                    {isLoading ? (
                      <Skeleton className="h-4 w-20 mt-0.5" />
                    ) : connected ? (
                      <Badge className="text-[10px] mt-0.5 bg-emerald-500/15 text-emerald-500 border-emerald-500/20 flex items-center gap-1 w-fit">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Connected · €{INTEGRATION_MONTHLY_EUR}/mo
                      </Badge>
                    ) : (
                      <Badge className="text-[10px] mt-0.5 bg-muted text-muted-foreground border-border">
                        Coming soon
                      </Badge>
                    )}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{intg.desc}</p>
                {connected ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-xs text-emerald-600 border-emerald-500/30 hover:bg-emerald-500/10"
                    disabled
                    data-testid={`button-connected-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    Connected
                  </Button>
                ) : available ? (
                  <Button
                    variant="default"
                    size="sm"
                    className="w-full"
                    onClick={() => handleNotify(intg.name)}
                    data-testid={`button-connect-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    Connect
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full text-muted-foreground"
                    onClick={() => handleNotify(intg.name)}
                    data-testid={`button-notify-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    Notify Me
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="rounded-xl border-primary/30 bg-primary/5">
        <CardContent className="p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
            <Plug className="w-5 h-5 text-primary" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">Need a custom integration?</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Our REST API lets you connect any service. Documentation is coming soon.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="flex-shrink-0 border-primary/30 text-primary hover:bg-primary/10"
            onClick={() => toast({ title: "API docs coming soon", description: "Full REST API documentation will be available shortly." })}
            data-testid="button-api-docs"
          >
            View API Docs
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
