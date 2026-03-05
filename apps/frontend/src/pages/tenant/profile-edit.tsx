import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { type BusinessProfile, type Tenant } from "@shared/schema";
import { Save, User, Bot, Briefcase } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const profileSchema = z.object({
  profession: z.string().min(1, "Profession is required"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  offers: z.string().optional(),
  faq: z.string().optional(),
  guidelines: z.string().optional(),
});

const tenantSchema = z.object({
  name: z.string().min(1, "Business name is required"),
  email: z.string().email("Invalid email address"),
});

export default function Profile() {
  const { toast } = useToast();

  const { data: profile, isLoading: profileLoading } = useQuery<BusinessProfile | null>({ queryKey: ["/api/tenant/profile"] });
  const { data: tenant, isLoading: tenantLoading } = useQuery<Tenant>({ queryKey: ["/api/tenant"] });

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { profession: "", description: "", offers: "", faq: "", guidelines: "" },
    values: profile ? {
      profession: profile.profession ?? "",
      description: profile.description ?? "",
      offers: profile.offers ?? "",
      faq: profile.faq ?? "",
      guidelines: profile.guidelines ?? "",
    } : undefined,
  });

  const tenantForm = useForm<z.infer<typeof tenantSchema>>({
    resolver: zodResolver(tenantSchema),
    defaultValues: { name: "", email: "" },
    values: tenant ? { name: tenant.name, email: tenant.email } : undefined,
  });

  const profileMutation = useMutation({
    mutationFn: async (data: z.infer<typeof profileSchema>) => {
      const res = await apiRequest("PUT", "/api/tenant/profile", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/profile"] });
      toast({ title: "Business profile saved" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const tenantMutation = useMutation({
    mutationFn: async (data: z.infer<typeof tenantSchema>) => {
      const res = await apiRequest("PATCH", "/api/tenant", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant"] });
      toast({ title: "Account settings saved" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">Business Profile</h1>
        <p className="text-muted-foreground text-sm mt-1">
          This information is used by the AI to answer customer questions intelligently
        </p>
      </div>

      {/* Account Info */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Briefcase className="w-4 h-4" /> Account Settings
          </CardTitle>
          <CardDescription>Basic information about your account</CardDescription>
        </CardHeader>
        <CardContent>
          {tenantLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Form {...tenantForm}>
              <form onSubmit={tenantForm.handleSubmit(d => tenantMutation.mutate(d))} className="space-y-4">
                <FormField control={tenantForm.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Acme Solutions" data-testid="input-tenant-name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={tenantForm.control} name="email" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="email@company.com" data-testid="input-tenant-email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button type="submit" size="sm" disabled={tenantMutation.isPending} data-testid="button-save-tenant">
                  <Save className="w-3.5 h-3.5 mr-1.5" /> Save Account
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      {/* AI Profile */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <Bot className="w-4 h-4" /> AI Assistant Profile
          </CardTitle>
          <CardDescription>Configure what your AI bot knows about your business</CardDescription>
        </CardHeader>
        <CardContent>
          {profileLoading ? (
            <div className="space-y-4">
              {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20 w-full" />)}
            </div>
          ) : (
            <Form {...profileForm}>
              <form onSubmit={profileForm.handleSubmit(d => profileMutation.mutate(d))} className="space-y-4">
                <FormField control={profileForm.control} name="profession" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Profession / Industry</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Business Consulting & Software Solutions" data-testid="input-profession" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={profileForm.control} name="description" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Business Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe what your business does…" rows={4} data-testid="input-description" {...field} />
                    </FormControl>
                    <FormDescription className="text-xs">The AI will use this to introduce and explain your business to customers.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={profileForm.control} name="offers" render={({ field }) => (
                  <FormItem>
                    <FormLabel>What You Offer (optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Free consultation, custom software, 24/7 support…" rows={3} data-testid="input-offers" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormDescription className="text-xs">List your main services, features, or value propositions.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={profileForm.control} name="faq" render={({ field }) => (
                  <FormItem>
                    <FormLabel>FAQ (optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Q: What are your hours? A: Mon–Fri 9am–6pm…" rows={4} data-testid="input-faq" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormDescription className="text-xs">Frequently asked questions the AI should know how to answer.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={profileForm.control} name="guidelines" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bot Behavior Guidelines (optional)</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Always be polite. Never share pricing without consulting sales…" rows={3} data-testid="input-guidelines" {...field} value={field.value ?? ""} />
                    </FormControl>
                    <FormDescription className="text-xs">Specific instructions for how the bot should behave.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )} />
                <Button type="submit" disabled={profileMutation.isPending} data-testid="button-save-profile">
                  <Save className="w-4 h-4 mr-2" /> Save Profile
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
