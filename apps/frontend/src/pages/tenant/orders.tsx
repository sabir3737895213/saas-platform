import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ShoppingCart, TrendingUp, Clock, CheckCircle, XCircle, Search, Download } from "lucide-react";

const ORDERS = [
  { id: "ORD-001", customer: "Sarah Johnson",      product: "Premium Package", amount: "$149", status: "completed", time: "2h ago" },
  { id: "ORD-002", customer: "Mohammed Al-Rashid", product: "Starter Bundle",  amount: "$49",  status: "pending",   time: "3h ago" },
  { id: "ORD-003", customer: "Amina Diallo",       product: "Business Plan",   amount: "$299", status: "completed", time: "5h ago" },
  { id: "ORD-004", customer: "Carlos Mendez",      product: "Add-on Services", amount: "$79",  status: "cancelled", time: "8h ago" },
  { id: "ORD-005", customer: "Priya Sharma",       product: "Premium Package", amount: "$149", status: "completed", time: "1d ago" },
  { id: "ORD-006", customer: "Jean-Pierre Dubois", product: "Starter Bundle",  amount: "$49",  status: "pending",   time: "1d ago" },
];

const GLASS_CARD = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 transition-all duration-300";

export default function Orders() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");

  const statusConfig = useMemo(() => ({
    completed: { icon: CheckCircle, badgeClass: "bg-emerald-500/15 text-emerald-400 border-0", label: t("orders.statusCompleted"), accentBg: "bg-emerald-500/15 border-emerald-500/20", accentIcon: "text-emerald-400" },
    pending:   { icon: Clock,       badgeClass: "bg-amber-500/15 text-amber-400 border-0",     label: t("orders.statusPending"),   accentBg: "bg-amber-500/15 border-amber-500/20",   accentIcon: "text-amber-400" },
    cancelled: { icon: XCircle,     badgeClass: "bg-destructive/15 text-destructive border-0",  label: t("orders.statusCancelled"), accentBg: "bg-red-500/15 border-red-500/20",       accentIcon: "text-red-400" },
  }), [t]);

  const completed = ORDERS.filter(o => o.status === "completed");
  const pending   = ORDERS.filter(o => o.status === "pending");
  const revenue   = completed.reduce((s, o) => s + parseFloat(o.amount.replace("$", "")), 0);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ORDERS;
    return ORDERS.filter(o =>
      o.id.toLowerCase().includes(q) ||
      o.customer.toLowerCase().includes(q) ||
      o.product.toLowerCase().includes(q) ||
      o.status.includes(q),
    );
  }, [search]);

  const KPI_STATS = [
    { icon: ShoppingCart, label: t("orders.kpiTotal"),     value: ORDERS.length,      accentBg: "bg-teal-500/15 border-teal-500/20",    accentIcon: "text-teal-400",    shadow: "shadow-teal-500/20" },
    { icon: CheckCircle,  label: t("orders.kpiCompleted"), value: completed.length,   accentBg: "bg-emerald-500/15 border-emerald-500/20", accentIcon: "text-emerald-400", shadow: "shadow-emerald-500/20" },
    { icon: Clock,        label: t("orders.kpiPending"),   value: pending.length,     accentBg: "bg-amber-500/15 border-amber-500/20",   accentIcon: "text-amber-400",   shadow: "shadow-amber-500/20" },
    { icon: TrendingUp,   label: t("orders.kpiRevenue"),   value: `$${revenue}`,      accentBg: "bg-violet-500/15 border-violet-500/20", accentIcon: "text-violet-400",  shadow: "shadow-violet-500/20" },
  ];

  const TABLE_COLS = [
    t("orders.colOrder"), t("orders.colCustomer"), t("orders.colProduct"),
    t("orders.colAmount"), t("orders.colStatus"), t("orders.colTime"),
  ];

  return (
    <div className="relative overflow-auto h-full bg-slate-950">

      {/* ── Ambient glow blobs ─────────────────────────────────────────── */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl opacity-60" />
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-80 h-80 bg-teal-400/8 rounded-full blur-3xl opacity-50" />

      <div className="relative max-w-[1400px] mx-auto px-6 py-6 space-y-6">

        {/* ── Header ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-4 flex-wrap pb-5 border-b border-white/8">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white" data-testid="text-orders-title">
              {t("orders.title")}
            </h1>
            <p className="text-slate-400 text-sm mt-0.5">{t("orders.subtitle")}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute start-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("orders.searchPlaceholder")}
                className="h-9 ps-8 w-52 text-xs bg-white/5 border-white/10 focus-visible:ring-1 focus-visible:ring-teal-500/40 text-slate-300 placeholder:text-slate-600 rounded-xl"
                data-testid="input-orders-search"
              />
            </div>
            <Button
              className="gap-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold shadow-md shadow-teal-500/20"
              data-testid="button-export-orders"
            >
              <Download className="w-3.5 h-3.5" />
              {t("orders.export")}
            </Button>
          </div>
        </div>

        {/* ── KPI Cards ───────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {KPI_STATS.map((s) => (
            <Card key={s.label} className={GLASS_CARD}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-tight pt-0.5">
                    {s.label}
                  </p>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 border shadow-md ${s.accentBg} ${s.shadow}`}>
                    <s.icon className={`w-5 h-5 ${s.accentIcon}`} />
                  </div>
                </div>
                <p className="text-3xl font-bold tracking-tight text-white tabular-nums">{s.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── Order Table ─────────────────────────────────────────────── */}
        <Card className={GLASS_CARD}>
          <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3 px-6 pt-5">
            <div>
              <CardTitle className="text-base font-semibold text-slate-100">{t("orders.tableTitle")}</CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">{t("orders.tableDesc")}</CardDescription>
            </div>
            {search && (
              <p className="text-xs text-slate-500 flex-shrink-0">
                {filteredOrders.length} / {ORDERS.length}
              </p>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {filteredOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                  <ShoppingCart className="w-6 h-6 text-teal-400/40" />
                </div>
                <p className="text-sm text-slate-500">{t("orders.noResults")}</p>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-teal-400 hover:text-teal-300"
                  onClick={() => setSearch("")}
                  data-testid="button-clear-search"
                >
                  {t("orders.searchPlaceholder").replace("…", "")} ×
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/8">
                      {TABLE_COLS.map((h) => (
                        <th
                          key={h}
                          className="text-left px-6 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const s = statusConfig[order.status as keyof typeof statusConfig];
                      return (
                        <tr
                          key={order.id}
                          className="border-b border-white/5 hover:bg-teal-500/5 transition-colors"
                          data-testid={`order-row-${order.id}`}
                        >
                          <td className="px-6 py-4 font-mono text-xs text-slate-500">{order.id}</td>
                          <td className="px-6 py-4 font-semibold text-slate-200">{order.customer}</td>
                          <td className="px-6 py-4 text-slate-400">{order.product}</td>
                          <td className="px-6 py-4 font-bold text-white tabular-nums">{order.amount}</td>
                          <td className="px-6 py-4">
                            <Badge className={`text-[10px] px-2 h-5 capitalize font-semibold gap-1 ${s.badgeClass}`}>
                              <s.icon className="w-3 h-3" />
                              {s.label}
                            </Badge>
                          </td>
                          <td className="px-6 py-4 text-xs text-slate-500 tabular-nums">{order.time}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
