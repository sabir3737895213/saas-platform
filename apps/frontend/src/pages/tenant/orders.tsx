import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShoppingCart, TrendingUp, Clock, CheckCircle, XCircle, Search, Download, Plus, AlertCircle, CircleCheck, MessageSquare, Eye, Copy, ExternalLink, StickyNote, Package, User } from "lucide-react";
import { Link } from "wouter";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

// ── Local types ───────────────────────────────────────────────────────────────
interface Order {
  id: string;
  tenantId: string;
  customerId: string | null;
  productId: string | null;
  amount: number;
  currency: string;
  status: string;
  note: string | null;
  createdAt: string;
}
interface Customer { id: string; name: string | null; phone: string; }
interface Product  { id: string; name: string; price: number; }

// ── Constants ─────────────────────────────────────────────────────────────────
const GLASS_CARD = "rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xl shadow-xl shadow-black/20 hover:border-white/15 transition-all duration-300";
const VALID_STATUSES = ["pending", "confirmed", "completed", "cancelled"] as const;
type OrderStatus = typeof VALID_STATUSES[number];

// ── Create-order form schema ───────────────────────────────────────────────────
const createOrderSchema = z.object({
  customerId: z.string().optional(),
  productId:  z.string().optional(),
  amount:     z.coerce.number().positive("Amount must be positive"),
  currency:   z.string().min(1, "Required").max(3, "Max 3 chars").default("USD"),
  status:     z.enum(VALID_STATUSES).default("pending"),
  note:       z.string().optional(),
});
type CreateOrderValues = z.infer<typeof createOrderSchema>;

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function Orders() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [search, setSearch]       = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<Order | null>(null);

  // ── Queries ───────────────────────────────────────────────────────────────
  const { data: orders = [], isLoading, isError } = useQuery<Order[]>({
    queryKey: ["/api/tenant/orders"],
  });
  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["/api/tenant/customers"],
    queryFn: async () => {
      const res = await fetch("/api/tenant/customers?limit=500", { headers: { Authorization: `Bearer ${localStorage.getItem("token") ?? ""}` } });
      const json = await res.json();
      return Array.isArray(json) ? json : (json?.data ?? []);
    },
  });
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["/api/tenant/products"],
  });

  // ── Lookup maps ───────────────────────────────────────────────────────────
  const customerMap = useMemo(() => Object.fromEntries(customers.map(c => [c.id, c])), [customers]);
  const productMap  = useMemo(() => Object.fromEntries(products.map(p => [p.id, p])),  [products]);

  // ── Mutations ─────────────────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (data: CreateOrderValues) => apiRequest("POST", "/api/tenant/orders", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/orders"] });
      setDialogOpen(false);
      form.reset({ currency: "USD", status: "pending", amount: 0 });
      toast({ title: "Order created" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest("PATCH", `/api/tenant/orders/${id}/status`, { status }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/orders"] });
      setDetailOrder(prev => prev?.id === vars.id ? { ...prev, status: vars.status } : prev);
      const newLabel = statusConfig[vars.status as OrderStatus]?.label ?? vars.status;
      toast({ title: `${t("orders.updateStatus")}: ${newLabel}` });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // ── Form ──────────────────────────────────────────────────────────────────
  const form = useForm<CreateOrderValues>({
    resolver: zodResolver(createOrderSchema),
    defaultValues: { currency: "USD", status: "pending", amount: 0 },
  });

  function onSubmit(values: CreateOrderValues) {
    createMutation.mutate({
      ...values,
      customerId: values.customerId || undefined,
      productId:  values.productId  || undefined,
      note:       values.note       || undefined,
    });
  }

  // ── Derived data ──────────────────────────────────────────────────────────
  const statusConfig = useMemo(() => ({
    completed: { icon: CheckCircle, badgeClass: "bg-emerald-500/15 text-emerald-400 border-0",   label: t("orders.statusCompleted"), accentBg: "bg-emerald-500/15 border-emerald-500/20", accentIcon: "text-emerald-400", dot: "bg-emerald-400", desc: t("orders.descCompleted") },
    confirmed: { icon: CircleCheck, badgeClass: "bg-blue-500/15 text-blue-400 border-0",         label: t("orders.statusConfirmed"), accentBg: "bg-blue-500/15 border-blue-500/20",     accentIcon: "text-blue-400",    dot: "bg-blue-400",    desc: t("orders.descConfirmed") },
    pending:   { icon: Clock,       badgeClass: "bg-amber-500/15 text-amber-400 border-0",       label: t("orders.statusPending"),   accentBg: "bg-amber-500/15 border-amber-500/20",   accentIcon: "text-amber-400",   dot: "bg-amber-400",   desc: t("orders.descPending")   },
    cancelled: { icon: XCircle,     badgeClass: "bg-red-500/15 text-red-400 border-0",           label: t("orders.statusCancelled"), accentBg: "bg-red-500/15 border-red-500/20",       accentIcon: "text-red-400",     dot: "bg-red-400",     desc: t("orders.descCancelled") },
  }), [t]);

  const completedOrders = orders.filter(o => o.status === "completed");
  const pendingOrders   = orders.filter(o => o.status === "pending");
  const revenue         = completedOrders.reduce((sum, o) => sum + (o.amount ?? 0), 0);

  const KPI_STATS = [
    { icon: ShoppingCart, label: t("orders.kpiTotal"),     value: orders.length,          accentBg: "bg-teal-500/15 border-teal-500/20",     accentIcon: "text-teal-400",    shadow: "shadow-teal-500/20"    },
    { icon: CheckCircle,  label: t("orders.kpiCompleted"), value: completedOrders.length, accentBg: "bg-emerald-500/15 border-emerald-500/20", accentIcon: "text-emerald-400", shadow: "shadow-emerald-500/20" },
    { icon: Clock,        label: t("orders.kpiPending"),   value: pendingOrders.length,   accentBg: "bg-amber-500/15 border-amber-500/20",   accentIcon: "text-amber-400",   shadow: "shadow-amber-500/20"   },
    { icon: TrendingUp,   label: t("orders.kpiRevenue"),   value: revenue.toFixed(2),     accentBg: "bg-violet-500/15 border-violet-500/20", accentIcon: "text-violet-400",  shadow: "shadow-violet-500/20"  },
  ];

  const TABLE_COLS = [
    t("orders.colOrder"), t("orders.colCustomer"), t("orders.colProduct"),
    t("orders.colAmount"), t("orders.colTime"),
  ];

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(o => {
      const cust = o.customerId ? (customerMap[o.customerId]?.name ?? customerMap[o.customerId]?.phone ?? "") : "";
      const prod = o.productId  ? (productMap[o.productId]?.name ?? "") : "";
      return (
        o.id.toLowerCase().includes(q) ||
        cust.toLowerCase().includes(q) ||
        prod.toLowerCase().includes(q) ||
        o.status.includes(q) ||
        o.currency.toLowerCase().includes(q)
      );
    });
  }, [search, orders, customerMap, productMap]);

  return (
    <div className="relative bg-slate-950">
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
              onClick={() => setDialogOpen(true)}
              data-testid="button-new-order"
            >
              <Plus className="w-3.5 h-3.5" />
              {t("orders.newOrder")}
            </Button>
            <Button
              variant="outline"
              className="gap-2 border-white/10 text-slate-400 hover:text-slate-200 text-xs h-9"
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
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-[0.18em] leading-tight pt-0.5">{s.label}</p>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 border shadow-md ${s.accentBg} ${s.shadow}`}>
                    <s.icon className={`w-5 h-5 ${s.accentIcon}`} />
                  </div>
                </div>
                <p className="text-3xl font-bold tracking-tight text-white tabular-nums" data-testid={`kpi-orders-${s.label.toLowerCase().replace(/\s+/g, "-")}`}>{s.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* ── Table ───────────────────────────────────────────────────── */}
        <Card className={GLASS_CARD}>
          <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3 px-6 pt-5">
            <div>
              <CardTitle className="text-base font-semibold text-slate-100">{t("orders.tableTitle")}</CardTitle>
              <CardDescription className="text-xs text-slate-500 mt-0.5">{t("orders.tableDesc")}</CardDescription>
            </div>
            {search && (
              <p className="text-xs text-slate-500 flex-shrink-0">
                {filteredOrders.length} / {orders.length}
              </p>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex items-center justify-center py-16 gap-3 text-slate-500">
                <div className="w-5 h-5 rounded-full border-2 border-teal-500/40 border-t-teal-400 animate-spin" />
                <span className="text-sm">{t("orders.loadingOrders")}</span>
              </div>
            ) : isError ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <AlertCircle className="w-8 h-8 text-red-400/60" />
                <p className="text-sm text-slate-500">{t("orders.failedToLoad")}</p>
              </div>
            ) : orders.length === 0 && !search ? (
              <div className="flex flex-col items-center justify-center py-16 gap-4">
                <div className="w-16 h-16 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                  <ShoppingCart className="w-7 h-7 text-teal-400/50" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-slate-300">{t("orders.noOrders")}</p>
                  <p className="text-xs text-slate-500 mt-1">{t("orders.createFirstOrder")}</p>
                </div>
                <Button
                  size="sm"
                  className="gap-2 bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold"
                  onClick={() => setDialogOpen(true)}
                  data-testid="button-empty-new-order"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t("orders.newOrder")}
                </Button>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 gap-3">
                <div className="w-14 h-14 rounded-2xl bg-teal-500/10 border border-teal-500/15 flex items-center justify-center">
                  <ShoppingCart className="w-6 h-6 text-teal-400/40" />
                </div>
                <p className="text-sm text-slate-500">{t("orders.noResults")}</p>
                <Button size="sm" variant="ghost" className="text-xs text-teal-400 hover:text-teal-300" onClick={() => setSearch("")} data-testid="button-clear-search">
                  {t("orders.clearSearch")} ×
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/8">
                      {TABLE_COLS.map((h) => (
                        <th key={h} className="text-left px-6 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{h}</th>
                      ))}
                      <th className="text-left px-6 py-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{t("orders.colChange")}</th>
                      <th className="px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => {
                      const sc = statusConfig[order.status as OrderStatus] ?? statusConfig.pending;
                      const custName = order.customerId
                        ? (customerMap[order.customerId]?.name ?? customerMap[order.customerId]?.phone ?? "—")
                        : "—";
                      const prod = order.productId ? productMap[order.productId] : null;
                      const prodName = prod?.name ?? "—";
                      return (
                        <tr
                          key={order.id}
                          className="border-b border-white/5 hover:bg-teal-500/5 transition-colors"
                          data-testid={`order-row-${order.id}`}
                        >
                          <td className="px-6 py-4">
                            <span className="font-mono text-xs text-slate-500">{order.id.slice(0, 8)}…</span>
                            {order.note && (
                              <span
                                title={t("orders.hasNote")}
                                className="ml-2 inline-flex items-center"
                              >
                                <StickyNote className="w-3 h-3 text-amber-400/60" />
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-4 font-semibold text-slate-200">
                            {order.customerId ? (
                              <Link
                                to={`/conversations?customerId=${order.customerId}`}
                                className="inline-flex items-center gap-1.5 hover:text-teal-400 transition-colors group"
                                data-testid={`link-order-conversation-${order.id}`}
                              >
                                {custName}
                                <MessageSquare className="w-3.5 h-3.5 text-slate-600 group-hover:text-teal-400 transition-colors flex-shrink-0" />
                              </Link>
                            ) : custName}
                          </td>
                          <td className="px-6 py-4 text-slate-400">
                            {prod ? (
                              <span className="flex flex-col gap-0.5">
                                <span>{prod.name}</span>
                                <span className="text-[10px] text-slate-600 tabular-nums">{prod.price.toFixed(2)} {order.currency}</span>
                              </span>
                            ) : "—"}
                          </td>
                          <td className="px-6 py-4 font-bold text-white tabular-nums">{order.amount.toFixed(2)} {order.currency}</td>
                          <td className="px-6 py-4 text-xs text-slate-500 tabular-nums">{fmtDate(order.createdAt)}</td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${sc.dot}`} />
                              <Select
                                value={order.status}
                                onValueChange={(val) => statusMutation.mutate({ id: order.id, status: val })}
                                disabled={statusMutation.isPending}
                              >
                                <SelectTrigger
                                  className="h-7 w-[7.5rem] text-xs bg-white/5 border-white/10 text-slate-300"
                                  data-testid={`select-status-${order.id}`}
                                >
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {VALID_STATUSES.map(s => {
                                    const cfg = statusConfig[s];
                                    return (
                                      <SelectItem key={s} value={s} className="text-xs">
                                        <span className="flex items-center gap-2">
                                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg?.dot}`} />
                                          {cfg?.label ?? s}
                                        </span>
                                      </SelectItem>
                                    );
                                  })}
                                </SelectContent>
                              </Select>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-slate-500 hover:text-teal-400 hover:bg-teal-500/10 rounded-lg"
                              onClick={() => setDetailOrder(order)}
                              data-testid={`button-view-order-${order.id}`}
                              title="View details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Button>
                          </td>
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

      {/* ── New Order Dialog ─────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) form.reset({ currency: "USD", status: "pending", amount: 0 }); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("orders.newOrder")}</DialogTitle>
            <DialogDescription>Create a new order. Amount and currency are required.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

              <FormField control={form.control} name="customerId" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("orders.formCustomer")} <span className="text-slate-500 font-normal">{t("orders.optional")}</span></FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? ""}>
                    <FormControl>
                      <SelectTrigger data-testid="select-new-order-customer">
                        <SelectValue placeholder="Select customer…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {customers.map(c => (
                        <SelectItem key={c.id} value={c.id}>{c.name ?? c.phone}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="productId" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("orders.formProduct")} <span className="text-slate-500 font-normal">{t("orders.optional")}</span></FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ?? ""}>
                    <FormControl>
                      <SelectTrigger data-testid="select-new-order-product">
                        <SelectValue placeholder="Select product…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {products.map(p => (
                        <SelectItem key={p.id} value={p.id}>{p.name} — {p.price}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("orders.formAmount")} *</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0.01" placeholder="0.00" {...field} data-testid="input-new-order-amount" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="currency" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("orders.formCurrency")}</FormLabel>
                    <FormControl>
                      <Input placeholder="USD" maxLength={3} {...field} data-testid="input-new-order-currency" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("orders.formStatus")}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger data-testid="select-new-order-status">
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {VALID_STATUSES.map(s => (
                        <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="note" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("orders.formNote")} <span className="text-slate-500 font-normal">{t("orders.optional")}</span></FormLabel>
                  <FormControl>
                    <Textarea placeholder="Any extra details…" rows={2} {...field} data-testid="textarea-new-order-note" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>{t("common.cancel")}</Button>
                <Button
                  type="submit"
                  className="bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold"
                  disabled={createMutation.isPending}
                  data-testid="button-submit-new-order"
                >
                  {createMutation.isPending ? t("orders.creating") : t("orders.createOrder")}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── Order Detail Dialog ───────────────────────────────────────────── */}
      {detailOrder && (() => {
        const o = detailOrder;
        const sc = statusConfig[o.status as OrderStatus] ?? statusConfig.pending;
        const cust = o.customerId ? customerMap[o.customerId] : null;
        const custName = cust ? (cust.name ?? cust.phone) : null;
        const prod = o.productId ? productMap[o.productId] : null;
        return (
          <Dialog open={!!detailOrder} onOpenChange={(open) => { if (!open) setDetailOrder(null); }}>
            <DialogContent className="sm:max-w-md" data-testid="dialog-order-detail">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <ShoppingCart className="w-4 h-4 text-teal-400" />
                  {t("orders.detailTitle")}
                  {custName && (
                    <span className="text-slate-500 font-normal text-sm truncate max-w-[10rem]">— {custName}</span>
                  )}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-3 py-1 max-h-[72vh] overflow-y-auto pr-1">

                {/* ── 1. Status (prominent, top) ────────────────────────── */}
                <div className={`p-4 rounded-xl border ${sc.accentBg}`}>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div>
                      <Badge className={`text-[11px] px-2.5 h-6 font-semibold gap-1.5 ${sc.badgeClass}`}>
                        <sc.icon className="w-3.5 h-3.5" />
                        {sc.label}
                      </Badge>
                      <p className={`text-xs mt-1.5 ${sc.accentIcon}`}>{sc.desc}</p>
                    </div>
                    <div className="flex-shrink-0">
                      <Select
                        value={o.status}
                        onValueChange={(val) => statusMutation.mutate({ id: o.id, status: val })}
                        disabled={statusMutation.isPending}
                      >
                        <SelectTrigger
                          className="h-7 w-[8rem] text-xs bg-black/20 border-white/10 text-slate-300"
                          data-testid="select-detail-status"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {VALID_STATUSES.map(s => {
                            const cfg = statusConfig[s];
                            return (
                              <SelectItem key={s} value={s} className="text-xs">
                                <span className="flex items-center gap-2">
                                  <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cfg?.dot}`} />
                                  {cfg?.label ?? s}
                                </span>
                              </SelectItem>
                            );
                          })}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 font-mono">{t("orders.workflowHint")}</p>
                </div>

                {/* ── 2. Customer ───────────────────────────────────────── */}
                <div className="p-3 rounded-xl bg-white/4 border border-white/8">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 flex items-center gap-1.5 mb-2">
                    <User className="w-3 h-3" /> {t("orders.formCustomer")}
                  </p>
                  {cust ? (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-200 truncate">{custName}</p>
                        {cust.name && cust.phone !== custName && (
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">{cust.phone}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <Link to={`/customers/${o.customerId}`}>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-slate-400 hover:text-teal-400 gap-1 rounded-lg" data-testid="button-detail-view-customer">
                            <ExternalLink className="w-3 h-3" /> {t("orders.viewCustomer")}
                          </Button>
                        </Link>
                        <Link to={`/conversations?customerId=${o.customerId}`}>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-[10px] text-slate-400 hover:text-teal-400 gap-1 rounded-lg" data-testid="button-detail-open-chat">
                            <MessageSquare className="w-3 h-3" /> {t("orders.viewConversation")}
                          </Button>
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">—</p>
                  )}
                </div>

                {/* ── 3. Product + Amount (side by side) ───────────────── */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white/4 border border-white/8">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 flex items-center gap-1.5 mb-2">
                      <Package className="w-3 h-3" /> {t("orders.formProduct")}
                    </p>
                    {prod ? (
                      <div>
                        <p className="text-sm font-semibold text-slate-200 truncate">{prod.name}</p>
                        <p className="text-xs text-slate-500 tabular-nums mt-0.5">{prod.price.toFixed(2)} {o.currency}</p>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">—</p>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-white/4 border border-white/8">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 mb-2">{t("orders.formAmount")}</p>
                    <p className="text-xl font-bold text-white tabular-nums leading-tight">{o.amount.toFixed(2)}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{o.currency}</p>
                  </div>
                </div>

                {/* ── 4. Note (only when present) ───────────────────────── */}
                {o.note && (
                  <div className="p-3 rounded-xl bg-amber-500/8 border border-amber-500/15">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400/80 mb-1.5 flex items-center gap-1.5">
                      <StickyNote className="w-3 h-3" /> {t("orders.formNote")}
                    </p>
                    <p className="text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{o.note}</p>
                  </div>
                )}

                {/* ── 5. Meta strip: Date + Order ID ───────────────────── */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white/4 border border-white/8">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-600 mb-1">{t("orders.detailCreated")}</p>
                    <p className="text-xs text-slate-400">{fmtDate(o.createdAt)}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-white/4 border border-white/8">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-600 mb-1">{t("orders.detailId")}</p>
                      <Button
                        size="sm" variant="ghost"
                        className="h-5 w-5 p-0 text-slate-600 hover:text-teal-400 flex-shrink-0 -mt-1"
                        onClick={() => { navigator.clipboard.writeText(o.id); toast({ title: "Copied" }); }}
                        data-testid="button-copy-order-id"
                      >
                        <Copy className="w-3 h-3" />
                      </Button>
                    </div>
                    <p className="font-mono text-[10px] text-slate-500 truncate">{o.id}</p>
                  </div>
                </div>

              </div>

              <DialogFooter>
                <Button variant="ghost" className="text-xs" onClick={() => setDetailOrder(null)} data-testid="button-close-order-detail">
                  {t("orders.close")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}
