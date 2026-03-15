import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plug, Info } from "lucide-react";
import { SiShopify, SiStripe, SiSlack, SiHubspot, SiGooglesheets, SiZapier } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { INTEGRATION_MONTHLY_EUR } from "@/lib/integrationBilling";

const INTEGRATIONS = [
  { name: "Shopify",       icon: SiShopify,      desc: "Sync your store products and orders",      color: "text-emerald-500" },
  { name: "Stripe",        icon: SiStripe,        desc: "Accept payments via WhatsApp chat",        color: "text-violet-400" },
  { name: "Slack",         icon: SiSlack,         desc: "Get notifications in your Slack channels", color: "text-pink-400" },
  { name: "HubSpot",       icon: SiHubspot,       desc: "Sync contacts and deals with HubSpot CRM", color: "text-orange-400" },
  { name: "Google Sheets", icon: SiGooglesheets,  desc: "Export customer data to spreadsheets",     color: "text-green-400" },
  { name: "Zapier",        icon: SiZapier,        desc: "Connect 5000+ apps with no code",          color: "text-orange-500" },
];

export default function Integrations() {
  const { toast } = useToast();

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
          <span>Each connected integration is billed at <span className="font-semibold text-foreground">€{INTEGRATION_MONTHLY_EUR}/month</span>, separate from AI token usage.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {INTEGRATIONS.map(intg => (
          <Card
            key={intg.name}
            className="rounded-xl border-border/60 hover:border-primary/30 transition-colors"
            data-testid={`integration-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center flex-shrink-0">
                  <intg.icon className={`w-5 h-5 ${intg.color}`} />
                </div>
                <div>
                  <p className="font-semibold text-sm">{intg.name}</p>
                  <Badge className="text-[10px] mt-0.5 bg-muted text-muted-foreground border-border">
                    Coming soon
                  </Badge>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{intg.desc}</p>
              <Button
                variant="outline"
                size="sm"
                className="w-full text-muted-foreground"
                onClick={() => handleNotify(intg.name)}
                data-testid={`button-notify-${intg.name.toLowerCase().replace(/\s+/g, "-")}`}
              >
                Notify Me
              </Button>
            </CardContent>
          </Card>
        ))}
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
