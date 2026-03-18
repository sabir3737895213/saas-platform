import { useTranslation } from "react-i18next";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { type Message } from "@shared/schema";
import { MessageSquare, Send, Bot, User, Search, Plus, ExternalLink, Mail, MapPin, CalendarDays, Building2, FileText } from "lucide-react";
import { formatDistanceToNow, format, isToday, isYesterday } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

interface ConversationWithCustomer {
  id: string;
  customerId: string;
  updatedAt: string;
  createdAt: string;
  customer: {
    id: string;
    name: string | null;
    phone: string;
    companyName: string | null;
    customerType: string | null;
    email: string | null;
    city: string | null;
    country: string | null;
    createdAt: string | null;
  };
  lastMessage?: { sender: string; content: string; createdAt: string };
}

interface Customer { id: string; name: string | null; phone: string; }

function getInitials(name: string | null | undefined, phone: string) {
  const src = name ?? phone;
  return src.replace(/\D/g, "").charAt(0) || src.charAt(0).toUpperCase();
}

function getMsgDateLabel(iso: string, todayStr: string, yesterdayStr: string): string {
  const d = new Date(iso);
  if (isToday(d)) return todayStr;
  if (isYesterday(d)) return yesterdayStr;
  return format(d, "MMM d, yyyy");
}

function groupMessagesByDate(messages: Message[], todayStr: string, yesterdayStr: string) {
  const groups: { label: string; msgs: Message[] }[] = [];
  for (const msg of messages) {
    const label = msg.createdAt ? getMsgDateLabel(msg.createdAt, todayStr, yesterdayStr) : "";
    const last = groups[groups.length - 1];
    if (last && last.label === label) {
      last.msgs.push(msg);
    } else {
      groups.push({ label, msgs: [msg] });
    }
  }
  return groups;
}

interface OrderItem {
  id: string;
  amount: number;
  currency: string;
  status: string;
  createdAt: string;
}

interface DevisItem {
  id: string;
  title: string;
  estimateNumber: string | null;
  total: number | null;
  currency: string;
  status: string;
  workflowStage: string;
  createdAt: string;
}

const ORDER_STATUS_DOT: Record<string, string> = {
  pending: "bg-amber-400",
  confirmed: "bg-blue-500",
  completed: "bg-green-500",
  cancelled: "bg-red-400",
};

const DEVIS_STATUS_DOT: Record<string, string> = {
  DRAFT: "bg-muted-foreground/60",
  SENT: "bg-blue-500",
  APPROVED: "bg-green-500",
  REJECTED: "bg-red-400",
  CONVERTED: "bg-violet-500",
};

export default function Conversations() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const urlId = searchParams.get("id");
  const urlCustomerId = searchParams.get("customerId");

  const [selectedId, setSelectedId] = useState<string | null>(urlId);
  const [search, setSearch] = useState("");
  const [newMsg, setNewMsg] = useState("");
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [newConvCustomer, setNewConvCustomer] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: conversations, isLoading: convsLoading } = useQuery<ConversationWithCustomer[]>({
    queryKey: ["/api/tenant/conversations"],
    refetchInterval: 3000,
  });
  const { data: customers } = useQuery<Customer[]>({
    queryKey: ["/api/tenant/customers"],
    queryFn: async () => {
      const res = await fetch("/api/tenant/customers?limit=500", { headers: { Authorization: `Bearer ${localStorage.getItem("token") ?? ""}` } });
      const json = await res.json();
      return Array.isArray(json) ? json : (json?.data ?? []);
    },
  });
  const { data: messages, isLoading: msgsLoading } = useQuery<Message[]>({
    queryKey: ["/api/tenant/conversations", selectedId, "messages"],
    queryFn: async () => {
      if (!selectedId) return [];
      const res = await fetch(`/api/tenant/conversations/${selectedId}/messages`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load messages");
      return res.json();
    },
    enabled: !!selectedId,
    refetchInterval: 3000,
  });

  useEffect(() => {
    if (urlId) setSelectedId(urlId);
  }, [urlId]);

  useEffect(() => {
    if (!urlCustomerId || !conversations) return;
    const conv = conversations.find(c => c.customerId === urlCustomerId);
    if (conv) setSelectedId(conv.id);
  }, [urlCustomerId, conversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const selectedConv = conversations?.find(c => c.id === selectedId);
  const activeCustomerId = selectedConv?.customer.id ?? "";

  const { data: customerOrders } = useQuery<OrderItem[]>({
    queryKey: ["/api/tenant/customers", activeCustomerId, "orders"],
    queryFn: async () => {
      if (!activeCustomerId) return [];
      const r = await fetch(`/api/tenant/customers/${activeCustomerId}/orders`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d.slice(0, 3) : [];
    },
    enabled: !!activeCustomerId,
  });

  const { data: customerDevis } = useQuery<DevisItem[]>({
    queryKey: ["/api/tenant/customers", activeCustomerId, "devis"],
    queryFn: async () => {
      if (!activeCustomerId) return [];
      const r = await fetch(`/api/tenant/customers/${activeCustomerId}/devis`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d.slice(0, 3) : [];
    },
    enabled: !!activeCustomerId,
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      if (!selectedId || !newMsg.trim()) return;
      const res = await apiRequest("POST", `/api/tenant/conversations/${selectedId}/messages`, {
        sender: "BOT",
        content: newMsg,
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/conversations", selectedId, "messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/conversations"] });
      setNewMsg("");
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const createConvMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/conversations", { customerId: newConvCustomer });
      return res.json();
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/conversations"] });
      setNewConvOpen(false);
      setNewConvCustomer("");
      if (data?.id) setSelectedId(data.id);
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const filtered = (conversations ?? []).filter(c => {
    const name = c.customer.name ?? c.customer.phone;
    return name.toLowerCase().includes(search.toLowerCase()) || c.customer.phone.includes(search);
  });

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMutation.mutate();
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 flex-shrink-0 border-r flex flex-col bg-background">
        <div className="p-3 border-b">
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-semibold flex-1">{t("conversations.title")}</h2>
            {filtered.length > 0 && (
              <span className="text-[10px] font-semibold bg-muted text-muted-foreground rounded-full px-2 py-0.5 tabular-nums">
                {filtered.length}
              </span>
            )}
            <Button size="icon" variant="ghost" onClick={() => setNewConvOpen(true)} data-testid="button-new-conversation">
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              className="pl-8 h-8 text-sm"
              placeholder={t("common.search")}
              value={search}
              onChange={e => setSearch(e.target.value)}
              data-testid="input-search-conversations"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {convsLoading ? (
            <div className="p-3 space-y-2">
              {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-16 rounded-md" />)}
            </div>
          ) : !filtered.length ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground px-4 text-center">
              <MessageSquare className="w-8 h-8 mb-2 opacity-30" />
              <p className="text-sm">{search ? t("conversations.noResults") : t("conversations.noConversations")}</p>
            </div>
          ) : (
            filtered.map(c => {
              const isSelected = c.id === selectedId;
              return (
                <button
                  key={c.id}
                  className={`w-full flex items-start gap-3 px-4 py-3 border-b text-left transition-colors border-l-2 ${
                    isSelected
                      ? "bg-sidebar-accent border-l-primary"
                      : "border-l-transparent hover:bg-muted/50"
                  }`}
                  onClick={() => setSelectedId(c.id)}
                  data-testid={`conv-item-${c.id}`}
                >
                  <Avatar className="w-9 h-9 flex-shrink-0">
                    <AvatarFallback className="text-xs font-semibold bg-primary/10 text-primary">
                      {getInitials(c.customer.name, c.customer.phone)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-sm font-medium truncate">{c.customer.name ?? c.customer.phone}</p>
                      <p className="text-xs text-muted-foreground flex-shrink-0">
                        {c.updatedAt ? formatDistanceToNow(new Date(c.updatedAt), { addSuffix: false }) : ""}
                      </p>
                    </div>
                    {c.customer.name && (
                      <p className="text-xs text-muted-foreground">{c.customer.phone}</p>
                    )}
                    {c.lastMessage && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5 flex items-center gap-1">
                        {c.lastMessage.sender === "BOT" ? <Bot className="w-3 h-3 flex-shrink-0" /> : <User className="w-3 h-3 flex-shrink-0" />}
                        {c.lastMessage.content}
                      </p>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat panel */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        {!selectedId || !selectedConv ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <MessageSquare className="w-16 h-16 mb-4 opacity-20" />
            <p className="text-lg font-medium">{t("conversations.selectConversation")}</p>
            <p className="text-sm mt-1">{t("conversations.selectConversationHint")}</p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="border-b bg-card/50">
              {/* Identity row */}
              <div className="flex items-center gap-3 px-5 py-3">
                <Avatar className="w-10 h-10 flex-shrink-0">
                  <AvatarFallback className="text-sm font-semibold bg-primary/10 text-primary">
                    {getInitials(selectedConv.customer.companyName ?? selectedConv.customer.name, selectedConv.customer.phone)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  {/* Primary identity line */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm leading-tight">
                      {selectedConv.customer.companyName ?? selectedConv.customer.name ?? selectedConv.customer.phone}
                    </p>
                    {selectedConv.customer.customerType && (
                      <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 font-normal text-muted-foreground">
                        {selectedConv.customer.customerType === "company"
                          ? t("conversations.typeCompany")
                          : t("conversations.typeIndividual")}
                      </Badge>
                    )}
                  </div>
                  {/* Secondary lines */}
                  <div className="flex items-center gap-3 mt-0.5 flex-wrap">
                    {selectedConv.customer.companyName && selectedConv.customer.name && (
                      <span className="text-xs text-muted-foreground truncate">
                        {selectedConv.customer.name}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{selectedConv.customer.phone}</span>
                    {selectedConv.customer.email && (
                      <span className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                        <Mail className="w-3 h-3 flex-shrink-0" />
                        {selectedConv.customer.email}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Link href={`/customers/${selectedConv.customer.id}`}>
                    <Button variant="ghost" size="sm" className="text-xs gap-1.5 h-7 px-2.5" data-testid="button-view-customer">
                      <ExternalLink className="w-3 h-3" />
                      {t("conversations.viewCustomer")}
                    </Button>
                  </Link>
                  <Badge variant="secondary" className="text-xs">
                    <Bot className="w-3 h-3 mr-1" /> {t("conversations.aiActive")}
                  </Badge>
                </div>
              </div>

              {/* Context strip — always shown */}
              <div className="flex items-center gap-2 px-5 pb-2.5 flex-wrap">
                {(selectedConv.customer.city || selectedConv.customer.country) && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                    <MapPin className="w-3 h-3" />
                    {[selectedConv.customer.city, selectedConv.customer.country].filter(Boolean).join(", ")}
                  </span>
                )}
                {selectedConv.customer.createdAt && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                    <CalendarDays className="w-3 h-3" />
                    {t("conversations.customerSince")} {format(new Date(selectedConv.customer.createdAt), "MMM yyyy")}
                  </span>
                )}
                <Link href="/devis-builder">
                  <button
                    className="flex items-center gap-1 text-[11px] text-primary bg-primary/10 hover:bg-primary/20 rounded-full px-2 py-0.5 transition-colors"
                    data-testid="button-new-devis-shortcut"
                  >
                    <FileText className="w-3 h-3" />
                    {t("conversations.newDevis")}
                  </button>
                </Link>
              </div>

              {/* Linked records strip — shown only when data exists */}
              {((customerOrders?.length ?? 0) > 0 || (customerDevis?.length ?? 0) > 0) && (
                <div className="flex flex-col gap-1.5 px-5 pb-2.5 border-t pt-2">
                  {(customerOrders?.length ?? 0) > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground w-12 flex-shrink-0">
                        {t("conversations.recentOrders")}
                      </span>
                      {customerOrders!.map(o => (
                        <span key={o.id} className="flex items-center gap-1.5 text-[10px] bg-muted rounded-full px-2 py-0.5 whitespace-nowrap">
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${ORDER_STATUS_DOT[o.status] ?? "bg-muted-foreground"}`} />
                          {o.amount.toFixed(0)} {o.currency}
                          <span className="text-muted-foreground">· {format(new Date(o.createdAt), "MMM d")}</span>
                        </span>
                      ))}
                      <Link href="/orders">
                        <span className="text-[10px] text-primary hover:underline cursor-pointer whitespace-nowrap" data-testid="link-view-all-orders">
                          {t("conversations.viewAll")} →
                        </span>
                      </Link>
                    </div>
                  )}
                  {(customerDevis?.length ?? 0) > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground w-12 flex-shrink-0">
                        {t("conversations.recentDevis")}
                      </span>
                      {customerDevis!.map(d => (
                        <span key={d.id} className="flex items-center gap-1.5 text-[10px] bg-muted rounded-full px-2 py-0.5 whitespace-nowrap">
                          <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${DEVIS_STATUS_DOT[d.status] ?? "bg-muted-foreground/60"}`} />
                          {d.estimateNumber ?? d.title.slice(0, 18)}
                          {d.total != null && (
                            <span className="text-muted-foreground">· {d.total.toFixed(0)} {d.currency}</span>
                          )}
                        </span>
                      ))}
                      <Link href="/devis/downloads">
                        <span className="text-[10px] text-primary hover:underline cursor-pointer whitespace-nowrap" data-testid="link-view-all-devis">
                          {t("conversations.viewAll")} →
                        </span>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {msgsLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-3/4" />)}
                </div>
              ) : !messages?.length ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <p className="text-sm">{t("conversations.noMessages")}</p>
                </div>
              ) : (
                groupMessagesByDate(messages, t("conversations.today"), t("conversations.yesterday")).map(group => (
                  <div key={group.label}>
                    {/* Date separator */}
                    <div className="flex items-center gap-3 my-3">
                      <div className="flex-1 h-px bg-border" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-1 select-none">
                        {group.label}
                      </span>
                      <div className="flex-1 h-px bg-border" />
                    </div>
                    <div className="space-y-4">
                      {group.msgs.map(msg => {
                        const isBot = msg.sender === "BOT";
                        return (
                          <div key={msg.id} className={`flex gap-3 ${isBot ? "flex-row-reverse" : "flex-row"}`} data-testid={`msg-${msg.id}`}>
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${isBot ? "bg-primary" : "bg-muted"}`}>
                              {isBot ? <Bot className="w-3.5 h-3.5 text-primary-foreground" /> : <User className="w-3.5 h-3.5" />}
                            </div>
                            <div className={`max-w-[70%] flex flex-col ${isBot ? "items-end" : "items-start"}`}>
                              <div className={`px-4 py-2.5 rounded-xl text-sm whitespace-pre-wrap leading-relaxed ${
                                isBot
                                  ? "bg-primary text-primary-foreground rounded-tr-sm"
                                  : "bg-muted rounded-tl-sm"
                              }`}>
                                {msg.content}
                              </div>
                              <p className="text-xs text-muted-foreground mt-1 px-1">
                                {isBot ? t("conversations.senderBot") : t("conversations.senderCustomer")} · {msg.createdAt ? format(new Date(msg.createdAt), "h:mm a") : ""}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="px-5 py-3 border-t bg-card/30">
              <div className="flex items-end gap-2">
                <Textarea
                  className="resize-none text-sm flex-1"
                  placeholder={t("conversations.messagePlaceholder")}
                  rows={2}
                  value={newMsg}
                  onChange={e => setNewMsg(e.target.value)}
                  onKeyDown={handleKeyDown}
                  data-testid="input-message"
                />
                <Button
                  size="icon"
                  onClick={() => sendMutation.mutate()}
                  disabled={!newMsg.trim() || sendMutation.isPending}
                  data-testid="button-send-message"
                >
                  <Send className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">{t("conversations.sendingAs")}</p>
            </div>
          </>
        )}
      </div>

      {/* New Conversation Dialog */}
      <Dialog open={newConvOpen} onOpenChange={setNewConvOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("common.newConversation")}</DialogTitle>
            <DialogDescription>Start a conversation with one of your customers.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-2 block">{t("conversations.selectCustomer")}</label>
              <Select value={newConvCustomer} onValueChange={setNewConvCustomer}>
                <SelectTrigger data-testid="select-new-conv-customer">
                  <SelectValue placeholder={t("conversations.chooseCustomer")} />
                </SelectTrigger>
                <SelectContent>
                  {customers?.map(c => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name ?? c.phone} {c.name ? `(${c.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewConvOpen(false)}>{t("common.cancel")}</Button>
            <Button
              disabled={!newConvCustomer || createConvMutation.isPending}
              onClick={() => createConvMutation.mutate()}
              data-testid="button-create-conversation"
            >
              {t("conversations.startConversation")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
