import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Textarea } from "@/components/ui/textarea";
import { insertTemplateSchema, type Template } from "@shared/schema";
import { z } from "zod";
import { Plus, FileText, Trash2, Pencil, Copy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const categories = ["general", "marketing", "support", "notification", "reminder", "welcome"];

const categoryColor: Record<string, string> = {
  general: "secondary",
  marketing: "default",
  support: "outline",
  notification: "secondary",
  reminder: "secondary",
  welcome: "default",
};

const formSchema = insertTemplateSchema.extend({
  name: z.string().min(1, "Name is required"),
  content: z.string().min(1, "Content is required"),
});

function extractVariables(content: string): string[] {
  const matches = content.match(/\{\{(\w+)\}\}/g) ?? [];
  return [...new Set(matches.map(m => m.slice(2, -2)))];
}

export default function Templates() {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTemplate, setEditTemplate] = useState<Template | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [preview, setPreview] = useState("");

  const { data: templates, isLoading } = useQuery<Template[]>({ queryKey: ["/api/templates"] });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", content: "", category: "general", variables: [] },
  });

  const openCreate = () => {
    setEditTemplate(null);
    form.reset({ name: "", content: "", category: "general", variables: [] });
    setPreview("");
    setDialogOpen(true);
  };

  const openEdit = (t: Template) => {
    setEditTemplate(t);
    form.reset({ name: t.name, content: t.content, category: t.category, variables: t.variables ?? [] });
    setPreview(t.content);
    setDialogOpen(true);
  };

  const createMutation = useMutation({
    mutationFn: (data: z.infer<typeof formSchema>) => apiRequest("POST", "/api/templates", {
      ...data, variables: extractVariables(data.content),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      setDialogOpen(false);
      toast({ title: "Template created" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: z.infer<typeof formSchema> }) =>
      apiRequest("PATCH", `/api/templates/${id}`, { ...data, variables: extractVariables(data.content) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      setDialogOpen(false);
      toast({ title: "Template updated" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/templates/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
      setDeleteId(null);
      toast({ title: "Template deleted" });
    },
  });

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    if (editTemplate) updateMutation.mutate({ id: editTemplate.id, data });
    else createMutation.mutate(data);
  };

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Templates</h1>
          <p className="text-muted-foreground text-sm mt-1">Reusable message templates for campaigns</p>
        </div>
        <Button onClick={openCreate} data-testid="button-create-template">
          <Plus className="w-4 h-4 mr-2" /> New Template
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-48" />)}
        </div>
      ) : !templates?.length ? (
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <FileText className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-lg font-medium mb-1">No templates yet</p>
          <p className="text-sm mb-6">Create reusable message templates</p>
          <Button onClick={openCreate} data-testid="button-create-template-empty">
            <Plus className="w-4 h-4 mr-2" /> New Template
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map(t => (
            <Card key={t.id} className="hover-elevate flex flex-col" data-testid={`card-template-${t.id}`}>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <div className="flex-1 min-w-0">
                  <CardTitle className="text-sm font-semibold truncate">{t.name}</CardTitle>
                  <Badge variant={(categoryColor[t.category] as any) ?? "secondary"} className="mt-1 text-xs capitalize">
                    {t.category}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col flex-1 gap-3">
                <p className="text-sm text-muted-foreground line-clamp-4 flex-1 whitespace-pre-line">{t.content}</p>
                {(t.variables?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {t.variables?.map(v => (
                      <Badge key={v} variant="outline" className="text-xs font-mono">{`{{${v}}}`}</Badge>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => openEdit(t)} className="flex-1" data-testid={`button-edit-template-${t.id}`}>
                    <Pencil className="w-3 h-3 mr-1" /> Edit
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => {
                    navigator.clipboard.writeText(t.content);
                    toast({ title: "Copied!" });
                  }} data-testid={`button-copy-template-${t.id}`}>
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => setDeleteId(t.id)} data-testid={`button-delete-template-${t.id}`}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editTemplate ? "Edit Template" : "New Template"}</DialogTitle>
            <DialogDescription>Use {"{{variable}}"} syntax for dynamic content.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Template Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Welcome Message" data-testid="input-template-name" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="category" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger data-testid="select-template-category">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories.map(c => (
                          <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>
              <FormField control={form.control} name="content" render={({ field }) => (
                <FormItem>
                  <FormLabel>Message Content</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Hello {{name}}, welcome to our service!"
                      rows={6}
                      data-testid="input-template-content"
                      {...field}
                      onChange={e => { field.onChange(e); setPreview(e.target.value); }}
                    />
                  </FormControl>
                  <FormMessage />
                  {preview && extractVariables(preview).length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      <span className="text-xs text-muted-foreground">Variables:</span>
                      {extractVariables(preview).map(v => (
                        <Badge key={v} variant="outline" className="text-xs font-mono">{`{{${v}}}`}</Badge>
                      ))}
                    </div>
                  )}
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-submit-template">
                  {editTemplate ? "Update" : "Create Template"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Template?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete this template.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} data-testid="button-confirm-delete-template">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
