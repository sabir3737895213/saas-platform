import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ShoppingCart, TrendingUp, Clock, CheckCircle, XCircle } from "lucide-react";

const ORDERS = [
  { id: "ORD-001", customer: "Sarah Johnson",      product: "Premium Package", amount: "$149", status: "completed", time: "2h ago" },
  { id: "ORD-002", customer: "Mohammed Al-Rashid", product: "Starter Bundle",  amount: "$49",  status: "pending",   time: "3h ago" },
  { id: "ORD-003", customer: "Amina Diallo",       product: "Business Plan",   amount: "$299", status: "completed", time: "5h ago" },
  { id: "ORD-004", customer: "Carlos Mendez",      product: "Add-on Services", amount: "$79",  status: "cancelled", time: "8h ago" },
  { id: "ORD-005", customer: "Priya Sharma",       product: "Premium Package", amount: "$149", status: "completed", time: "1d ago" },
  { id: "ORD-006", customer: "Jean-Pierre Dubois", product: "Starter Bundle",  amount: "$49",  status: "pending",   time: "1d ago" },
];

const statusConfig: Record<string, { icon: React.ElementType; badgeClass: string; label: string }> = {
  completed: { icon: CheckCircle, badgeClass: "bg-emerald-500/15 text-emerald-400 border-0", label: "Completed" },
  pending:   { icon: Clock,       badgeClass: "bg-amber-500/15 text-amber-400 border-0",     label: "Pending" },
  cancelled: { icon: XCircle,     badgeClass: "bg-destructive/15 text-destructive border-0",  label: "Cancelled" },
};

const GLASS_CARD = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 transition-all duration-300";

const KPI_STATS = [
  { icon: ShoppingCart, label: "Total Orders",  accentBg: "bg-teal-500/15 border-teal-500/20",    accentIcon: "text-teal-400" },
  { icon: CheckCircle,  label: "Completed",     accentBg: "bg-emerald-500/15 border-emerald-500/20", accentIcon: "text-emerald-400" },
  { icon: Clock,        label: "Pending",       accentBg: "bg-amber-500/15 border-amber-500/20",   accentIcon: "text-amber-400" },
  { icon: TrendingUp,   label: "Revenue",       accentBg: "bg-violet-500/15 border-violet-500/20", accentIcon: "text-violet-400" },
];

export default function Orders() {
  const completed = ORDERS.filter(o => o.status === "completed");
  const pending   = ORDERS.filter(o => o.status === "pending");
  const total     = completed.reduce((s, o) => s + parseFloat(o.amount.replace("$", "")), 0);

  const kpiValues = [ORDERS.length, completed.length, pending.length, `$${total}`];

  return (
    <div className="relative overflow-auto h-full bg-slate-950">

      {/* ── Ambient glow blobs ────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-24 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl opacity-60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-80 h-80 bg-teal-400/8 rounded-full blur-3xl opacity-50"
      />

      <div className="relative max-w-[1400px] mx-auto px-6 py-6 space-y-6">

        {/* ── Header ─────────────────────────────────────────────────── */}
        <div className="flex items-start justify-between gap-4 flex-wrap pb-5 border-b border-white/8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Orders</h1>
            <p className="text-slate-400 text-sm mt-0.5">Orders generated through AI conversations</p>
          </div>
          <Button
            className="bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold shadow-md shadow-teal-500/20"
            data-testid="button-export-orders"
          >
            Export
          </Button>
        </div>

        {/* ── KPI Cards ─────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {KPI_STATS.map((s, i) => (
            <Card key={s.label} className={GLASS_CARD}>
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-[0.18em] leading-tight pt-0.5">
                    {s.label}
                  </p>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 border ${s.accentBg}`}>
                    <s.icon className={`w-5 h-5 ${s.accentIcon}`} />
                  </div>
                </div>
                <p className="text-3xl font-semibold tracking-tight text-white tabular-nums">{kpiValues[i]}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── Order Table ────────────────────────────────────────────── */}
        <Card className={GLASS_CARD}>
          <CardHeader className="pb-3 px-6 pt-5">
            <CardTitle className="text-sm font-semibold text-slate-200">Order History</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              All orders generated by AI agent conversations
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/8">
                    {["Order", "Customer", "Product", "Amount", "Status", "Time"].map((h) => (
                      <th
                        key={h}
                        className="text-left px-6 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ORDERS.map((order) => {
                    const s = statusConfig[order.status];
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
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
