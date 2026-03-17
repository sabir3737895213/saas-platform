import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { getToken } from "@/lib/auth";
import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { insertCustomerSchema, type Customer } from "@shared/schema";
import { z } from "zod";
import {
  Plus, Users, Search, Trash2, Pencil, Phone,
  Mail, MapPin, Building2, User2, Globe, ChevronDown, ChevronUp, ContactRound,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";

// ── Form schema ────────────────────────────────────────────────────────────────
const formSchema = insertCustomerSchema
  .omit({ tenantId: true })
  .extend({
    phone: z.string().min(1, "Phone number is required"),
  });
type FormValues = z.infer<typeof formSchema>;

const EMPTY_FORM: FormValues = {
  phone: "", name: "", customerType: "", companyName: "", contactPerson: "",
  salutation: "", email: "", emailSecondary: "", mobile: "", website: "",
  street: "", building: "", addressLine2: "", postalCode: "", city: "", country: "",
  language: "", category: "", sector: "", vatNumber: "", registrationNumber: "",
  notes: "", source: "",
};

const CUSTOMER_SOURCES = ["Website", "Referral", "Social Media", "WhatsApp", "Phone", "Event", "Other"];
const SALUTATIONS = ["M.", "Mme.", "Dr.", "Prof.", "Me.", "Mx."];

// ── Helpers ───────────────────────────────────────────────────────────────────
function getInitials(c: Customer) {
  const src = c.companyName ?? c.name ?? c.phone;
  return src.replace(/[^\w]/g, "").slice(0, 2).toUpperCase() || "?";
}

function displayName(c: Customer) {
  if (c.name) return c.name;
  if (c.companyName) return c.companyName;
  return c.phone;
}

// ── Section wrapper ────────────────────────────────────────────────────────────
function FormSection({ title, children, defaultOpen = true }: {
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

// ── Full-width field helper ────────────────────────────────────────────────────
function FullField({ children }: { children: React.ReactNode }) {
  return <div className="col-span-2">{children}</div>;
}

// ── Main page ─────────────────────────────────────────────────────────────────
type CustomerPage = { data: Customer[]; total: number; pages: number };

export default function Customers() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 25;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: result, isLoading } = useQuery<CustomerPage>({
    queryKey: ["/api/tenant/customers", { search: debouncedSearch, page, limit }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set("search", debouncedSearch);
      params.set("page", String(page));
      params.set("limit", String(limit));
      const token = getToken();
      const res = await fetch(`/api/tenant/customers?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to fetch customers");
      return res.json();
    },
  });

  const customers = result?.data ?? [];
  const total = result?.total ?? 0;
  const pages = result?.pages ?? 1;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY_FORM,
  });

  const openCreate = () => {
    setEditCustomer(null);
    form.reset(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditCustomer(c);
    form.reset({
      phone: c.phone, name: c.name ?? "", customerType: c.customerType ?? "",
      companyName: c.companyName ?? "", contactPerson: c.contactPerson ?? "",
      salutation: c.salutation ?? "", email: c.email ?? "",
      emailSecondary: c.emailSecondary ?? "", mobile: c.mobile ?? "",
      website: c.website ?? "", street: c.street ?? "", building: c.building ?? "",
      addressLine2: c.addressLine2 ?? "", postalCode: c.postalCode ?? "",
      city: c.city ?? "", country: c.country ?? "", language: c.language ?? "",
      category: c.category ?? "", sector: c.sector ?? "",
      vatNumber: c.vatNumber ?? "", registrationNumber: c.registrationNumber ?? "",
      notes: c.notes ?? "", source: c.source ?? "",
    });
    setDialogOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      const res = await apiRequest("POST", "/api/tenant/customers", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/stats"] });
      setDialogOpen(false);
      toast({ title: "Customer added" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormValues }) => {
      const res = await apiRequest("PATCH", `/api/tenant/customers/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      setDialogOpen(false);
      toast({ title: "Customer updated" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/tenant/customers/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/stats"] });
      setDeleteId(null);
      toast({ title: "Customer deleted" });
    },
  });

  const onSubmit = (data: FormValues) => {
    if (editCustomer) updateMutation.mutate({ id: editCustomer.id, data });
    else createMutation.mutate(data);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">{t("customers.title")}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {total} contact{total !== 1 ? "s" : ""} in your CRM
          </p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-customer">
          <Plus className="w-4 h-4 mr-2" /> {t("customers.add")}
        </Button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder={t("customers.search")}
          value={search}
          onChange={e => setSearch(e.target.value)}
          data-testid="input-search-customers"
        />
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-48" />)}
        </div>
      ) : !customers.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Users className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">{debouncedSearch ? t("common.noResults") : t("customers.empty")}</p>
          <p className="text-sm mb-6">{debouncedSearch ? "Try a different search" : "Add your first customer"}</p>
          {!debouncedSearch && (
            <Button onClick={openCreate} data-testid="button-add-customer-empty">
              <Plus className="w-4 h-4 mr-2" /> {t("customers.add")}
            </Button>
          )}
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {customers.map(c => (
            <Card
              key={c.id}
              className="hover-elevate border-border/60"
              data-testid={`card-customer-${c.id}`}
            >
              <CardContent className="p-4 space-y-3">
                {/* Avatar + Name */}
                <div className="flex items-start gap-3">
                  <Avatar className="w-10 h-10 flex-shrink-0">
                    <AvatarFallback className="font-semibold text-sm bg-primary/10 text-primary">
                      {getInitials(c)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-semibold text-sm truncate">{displayName(c)}</p>
                      {c.customerType && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0" data-testid={`badge-type-${c.id}`}>
                          {c.customerType === "company" ? (
                            <><Building2 className="w-2.5 h-2.5 mr-0.5" />Company</>
                          ) : (
                            <><User2 className="w-2.5 h-2.5 mr-0.5" />Individual</>
                          )}
                        </Badge>
                      )}
                    </div>
                    {c.companyName && c.name && (
                      <p className="text-[11px] text-muted-foreground truncate">{c.companyName}</p>
                    )}
                  </div>
                </div>

                {/* Key contact info */}
                <div className="space-y-1">
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span className="truncate">{c.phone}</span>
                  </p>
                  {c.email && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5" data-testid={`text-email-${c.id}`}>
                      <Mail className="w-3 h-3 shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </p>
                  )}
                  {(c.city || c.country) && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5" data-testid={`text-location-${c.id}`}>
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{[c.city, c.country].filter(Boolean).join(", ")}</span>
                    </p>
                  )}
                  {c.website && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="truncate">{c.website.replace(/^https?:\/\//, "")}</span>
                    </p>
                  )}
                </div>

                {/* Notes preview */}
                {c.notes && (
                  <p className="text-[11px] text-muted-foreground italic line-clamp-2 border-t border-border/40 pt-2">
                    {c.notes}
                  </p>
                )}

                {/* Added date */}
                {c.createdAt && (
                  <p className="text-[10px] text-muted-foreground">
                    Added {formatDistanceToNow(new Date(c.createdAt as unknown as string), { addSuffix: true })}
                  </p>
                )}

                {/* Actions */}
                <div className="flex gap-2 pt-1">
                  <Link to={`/customers/${c.id}`} className="flex-1">
                    <Button size="sm" variant="outline" className="w-full" data-testid={`button-view-${c.id}`}>
                      View Profile
                    </Button>
                  </Link>
                  <Button size="icon" variant="ghost" onClick={() => openEdit(c)} data-testid={`button-edit-customer-${c.id}`}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setDeleteId(c.id)} data-testid={`button-delete-customer-${c.id}`}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Pagination */}
        {total > 0 && (
          <div className="flex items-center justify-between gap-4 pt-2 flex-wrap">
            <p className="text-sm text-muted-foreground" data-testid="text-pagination-info">
              Showing {Math.min((page - 1) * limit + 1, total)}–{Math.min(page * limit, total)} of {total}
            </p>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline" size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  data-testid="button-prev-page"
                >
                  <ChevronLeft className="w-4 h-4 mr-1" /> Prev
                </Button>
                <span className="text-sm text-muted-foreground px-1">{page} / {pages}</span>
                <Button
                  variant="outline" size="sm"
                  onClick={() => setPage(p => Math.min(pages, p + 1))}
                  disabled={page >= pages}
                  data-testid="button-next-page"
                >
                  Next <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            )}
          </div>
        )}
        </>
      )}

      {/* Profile Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-3xl p-0 gap-0 flex flex-col max-h-[90vh]">
          <div className="flex items-start gap-4 px-6 pt-6 pb-5 border-b border-border bg-muted/20">
            <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <ContactRound className="w-5 h-5 text-primary" />
            </div>
            <div>
              <DialogTitle data-testid="text-dialog-title" className="text-lg font-semibold leading-tight">
                {editCustomer ? "Edit Customer Profile" : "New Customer Profile"}
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground mt-0.5">
                Fill in as much or as little as you know. Only phone number is required.
              </DialogDescription>
            </div>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto">
                <div className="px-6 py-5 space-y-5">

                  {/* ── Identity ─────────────────────────────────────── */}
                  <FormSection title="Identity">
                    {/* Type */}
                    <FullField>
                      <FormField control={form.control} name="customerType" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Type</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value ?? ""}>
                            <FormControl>
                              <SelectTrigger data-testid="select-customer-type">
                                <SelectValue placeholder="Individual or Company" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="individual">Individual</SelectItem>
                              <SelectItem value="company">Company</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )} />
                    </FullField>
                    {/* Salutation */}
                    <FormField control={form.control} name="salutation" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Salutation</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value ?? ""}>
                          <FormControl>
                            <SelectTrigger data-testid="select-salutation">
                              <SelectValue placeholder="—" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {SALUTATIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                    {/* Name */}
                    <FormField control={form.control} name="name" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Jean Dupont" data-testid="input-customer-name" {...field} value={field.value ?? ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    {/* Company */}
                    <FormField control={form.control} name="companyName" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Acme SA" data-testid="input-company-name" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    {/* Contact person */}
                    <FormField control={form.control} name="contactPerson" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contact Person</FormLabel>
                        <FormControl>
                          <Input placeholder="Marie Martin" data-testid="input-contact-person" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                  </FormSection>

                  {/* ── Contact ──────────────────────────────────────── */}
                  <FormSection title="Contact">
                    {/* Phone (required) */}
                    <FormField control={form.control} name="phone" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone <span className="text-destructive">*</span></FormLabel>
                        <FormControl>
                          <Input placeholder="+41 79 000 00 00" data-testid="input-customer-phone" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )} />
                    {/* Mobile */}
                    <FormField control={form.control} name="mobile" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mobile</FormLabel>
                        <FormControl>
                          <Input placeholder="+41 78 000 00 00" data-testid="input-mobile" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    {/* Email */}
                    <FormField control={form.control} name="email" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="jean@example.com" data-testid="input-email" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    {/* Email 2 */}
                    <FormField control={form.control} name="emailSecondary" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Secondary Email</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="billing@example.com" data-testid="input-email-secondary" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    {/* Website */}
                    <FullField>
                      <FormField control={form.control} name="website" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Website</FormLabel>
                          <FormControl>
                            <Input placeholder="https://example.com" data-testid="input-website" {...field} value={field.value ?? ""} />
                          </FormControl>
                        </FormItem>
                      )} />
                    </FullField>
                  </FormSection>

                  {/* ── Address ──────────────────────────────────────── */}
                  <FormSection title="Address" defaultOpen={false}>
                    <FormField control={form.control} name="street" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Street</FormLabel>
                        <FormControl>
                          <Input placeholder="Rue de la Paix" data-testid="input-street" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="building" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Building / No.</FormLabel>
                        <FormControl>
                          <Input placeholder="12B" data-testid="input-building" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="addressLine2" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Address Line 2</FormLabel>
                          <FormControl>
                            <Input placeholder="Floor 3, apt 42" data-testid="input-address-line2" {...field} value={field.value ?? ""} />
                          </FormControl>
                        </FormItem>
                      )} />
                    </FullField>
                    <FormField control={form.control} name="postalCode" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Postal Code</FormLabel>
                        <FormControl>
                          <Input placeholder="1201" data-testid="input-postal-code" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="city" render={({ field }) => (
                      <FormItem>
                        <FormLabel>City</FormLabel>
                        <FormControl>
                          <Input placeholder="Geneva" data-testid="input-city" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="country" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Country</FormLabel>
                          <FormControl>
                            <Input placeholder="Switzerland" data-testid="input-country" {...field} value={field.value ?? ""} />
                          </FormControl>
                        </FormItem>
                      )} />
                    </FullField>
                  </FormSection>

                  {/* ── Business ─────────────────────────────────────── */}
                  <FormSection title="Business" defaultOpen={false}>
                    <FormField control={form.control} name="language" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Language</FormLabel>
                        <FormControl>
                          <Input placeholder="French" data-testid="input-language" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="category" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Category</FormLabel>
                        <FormControl>
                          <Input placeholder="Retail" data-testid="input-category" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="sector" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Sector</FormLabel>
                        <FormControl>
                          <Input placeholder="Construction" data-testid="input-sector" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name="vatNumber" render={({ field }) => (
                      <FormItem>
                        <FormLabel>VAT Number</FormLabel>
                        <FormControl>
                          <Input placeholder="CHE-123.456.789" data-testid="input-vat-number" {...field} value={field.value ?? ""} />
                        </FormControl>
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="registrationNumber" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Registration Number</FormLabel>
                          <FormControl>
                            <Input placeholder="RC-12345" data-testid="input-registration-number" {...field} value={field.value ?? ""} />
                          </FormControl>
                        </FormItem>
                      )} />
                    </FullField>
                  </FormSection>

                  {/* ── CRM ──────────────────────────────────────────── */}
                  <FormSection title="Notes & CRM" defaultOpen={false}>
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
                            {CUSTOMER_SOURCES.map(s => <SelectItem key={s} value={s.toLowerCase()}>{s}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )} />
                    <FullField>
                      <FormField control={form.control} name="notes" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes / Remarks</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Internal notes about this customer…"
                              className="resize-none"
                              rows={3}
                              data-testid="textarea-notes"
                              {...field}
                              value={field.value ?? ""}
                            />
                          </FormControl>
                        </FormItem>
                      )} />
                    </FullField>
                  </FormSection>

                </div>
              </div>

              <DialogFooter className="px-6 py-5 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" disabled={isPending} data-testid="button-submit-customer">
                  {isPending ? t("common.loading") : editCustomer ? "Update Profile" : "Create Profile"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Customer?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the customer profile and all associated conversations.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              data-testid="button-confirm-delete"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
