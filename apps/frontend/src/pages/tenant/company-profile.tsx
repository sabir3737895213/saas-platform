import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/auth";
import { Building2, MapPin, Phone, Mail, FileText, Save, Loader2, CheckCircle, ImagePlus, Trash2, Image, QrCode } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const companySchema = z.object({
  companyName:    z.string().min(2, "Company name must be at least 2 characters"),
  companyAddress: z.string().optional().nullable(),
  companyPhone:   z.string().optional().nullable(),
  companyEmail:   z.string().email("Invalid email").optional().or(z.literal("")).nullable(),
  companyTaxId:   z.string().optional().nullable(),
});
type CompanyForm = z.infer<typeof companySchema>;

interface CompanyData extends CompanyForm {
  companyLogoUrl?: string | null;
  paymentQrUrl?: string | null;
}

export default function CompanyProfile() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrFileInputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  const { data, isLoading } = useQuery<CompanyData>({
    queryKey: ["/api/tenant/devis-settings/company-profile"],
  });

  const form = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    mode: "onChange",
    defaultValues: {
      companyName: "",
      companyAddress: "",
      companyPhone: "",
      companyEmail: "",
      companyTaxId: "",
    },
  });

  useEffect(() => {
    if (data) {
      form.reset({
        companyName:    data.companyName    ?? "",
        companyAddress: data.companyAddress ?? "",
        companyPhone:   data.companyPhone   ?? "",
        companyEmail:   data.companyEmail   ?? "",
        companyTaxId:   data.companyTaxId   ?? "",
      });
      setLogoPreview(data.companyLogoUrl ?? null);
      setQrPreview(data.paymentQrUrl ?? null);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: async (values: CompanyForm) => {
      const res = await apiRequest("PUT", "/api/tenant/devis-settings/company-profile", values);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
      toast({ title: "Company profile saved", description: "Your branding will appear on all generated PDFs." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const logoUploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await fetch("/api/tenant/devis-settings/company-logo", {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken() ?? ""}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw new Error(err.error ?? "Upload failed");
      }
      return res.json() as Promise<{ companyLogoUrl: string }>;
    },
    onSuccess: (data) => {
      setLogoPreview(data.companyLogoUrl);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
      toast({ title: "Logo uploaded", description: "Your logo will appear in all generated PDFs." });
    },
    onError: (e: any) => toast({ title: "Upload failed", description: e.message, variant: "destructive" }),
  });

  const logoRemoveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", "/api/tenant/devis-settings/company-logo");
      return res.json();
    },
    onSuccess: () => {
      setLogoPreview(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
      toast({ title: "Logo removed" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const qrUploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("qr", file);
      const res = await fetch("/api/tenant/devis-settings/payment-qr", {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken() ?? ""}` },
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Upload failed" }));
        throw new Error(err.error ?? "Upload failed");
      }
      return res.json() as Promise<{ paymentQrUrl: string }>;
    },
    onSuccess: (data) => {
      setQrPreview(data.paymentQrUrl);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
      toast({ title: "Payment QR uploaded", description: "It will appear on all generated invoice PDFs." });
    },
    onError: (e: any) => toast({ title: "Upload failed", description: e.message, variant: "destructive" }),
  });

  const qrRemoveMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("DELETE", "/api/tenant/devis-settings/payment-qr");
      return res.json();
    },
    onSuccess: () => {
      setQrPreview(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/devis-settings/company-profile"] });
      toast({ title: "Payment QR removed" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    logoUploadMutation.mutate(file);
    e.target.value = "";
  }

  function handleQrFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    qrUploadMutation.mutate(file);
    e.target.value = "";
  }

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Company Profile</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Legal company details printed on every PDF (devis and quotes). This is separate from your AI Agent identity configured in the AI Agent page.
        </p>
      </div>

      {/* ── Logo Card ─────────────────────────────────────────────────────── */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Image className="w-4 h-4 text-primary" /> Company Logo
          </CardTitle>
          <CardDescription className="text-xs">
            Upload your logo (PNG, JPG, or WebP — max 5 MB). Your original file is stored without any compression or quality loss.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="flex items-start gap-4">
              {/* Preview area */}
              <div
                className="flex-shrink-0 w-32 h-20 rounded-lg border border-dashed border-border flex items-center justify-center bg-muted/30 overflow-hidden"
                data-testid="logo-preview-area"
              >
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Company logo preview"
                    className="max-w-full max-h-full object-contain"
                    data-testid="img-company-logo"
                  />
                ) : (
                  <ImagePlus className="w-6 h-6 text-muted-foreground/50" />
                )}
              </div>

              {/* Controls */}
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                  data-testid="input-logo-file"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={logoUploadMutation.isPending}
                  data-testid="button-upload-logo"
                >
                  {logoUploadMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4 mr-2" />
                  )}
                  {logoPreview ? "Replace Logo" : "Upload Logo"}
                </Button>
                {logoPreview && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => logoRemoveMutation.mutate()}
                    disabled={logoRemoveMutation.isPending}
                    className="text-destructive hover:text-destructive"
                    data-testid="button-remove-logo"
                  >
                    {logoRemoveMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4 mr-2" />
                    )}
                    Remove Logo
                  </Button>
                )}
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Accepted: PNG, JPG, WebP — max 5 MB.<br />
                  Your file is stored as-is — no compression, no quality loss.<br />
                  Best results: transparent PNG, landscape orientation.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Payment QR / Bank Slip Card ───────────────────────────────────── */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <QrCode className="w-4 h-4 text-teal-600" /> Payment QR / Bank Slip
          </CardTitle>
          <CardDescription className="text-xs">
            Upload a payment QR code or Swiss bank slip image (PNG, JPG, or WebP — max 8 MB). It will appear at the bottom of every generated invoice (facture) PDF.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="flex items-start gap-4">
              <div
                className="flex-shrink-0 w-32 h-20 rounded-lg border border-dashed border-border flex items-center justify-center bg-muted/30 overflow-hidden"
                data-testid="qr-preview-area"
              >
                {qrPreview ? (
                  <img
                    src={qrPreview}
                    alt="Payment QR preview"
                    className="max-w-full max-h-full object-contain"
                    data-testid="img-payment-qr"
                  />
                ) : (
                  <QrCode className="w-6 h-6 text-muted-foreground/50" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={qrFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleQrFileChange}
                  data-testid="input-qr-file"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => qrFileInputRef.current?.click()}
                  disabled={qrUploadMutation.isPending}
                  data-testid="button-upload-qr"
                >
                  {qrUploadMutation.isPending ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <QrCode className="w-4 h-4 mr-2" />
                  )}
                  {qrPreview ? "Replace QR Image" : "Upload QR Image"}
                </Button>
                {qrPreview && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => qrRemoveMutation.mutate()}
                    disabled={qrRemoveMutation.isPending}
                    className="text-destructive hover:text-destructive"
                    data-testid="button-remove-qr"
                  >
                    {qrRemoveMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4 mr-2" />
                    )}
                    Remove QR Image
                  </Button>
                )}
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Accepted: PNG, JPG, WebP — max 8 MB.<br />
                  Only appears on facture PDFs, not on devis estimates.<br />
                  Square format recommended for QR codes.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Company Details Card ──────────────────────────────────────────── */}
      <Card className="rounded-xl border-border/60">
        <CardHeader className="pb-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Building2 className="w-4 h-4 text-primary" /> Company Details
          </CardTitle>
          <CardDescription className="text-xs">
            These details appear in the header of every generated PDF. They do not affect your AI Agent or WhatsApp profile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : (
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit((d) => saveMutation.mutate(d))}
                className="space-y-4"
              >
                <FormField
                  control={form.control}
                  name="companyName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Company Name *</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Building2 className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder="Acme Construction SA"
                            className="pl-9"
                            data-testid="input-company-name"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyAddress"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Address</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <MapPin className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder="12 Rue de la Paix, 75001 Paris, France"
                            className="pl-9"
                            data-testid="input-company-address"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyPhone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Phone</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Phone className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder="+33 1 23 45 67 89"
                            className="pl-9"
                            data-testid="input-company-phone"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyEmail"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Email</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder="contact@acme.com"
                            className="pl-9"
                            data-testid="input-company-email"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="companyTaxId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-medium">Tax ID / VAT Number</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <FileText className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder="FR 12 345678901"
                            className="pl-9"
                            data-testid="input-company-tax-id"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="pt-2 flex items-center gap-3">
                  <Button
                    type="submit"
                    disabled={saveMutation.isPending || !form.formState.isValid}
                    data-testid="button-save-company-profile"
                  >
                    {saveMutation.isPending ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    Save Company Profile
                  </Button>
                  {saveMutation.isSuccess && (
                    <span className="text-xs text-green-600 flex items-center gap-1">
                      <CheckCircle className="w-3 h-3" /> Saved
                    </span>
                  )}
                </div>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-xl border-border/60 bg-muted/30">
        <CardContent className="pt-5 pb-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Where this appears:</strong> The company logo, name, address, phone,
            email, and tax ID are printed in the top-left corner of every PDF header — on both the Devis (estimate)
            PDFs and the Quote PDFs you download from the dashboard. Keeping this up to date ensures your documents
            look professional and comply with local invoicing requirements.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
