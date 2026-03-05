import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AppWindow, Star, Download } from "lucide-react";

const APPS = [
  { id: 1, name: "AI Product Recommender", desc: "Automatically suggest products based on customer conversation context.", category: "AI", rating: 4.8, installs: 1240, installed: true },
  { id: 2, name: "Abandoned Cart Rescue",  desc: "Send automated follow-ups to customers who didn't complete a purchase.", category: "Automation", rating: 4.6, installs: 987, installed: false },
  { id: 3, name: "Multi-Language Translate", desc: "Translate incoming messages to your language in real-time.", category: "Communication", rating: 4.9, installs: 2100, installed: true },
  { id: 4, name: "Customer Sentiment Tracker", desc: "Analyze customer emotions across conversations with AI.", category: "AI", rating: 4.5, installs: 654, installed: false },
  { id: 5, name: "Order Status Bot",        desc: "Let customers check their order status via WhatsApp chat.", category: "Commerce", rating: 4.7, installs: 1830, installed: false },
  { id: 6, name: "Review Collector",        desc: "Automatically ask for Google reviews after a successful transaction.", category: "Marketing", rating: 4.4, installs: 432, installed: false },
];

const catColor: Record<string, string> = {
  AI:            "bg-primary/15 text-primary border-primary/20",
  Automation:    "bg-violet-500/15 text-violet-400 border-violet-500/20",
  Communication: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  Commerce:      "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  Marketing:     "bg-amber-500/15 text-amber-400 border-amber-500/20",
};

export default function Apps() {
  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">App Marketplace</h1>
        <p className="text-muted-foreground text-sm mt-1">Extend WhatsDash with powerful add-on apps</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {APPS.map(app => (
          <Card key={app.id} className="rounded-xl border-border/60 hover:border-primary/30 transition-colors flex flex-col" data-testid={`app-card-${app.id}`}>
            <CardContent className="p-5 flex flex-col flex-1 gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
                  <AppWindow className="w-5 h-5 text-primary" />
                </div>
                <Badge className={`text-[10px] ${catColor[app.category] ?? ""}`}>{app.category}</Badge>
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm">{app.name}</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{app.desc}</p>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <span>{app.rating}</span>
                  <span className="text-muted-foreground/40">·</span>
                  <Download className="w-3 h-3" />
                  <span>{app.installs.toLocaleString()}</span>
                </div>
                <Button
                  size="sm"
                  variant={app.installed ? "outline" : "default"}
                  className={app.installed ? "border-primary/30 text-primary hover:bg-primary/10" : "bg-primary hover:bg-primary/90 text-white"}
                >
                  {app.installed ? "Installed" : "Install"}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
