import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertCustomerSchema, type Customer, type Devis, type Order, type Conversation } from "@shared/schema";
import { z } from "zod";
import {
  ArrowLeft, Pencil, Trash2, MessageSquare, Phone, Mail, Globe,
  MapPin, Building2, User2, ChevronDown, ChevronUp, ContactRound,
  FileText, Hash, Tag, Languages, Briefcase, ClipboardList,
  ExternalLink, CheckCircle2, Clock, AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { formatDistanceToNow } from "date-fns";

// ── Helpers ───────────────────────────────────────────────────────────────────
function displayName(c: Customer): string {
  if (c.name && c.companyName) return c.name;
  if (c.name) return c.name;
  if (c.companyName) return c.companyName;
  return c.phone;
}
function getInitials(c: Customer): string {
  const n = c.name || c.companyName || c.phone || "?";
  return n.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

// ── Read-only field ───────────────────────────────────────────────────────────
function ProfileField({
  label, value, href, icon: Icon,
}: { label: string; value?: string | null; href?: string; icon?: React.ComponentType<{ className?: string }> }) {
  if (!value) return null;
  return (
    <div className="space-y-0.5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">{label}</p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-primary hover:underline flex items-center gap-1.5"
          data-testid={`link-${label.toLowerCase().replace(/\s+/g, "-")}`}
        >
          {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
          {value}
        </a>
      ) : (
        <p className="text-sm flex items-center gap-1.5" data-testid={`field-${label.toLowerCase().replace(/\s+/g, "-")}`}>
          {Icon && <Icon className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />}
          {value}
        </p>
      )}
    </div>
  );
}

// ── Read-only section ─────────────────────────────────────────────────────────
function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  const hasContent = Array.isArray(children)
    ? children.some(Boolean)
    : Boolean(children);
  if (!hasContent) return null;
  return (
    <div className="rounded-lg border border-border/60 overflow-hidden">
      <div className="px-4 py-3 bg-muted/50 border-b border-border/60">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
      </div>
      <div className="px-4 py-4 grid grid-cols-2 gap-x-6 gap-y-4">
        {children}
      </div>
    </div>
  );
}

// ── Full-width field helper (for edit form) ───────────────────────────────────
function FullField({ children }: { children: React.ReactNode }) {
  return <div className="col-span-2">{children}</div>;
}

// ── Collapsible edit section ──────────────────────────────────────────────────
function EditSection({ title, children, defaultOpen = true }: {
  title: string; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border/60 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 bg-muted/50 hover:bg-muted/70 transition-colors text-left"
      >
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground/60" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/60" />}
      </button>
      {open && <div className="p-5 grid grid-cols-2 gap-4">{children}</div>}
    </div>
  );
}

// ── Form schema (same as customers.tsx) ──────────────────────────────────────
const formSchema = insertCustomerSchema.omit({ tenantId: true }).extend({
  phone: z.string().min(1, "Phone number is required"),
});
type FormValues = z.infer<typeof formSchema>;

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Fetch single customer — O(1), indexed by PK
  const { data: customer, isLoading, isError } = useQuery<Customer>({
    queryKey: ["/api/tenant/customers", id],
    enabled: !!id,
  });

  // Linked records
  const { data: conversation } = useQuery<Conversation | null>({
    queryKey: ["/api/tenant/customers", id, "conversation"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/customers/${id}/conversation`, { credentials: "include" });
      if (!r.ok) return null;
      const d = await r.json();
      return d;
    },
    enabled: !!id,
  });

  const { data: devisList } = useQuery<Array<Devis & { customerName?: string | null; customerCompanyName?: string | null }>>({
    queryKey: ["/api/tenant/customers", id, "devis"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/customers/${id}/devis`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: !!id,
  });

  const { data: ordersList } = useQuery<Order[]>({
    queryKey: ["/api/tenant/customers", id, "orders"],
    queryFn: async () => {
      const r = await fetch(`/api/tenant/customers/${id}/orders`, { credentials: "include" });
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    },
    enabled: !!id,
  });

  // Edit form
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      phone: "", name: null, companyName: null, contactPerson: null,
      salutation: null, customerType: null, email: null, emailSecondary: null,
      mobile: null, website: null, street: null, building: null, addressLine2: null,
      postalCode: null, city: null, country: null, language: null, category: null,
      sector: null, vatNumber: null, registrationNumber: null, notes: null, source: null,
    },
  });

  // Reset form when dialog opens
  function openEdit() {
    if (!customer) return;
    form.reset({
      phone: customer.phone ?? "",
      name: customer.name ?? null,
      companyName: customer.companyName ?? null,
      contactPerson: customer.contactPerson ?? null,
      salutation: customer.salutation ?? null,
      customerType: customer.customerType ?? null,
      email: customer.email ?? null,
      emailSecondary: customer.emailSecondary ?? null,
      mobile: customer.mobile ?? null,
      website: customer.website ?? null,
      street: customer.street ?? null,
      building: customer.building ?? null,
      addressLine2: customer.addressLine2 ?? null,
      postalCode: customer.postalCode ?? null,
      city: customer.city ?? null,
      country: customer.country ?? null,
      language: customer.language ?? null,
      category: customer.category ?? null,
      sector: customer.sector ?? null,
      vatNumber: customer.vatNumber ?? null,
      registrationNumber: customer.registrationNumber ?? null,
      notes: customer.notes ?? null,
      source: customer.source ?? null,
    });
    setEditOpen(true);
  }

  const { mutate: updateCustomer, isPending: isSaving } = useMutation({
    mutationFn: (data: Partial<FormValues>) =>
      apiRequest("PATCH", `/api/tenant/customers/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers", id] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      setEditOpen(false);
      toast({ title: "Profile updated" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const { mutate: deleteCustomer, isPending: isDeleting } = useMutation({
    mutationFn: () => apiRequest("DELETE", `/api/tenant/customers/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      navigate("/customers");
      toast({ title: "Customer deleted" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  function onSubmit(values: FormValues) {
    updateCustomer(values);
  }

  // ── Loading state ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-5 w-40" />
        <div className="flex items-center gap-4">
          <Skeleton className="w-16 h-16 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-36" />)}
        </div>
      </div>
    );
  }

  if (isError || !customer) {
    return (
      <div className="p-6 flex flex-col items-center justify-center py-24 text-muted-foreground">
        <p className="text-lg font-medium mb-2">Customer not found</p>
        <Button variant="outline" onClick={() => navigate("/customers")}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Customers
        </Button>
      </div>
    );
  }

  const locationStr = [customer.street, customer.building].filter(Boolean).join(" ");
  const cityStr = [customer.postalCode, customer.city, customer.country].filter(Boolean).join(", ");

  return (
    <div className="p-6 space-y-6 max-w-5xl">

      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/customers" className="hover:text-foreground transition-colors flex items-center gap-1.5" data-testid="link-back-customers">
          <ArrowLeft className="w-3.5 h-3.5" /> Customers
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium truncate">{displayName(customer)}</span>
      </div>

      {/* Hero header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <Avatar className="w-16 h-16" data-testid="avatar-customer">
            <AvatarFallback className="text-xl font-bold bg-primary/10 text-primary">
              {getInitials(customer)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold" data-testid="text-customer-name">{displayName(customer)}</h1>
              {customer.customerType && (
                <Badge variant="outline" className="text-xs" data-testid="badge-customer-type">
                  {customer.customerType === "company"
                    ? <><Building2 className="w-3 h-3 mr-1" />Company</>
                    : <><User2 className="w-3 h-3 mr-1" />Individual</>}
                </Badge>
              )}
            </div>
            {customer.companyName && customer.name && (
              <p className="text-sm text-muted-foreground mt-0.5">{customer.companyName}</p>
            )}
            {customer.createdAt && (
              <p className="text-xs text-muted-foreground mt-1" data-testid="text-created-at">
                Added {formatDistanceToNow(new Date(customer.createdAt as unknown as string), { addSuffix: true })}
              </p>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <Link to={`/conversations?customerId=${customer.id}`}>
            <Button variant="outline" size="sm" data-testid="button-open-chat">
              <MessageSquare className="w-4 h-4 mr-2" /> Open Chat
            </Button>
          </Link>
          <Button size="sm" onClick={openEdit} data-testid="button-edit-profile">
            <Pencil className="w-4 h-4 mr-2" /> Edit Profile
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDeleteOpen(true)} data-testid="button-delete-customer"
            className="text-destructive hover:text-destructive border-destructive/30 hover:border-destructive/60">
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Profile sections — 2-col grid on larger screens */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Identity */}
        <ProfileSection title="Identity">
          <ProfileField label="Type" value={customer.customerType} />
          <ProfileField label="Salutation" value={customer.salutation} />
          <ProfileField label="Full Name" value={customer.name} />
          <ProfileField label="Company" value={customer.companyName} />
          <ProfileField label="Contact Person" value={customer.contactPerson} />
        </ProfileSection>

        {/* Contact */}
        <ProfileSection title="Contact">
          <ProfileField label="Phone" value={customer.phone} icon={Phone} href={`tel:${customer.phone}`} />
          <ProfileField label="Mobile" value={customer.mobile} icon={Phone} href={`tel:${customer.mobile}`} />
          <ProfileField label="Email" value={customer.email} icon={Mail} href={`mailto:${customer.email}`} />
          <ProfileField label="Secondary Email" value={customer.emailSecondary} icon={Mail} href={`mailto:${customer.emailSecondary}`} />
          <ProfileField label="Website" value={customer.website} icon={Globe}
            href={customer.website?.startsWith("http") ? customer.website : `https://${customer.website}`} />
        </ProfileSection>

        {/* Address */}
        <ProfileSection title="Address">
          <ProfileField label="Street" value={locationStr || customer.street} icon={MapPin} />
          <ProfileField label="Address Line 2" value={customer.addressLine2} />
          <ProfileField label="Postal Code" value={customer.postalCode} />
          <ProfileField label="City" value={customer.city} />
          <ProfileField label="Country" value={customer.country} />
        </ProfileSection>

        {/* Business */}
        <ProfileSection title="Business &amp; Classification">
          <ProfileField label="Language" value={customer.language} icon={Languages} />
          <ProfileField label="Category" value={customer.category} icon={Tag} />
          <ProfileField label="Sector" value={customer.sector} icon={Briefcase} />
          <ProfileField label="VAT Number" value={customer.vatNumber} icon={Hash} />
          <ProfileField label="Registration No." value={customer.registrationNumber} icon={Hash} />
          <ProfileField label="Source" value={customer.source} />
        </ProfileSection>

      </div>

      {/* Internal notes — full width */}
      {customer.notes && (
        <div className="rounded-lg border border-border/60 overflow-hidden" data-testid="section-notes">
          <div className="px-4 py-3 bg-muted/50 border-b border-border/60">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Internal Notes</span>
          </div>
          <div className="px-4 py-4">
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{customer.notes}</p>
          </div>
        </div>
      )}

      {/* Related records */}
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Related Records</p>

        {/* Conversation */}
        <div className="rounded-lg border border-border/60 overflow-hidden" data-testid="section-conversation">
          <div className="px-4 py-3 bg-muted/50 border-b border-border/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">WhatsApp Conversation</span>
            </div>
            <Link to={`/conversations?customerId=${customer.id}`} className="text-xs text-primary hover:underline flex items-center gap-1" data-testid="link-all-conversations">
              Open Chat <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
          <div className="px-4 py-3">
            {conversation ? (
              <div className="flex items-center justify-between gap-3 py-1" data-testid="conversation-row">
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
                  <span className="text-muted-foreground">Active conversation</span>
                </div>
                <div className="flex items-center gap-3">
                  {conversation.updatedAt && (
                    <span className="text-xs text-muted-foreground/70">
                      {formatDistanceToNow(new Date(conversation.updatedAt as unknown as string), { addSuffix: true })}
                    </span>
                  )}
                  <Link to={`/conversations?customerId=${customer.id}`} className="text-xs text-primary hover:underline" data-testid="link-open-conversation">
                    View
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-2 text-sm text-muted-foreground/60">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{t("customers.noConversation")}</span>
                </div>
                <Link to={`/conversations?customerId=${customer.id}`} className="text-xs text-primary hover:underline" data-testid="link-start-conversation">
                  Start chat
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Devis / Quotes */}
        <div className="rounded-lg border border-border/60 overflow-hidden" data-testid="section-devis">
          <div className="px-4 py-3 bg-muted/50 border-b border-border/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Devis / Quotes
                {devisList && devisList.length > 0 && (
                  <span className="ml-2 text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-normal normal-case tracking-normal">
                    {devisList.length}
                  </span>
                )}
              </span>
            </div>
            <Link to="/devis" className="text-xs text-primary hover:underline flex items-center gap-1" data-testid="link-all-devis">
              All quotes <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-border/40">
            {(!devisList || devisList.length === 0) ? (
              <div className="px-4 py-3 text-sm text-muted-foreground/60 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                No quotes linked to this customer
              </div>
            ) : (
              devisList.map((d) => (
                <div key={d.id} className="px-4 py-2.5 flex items-center gap-3" data-testid={`devis-row-${d.id}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {d.estimateNumber && (
                        <span className="text-xs font-mono text-muted-foreground/70">{d.estimateNumber}</span>
                      )}
                      <span className="text-sm font-medium truncate">{d.title || "Untitled"}</span>
                    </div>
                    {d.createdAt && (
                      <p className="text-[11px] text-muted-foreground/50 mt-0.5">
                        {formatDistanceToNow(new Date(d.createdAt as unknown as string), { addSuffix: true })}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {d.total != null && (
                      <span className="text-sm font-semibold tabular-nums">
                        {d.total.toLocaleString(undefined, { style: "currency", currency: d.currency || "EUR", maximumFractionDigits: 0 })}
                      </span>
                    )}
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      d.status === "approved" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                      d.status === "sent" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" :
                      d.status === "rejected" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" :
                      "bg-muted text-muted-foreground"
                    }`} data-testid={`devis-status-${d.id}`}>
                      {d.status || "draft"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Orders */}
        <div className="rounded-lg border border-border/60 overflow-hidden" data-testid="section-orders">
          <div className="px-4 py-3 bg-muted/50 border-b border-border/60 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Orders
                {ordersList && ordersList.length > 0 && (
                  <span className="ml-2 text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-normal normal-case tracking-normal">
                    {ordersList.length}
                  </span>
                )}
              </span>
            </div>
            <Link to="/orders" className="text-xs text-primary hover:underline flex items-center gap-1" data-testid="link-all-orders">
              All orders <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
          <div className="divide-y divide-border/40">
            {(!ordersList || ordersList.length === 0) ? (
              <div className="px-4 py-3 text-sm text-muted-foreground/60 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                No orders linked to this customer
              </div>
            ) : (
              ordersList.map((o) => (
                <div key={o.id} className="px-4 py-2.5 flex items-center gap-3" data-testid={`order-row-${o.id}`}>
                  <div className="flex-1 min-w-0">
                    {o.note ? (
                      <p className="text-sm truncate">{o.note}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground/60 italic">Order #{o.id.slice(-6).toUpperCase()}</p>
                    )}
                    {o.createdAt && (
                      <p className="text-[11px] text-muted-foreground/50 mt-0.5">
                        {formatDistanceToNow(new Date(o.createdAt as unknown as string), { addSuffix: true })}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold tabular-nums">
                      {o.amount.toLocaleString(undefined, { style: "currency", currency: o.currency || "EUR", maximumFractionDigits: 0 })}
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      o.status === "completed" ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" :
                      o.status === "confirmed" ? "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" :
                      o.status === "cancelled" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" :
                      "bg-muted text-muted-foreground"
                    }`} data-testid={`order-status-${o.id}`}>
                      {o.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ── Edit Profile Dialog ───────────────────────────────────────────── */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-3xl p-0 gap-0 flex flex-col max-h-[90vh]">
          <div className="flex items-start gap-4 px-6 pt-6 pb-5 border-b border-border bg-muted/20">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <ContactRound className="w-5 h-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold leading-tight">Edit Customer Profile</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground mt-0.5">
                Update the customer profile. Only phone number is required.
              </DialogDescription>
            </div>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-6 py-5 space-y-5">

                  {/* Identity */}
                  <EditSection title="Identity">
                    <FullField>
                      <FormField control={form.control} name="customerType" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("customers.formType")}</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value ?? ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-customer-type">
                                <SelectValue placeholder="Individual or Company" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="individual">{t("customers.formIndividual")}</SelectItem>
                              <SelectItem value="company">{t("customers.formCompanyType")}</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </FullField>
                    <FormField control={form.control} name="salutation" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formSalutation")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value ?? ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-salutation">
                              <SelectValue placeholder="Select" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Mr.">Mr.</SelectItem>
                            <SelectItem value="Ms.">Ms.</SelectItem>
                            <SelectItem value="Mrs.">Mrs.</SelectItem>
                            <SelectItem value="Dr.">Dr.</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="name" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formFullName")}</FormLabel>
                        <FormControl><Input data-testid="input-name" placeholder="Full name" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="companyName" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formCompanyName")}</FormLabel>
                        <FormControl><Input data-testid="input-company-name" placeholder="Company" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="contactPerson" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formContactPerson")}</FormLabel>
                        <FormControl><Input data-testid="input-contact-person" placeholder="Contact person" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </EditSection>

                  {/* Contact */}
                  <EditSection title="Contact">
                    <FormField control={form.control} name="phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone <span className="text-destructive">*</span></FormLabel>
                        <FormControl><Input data-testid="input-phone" placeholder="+1234567890" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="mobile" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formMobile")}</FormLabel>
                        <FormControl><Input data-testid="input-mobile" placeholder="Mobile number" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formEmail")}</FormLabel>
                        <FormControl><Input data-testid="input-email" type="email" placeholder="email@example.com" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="emailSecondary" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formSecondaryEmail")}</FormLabel>
                        <FormControl><Input data-testid="input-email-secondary" type="email" placeholder="secondary@example.com" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="website" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("customers.formWebsite")}</FormLabel>
                          <FormControl><Input data-testid="input-website" placeholder="https://example.com" {...field} value={field.value ?? ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </FullField>
                  </EditSection>

                  {/* Address */}
                  <EditSection title="Address" defaultOpen={false}>
                    <FormField control={form.control} name="street" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formStreet")}</FormLabel>
                        <FormControl><Input data-testid="input-street" placeholder="Street name" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="building" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Building / No.</FormLabel>
                        <FormControl><Input data-testid="input-building" placeholder="Number" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="addressLine2" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Address Line 2</FormLabel>
                          <FormControl><Input data-testid="input-address-line2" placeholder="Apartment, suite, etc." {...field} value={field.value ?? ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </FullField>
                    <FormField control={form.control} name="postalCode" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formPostalCode")}</FormLabel>
                        <FormControl><Input data-testid="input-postal-code" placeholder="Postal code" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="city" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("customers.formCity")}</FormLabel>
                        <FormControl><Input data-testid="input-city" placeholder="City" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="country" render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t("customers.formCountry")}</FormLabel>
                          <FormControl><Input data-testid="input-country" placeholder="Country" {...field} value={field.value ?? ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </FullField>
                  </EditSection>

                  {/* Business */}
                  <EditSection title="Business &amp; Classification" defaultOpen={false}>
                    <FormField control={form.control} name="language" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Language</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value ?? ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-language">
                              <SelectValue placeholder="Preferred language" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="fr">French</SelectItem>
                            <SelectItem value="en">English</SelectItem>
                            <SelectItem value="ar">Arabic</SelectItem>
                            <SelectItem value="es">Spanish</SelectItem>
                            <SelectItem value="de">German</SelectItem>
                            <SelectItem value="it">Italian</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="source" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Source</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value ?? ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-source">
                              <SelectValue placeholder="How did they find you?" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="referral">Referral</SelectItem>
                            <SelectItem value="website">Website</SelectItem>
                            <SelectItem value="social">Social Media</SelectItem>
                            <SelectItem value="whatsapp">WhatsApp</SelectItem>
                            <SelectItem value="walk-in">Walk-in</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="category" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Category</FormLabel>
                        <FormControl><Input data-testid="input-category" placeholder="e.g. VIP, Regular" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="sector" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sector</FormLabel>
                        <FormControl><Input data-testid="input-sector" placeholder="e.g. Construction" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="vatNumber" render={({ field }) => (
                      <FormItem>
                        <FormLabel>VAT Number</FormLabel>
                        <FormControl><Input data-testid="input-vat-number" placeholder="VAT number" {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="registrationNumber" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Registration No.</FormLabel>
                        <FormControl><Input data-testid="input-registration-number" placeholder="Business reg." {...field} value={field.value ?? ""} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </EditSection>

                  {/* CRM Notes */}
                  <EditSection title="Internal Notes" defaultOpen={false}>
                    <FullField>
                      <FormField control={form.control} name="notes" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes</FormLabel>
                          <FormControl>
                            <Textarea
                              data-testid="input-notes"
                              placeholder="Any internal notes, preferences, or context..."
                              rows={4}
                              {...field}
                              value={field.value ?? ""}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </FullField>
                  </EditSection>

                </div>
              </div>

              <DialogFooter className="px-6 py-5 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSaving} data-testid="button-submit-edit">
                  {isSaving ? "Saving…" : "Update Profile"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm ──────────────────────────────────────────────────── */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete customer?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{displayName(customer)}</strong> and all associated data. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteCustomer()}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90"
              data-testid="button-confirm-delete"
            >
              {isDeleting ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
