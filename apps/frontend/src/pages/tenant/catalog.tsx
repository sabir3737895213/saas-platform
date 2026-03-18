import { useTranslation } from "react-i18next";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState, useRef } from "react";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { type Product } from "@shared/schema";
import { z } from "zod";
import { Plus, Package, Pencil, Trash2, Search, ImagePlus, X, Loader2, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { getToken } from "@/lib/auth";

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  price: z.coerce.number().min(0, "Price must be positive"),
  description: z.string().optional(),
  sku: z.string().optional(),
  category: z.string().optional(),
  status: z.enum(["active", "archived"]).default("active"),
  imageUrl: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;
type StatusFilter = "all" | "active" | "archived";

export default function Products() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: products, isLoading } = useQuery<Product[]>({ queryKey: ["/api/tenant/products"] });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", price: 0, description: "", sku: "", category: "", status: "active", imageUrl: "" },
  });

  const currentImageUrl = form.watch("imageUrl");

  const openCreate = () => {
    setEditProduct(null);
    form.reset({ name: "", price: 0, description: "", sku: "", category: "", status: "active", imageUrl: "" });
    setDialogOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditProduct(p);
    form.reset({
      name: p.name,
      price: p.price,
      description: p.description ?? "",
      sku: p.sku ?? "",
      category: p.category ?? "",
      status: (p.status === "archived" ? "archived" : "active") as "active" | "archived",
      imageUrl: p.imageUrl ?? "",
    });
    setDialogOpen(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await fetch("/api/tenant/products/upload-image", {
        method: "POST",
        credentials: "include",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw new Error(err.error ?? err.message ?? "Upload failed");
      }
      const { url } = await res.json();
      form.setValue("imageUrl", url, { shouldDirty: true });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      const res = await apiRequest("POST", "/api/tenant/products", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/products"] });
      setDialogOpen(false);
      toast({ title: "Product added" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormValues }) => {
      const res = await apiRequest("PATCH", `/api/tenant/products/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/products"] });
      setDialogOpen(false);
      toast({ title: "Product updated" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/tenant/products/${id}`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/products"] });
      setDeleteId(null);
      toast({ title: "Product deleted" });
    },
  });

  const onSubmit = (data: FormValues) => {
    const payload = {
      ...data,
      imageUrl: data.imageUrl || null,
      sku: data.sku || null,
      category: data.category || null,
    };
    if (editProduct) updateMutation.mutate({ id: editProduct.id, data: payload as FormValues });
    else createMutation.mutate(payload as FormValues);
  };

  const filtered = (products ?? []).filter(p => {
    const q = search.toLowerCase();
    const matchesSearch = !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku ?? "").toLowerCase().includes(q) ||
      (p.category ?? "").toLowerCase().includes(q);
    const matchesStatus = statusFilter === "all" || (p.status ?? "active") === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filterBtnClass = (f: StatusFilter) =>
    `px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${
      statusFilter === f
        ? "bg-primary text-primary-foreground"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Manage your catalog — the AI uses this to answer customer inquiries
          </p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-product">
          <Plus className="w-4 h-4 mr-2" /> Add Product
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-56" />)}
        </div>
      ) : !products?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Package className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">No products yet</p>
          <p className="text-sm">Use the "Add Product" button above to add your first product or service.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, SKU or category…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
                data-testid="input-search-products"
              />
            </div>
            <div className="flex items-center gap-1 border border-border/60 rounded-lg p-1">
              {(["all", "active", "archived"] as StatusFilter[]).map(f => (
                <button key={f} onClick={() => setStatusFilter(f)} className={filterBtnClass(f)} data-testid={`filter-status-${f}`}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <Search className="w-8 h-8 mb-3 opacity-30" />
              <p className="text-sm">No products match your search.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map(p => (
                <Card key={p.id} className="hover-elevate flex flex-col overflow-hidden" data-testid={`card-product-${p.id}`}>
                  <div className="w-full h-44 bg-muted/40 flex items-center justify-center overflow-hidden">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                        onError={e => {
                          const el = e.currentTarget as HTMLImageElement;
                          el.style.display = "none";
                          (el.nextElementSibling as HTMLElement | null)?.classList.remove("hidden");
                        }}
                        data-testid={`img-product-${p.id}`}
                      />
                    ) : null}
                    <div className={`flex flex-col items-center gap-1 text-muted-foreground/40 ${p.imageUrl ? "hidden" : ""}`}>
                      <Package className="w-8 h-8" />
                    </div>
                  </div>

                  <CardContent className="p-5 flex-1">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="font-semibold text-base leading-tight">{p.name}</p>
                      <Badge
                        variant="outline"
                        className={`flex-shrink-0 text-xs font-semibold ${
                          (p.status ?? "active") === "archived"
                            ? "text-muted-foreground border-border/50"
                            : "text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
                        }`}
                        data-testid={`badge-status-${p.id}`}
                      >
                        {(p.status ?? "active") === "archived" ? "Archived" : "Active"}
                      </Badge>
                    </div>
                    <p className="text-base font-semibold text-foreground mb-2">{p.price.toFixed(2)}</p>
                    {p.description && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-2">{p.description}</p>
                    )}
                    {(p.category || p.sku) && (
                      <div className="flex flex-wrap gap-1.5 mt-1">
                        {p.category && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground" data-testid={`text-category-${p.id}`}>
                            {p.category}
                          </span>
                        )}
                        {p.sku && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground font-mono" data-testid={`text-sku-${p.id}`}>
                            {p.sku}
                          </span>
                        )}
                      </div>
                    )}
                  </CardContent>
                  <CardFooter className="px-5 pb-4 pt-0 flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(p)} data-testid={`button-edit-product-${p.id}`}>
                      <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteId(p.id)} data-testid={`button-delete-product-${p.id}`}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Add / Edit Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editProduct ? "Edit Product" : "Add Product"}</DialogTitle>
            <DialogDescription>
              The AI will reference your catalog when answering customer questions about pricing and availability.
            </DialogDescription>
          </DialogHeader>

          {/* ── Image upload area ─────────────────────────────────────────────── */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
            data-testid="input-product-image-file"
          />

          <div className="relative w-full h-48 rounded-lg border border-border/60 bg-muted/30 overflow-hidden flex items-center justify-center">
            {uploading ? (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Loader2 className="w-8 h-8 animate-spin" />
                <span className="text-xs">Uploading…</span>
              </div>
            ) : currentImageUrl ? (
              <>
                <img
                  src={currentImageUrl}
                  alt="Product preview"
                  className="w-full h-full object-cover"
                  onError={e => { (e.currentTarget as HTMLImageElement).src = ""; }}
                  data-testid="img-product-preview"
                />
                <div className="absolute inset-0 bg-black/0 hover:bg-black/30 transition-colors flex items-center justify-center gap-2 opacity-0 hover:opacity-100">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="button-replace-image"
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Replace
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => form.setValue("imageUrl", "", { shouldDirty: true })}
                    data-testid="button-remove-image"
                  >
                    <X className="w-3.5 h-3.5 mr-1.5" /> Remove
                  </Button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center gap-2 text-muted-foreground hover:text-foreground transition-colors p-6 w-full h-full justify-center"
                data-testid="button-upload-product-image"
              >
                <ImagePlus className="w-9 h-9" />
                <span className="text-sm font-medium">Click to upload product image</span>
                <span className="text-xs opacity-70">PNG, JPG, WEBP up to 5 MB</span>
              </button>
            )}
          </div>

          {/* ── Form fields ───────────────────────────────────────────────────── */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Product / Service Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Starter Package" data-testid="input-product-name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="price" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("products.price")}</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" placeholder="0.00" data-testid="input-product-price" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="status" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("products.status")}</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-product-status">
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">{t("products.active")}</SelectItem>
                        <SelectItem value="archived">{t("products.archived")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <FormField control={form.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category <span className="text-muted-foreground text-xs">(optional)</span></FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Services" data-testid="input-product-category" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="sku" render={({ field }) => (
                  <FormItem>
                    <FormLabel>SKU <span className="text-muted-foreground text-xs">(optional)</span></FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. PKG-001" data-testid="input-product-sku" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description <span className="text-muted-foreground text-xs">(optional)</span></FormLabel>
                  <FormControl>
                    <Textarea placeholder="Describe what's included…" rows={3} data-testid="input-product-description" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>{t("common.cancel")}</Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending || uploading} data-testid="button-submit-product">
                  {editProduct ? "Update Product" : "Add Product"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirm ───────────────────────────────────────────────────── */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product?</AlertDialogTitle>
            <AlertDialogDescription>This product will be permanently removed from your catalog.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
