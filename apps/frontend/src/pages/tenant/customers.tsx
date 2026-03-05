import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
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
import { Plus, Users, Search, Trash2, Pencil, Phone, MessageSquare } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";

const formSchema = z.object({
  phone: z.string().min(1, "Phone number is required"),
  name: z.string().optional(),
});

function getInitials(name: string | null | undefined, phone: string) {
  const src = name ?? phone;
  return src.replace(/[^\w]/g, "").slice(0, 2).toUpperCase() || "?";
}

export default function Customers() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: customers, isLoading } = useQuery<Customer[]>({ queryKey: ["/api/tenant/customers"] });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { phone: "", name: "" },
  });

  const openCreate = () => {
    setEditCustomer(null);
    form.reset({ phone: "", name: "" });
    setDialogOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditCustomer(c);
    form.reset({ phone: c.phone, name: c.name ?? "" });
    setDialogOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof formSchema>) => {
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
    mutationFn: async ({ id, data }: { id: string; data: z.infer<typeof formSchema> }) => {
      const res = await apiRequest("PATCH", `/api/tenant/customers/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/customers"] });
      setDialogOpen(false);
      toast({ title: "Customer updated" });
    },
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

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    if (editCustomer) updateMutation.mutate({ id: editCustomer.id, data });
    else createMutation.mutate(data);
  };

  const filtered = (customers ?? []).filter(c => {
    const q = search.toLowerCase();
    return (c.name ?? "").toLowerCase().includes(q) || c.phone.includes(q);
  });

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Customers</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {customers?.length ?? 0} customer{customers?.length !== 1 ? "s" : ""} in your database
          </p>
        </div>
        <Button onClick={openCreate} data-testid="button-add-customer">
          <Plus className="w-4 h-4 mr-2" /> Add Customer
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search by name or phone…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          data-testid="input-search-customers"
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} className="h-36" />)}
        </div>
      ) : !filtered.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Users className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">{search ? "No results" : "No customers yet"}</p>
          <p className="text-sm mb-6">{search ? "Try a different search" : "Add your first customer"}</p>
          {!search && (
            <Button onClick={openCreate} data-testid="button-add-customer-empty">
              <Plus className="w-4 h-4 mr-2" /> Add Customer
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(c => (
            <Card key={c.id} className="hover-elevate" data-testid={`card-customer-${c.id}`}>
              <CardContent className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <Avatar className="w-10 h-10 flex-shrink-0">
                    <AvatarFallback className="font-semibold text-sm bg-primary/10 text-primary">
                      {getInitials(c.name, c.phone)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{c.name ?? "Unknown"}</p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {c.phone}
                    </p>
                  </div>
                </div>
                {c.createdAt && (
                  <p className="text-xs text-muted-foreground mb-3">
                    Added {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
                  </p>
                )}
                <div className="flex gap-2">
                  <Link to={`/conversations?customerId=${c.id}`} className="flex-1">
                    <Button size="sm" variant="outline" className="w-full" data-testid={`button-message-${c.id}`}>
                      <MessageSquare className="w-3 h-3 mr-1" /> Chat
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
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editCustomer ? "Edit Customer" : "Add Customer"}</DialogTitle>
            <DialogDescription>Customers are identified by their phone number on WhatsApp.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <Input placeholder="+1 555 000 0000" data-testid="input-customer-phone" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Name (optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" data-testid="input-customer-name" {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-submit-customer">
                  {editCustomer ? "Update" : "Add Customer"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Customer?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the customer and all associated conversations.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
