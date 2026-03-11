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
import { useEffect } from "react";
import { Building2, MapPin, Phone, Mail, FileText, Save, Loader2, CheckCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const companySchema = z.object({
  companyName:    z.string().min(2, "Company name must be at least 2 characters"),
  companyAddress: z.string().optional().nullable(),
  companyPhone:   z.string().optional().nullable(),
  companyEmail:   z.string().email("Invalid email").optional().or(z.literal("")).nullable(),
  companyTaxId:   z.string().optional().nullable(),
});
type CompanyForm = z.infer<typeof companySchema>;

export default function CompanyProfile() {
  const { toast } = useToast();

  const { data, isLoading } = useQuery<CompanyForm>({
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

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Company Profile</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Legal company details printed on every PDF (devis and quotes). This is separate from your AI Agent identity configured in the AI Agent page.
        </p>
      </div>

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
            <strong className="text-foreground">Where this appears:</strong> The company name, address, phone,
            email, and tax ID are printed in the top-right corner of every PDF header — on both the Devis (estimate)
            PDFs and the Quote PDFs you download from the dashboard. Keeping this up to date ensures your documents
            look professional and comply with local invoicing requirements.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
