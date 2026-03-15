import { useRef, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { getToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Image, Upload, Trash2, Pencil, FileVideo, FileText, ImageOff } from "lucide-react";

interface MediaItem {
  id: string;
  tenantId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  alt: string | null;
  title: string | null;
  description: string | null;
  createdAt: string;
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,application/pdf";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function displayLabel(item: MediaItem) {
  return item.title || item.alt || item.originalName;
}

function MediaThumb({ item }: { item: MediaItem }) {
  const isImage = item.mimeType.startsWith("image/");
  const isVideo = item.mimeType.startsWith("video/");

  if (isImage) {
    return (
      <img
        src={item.url}
        alt={displayLabel(item)}
        className="w-full h-full object-cover"
        loading="lazy"
        data-testid={`media-thumb-${item.id}`}
      />
    );
  }
  if (isVideo) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-muted">
        <FileVideo className="w-8 h-8 text-muted-foreground" />
        <span className="text-[10px] text-muted-foreground">Video</span>
      </div>
    );
  }
  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-1 bg-muted">
      <FileText className="w-8 h-8 text-muted-foreground" />
      <span className="text-[10px] text-muted-foreground">PDF</span>
    </div>
  );
}

function EditDialog({
  item,
  open,
  onClose,
}: {
  item: MediaItem;
  open: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [title, setTitle] = useState(item.title ?? "");
  const [description, setDescription] = useState(item.description ?? "");

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/tenant/media/${item.id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${getToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title, description }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Save failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/media"] });
      toast({ description: "Media metadata saved." });
      onClose();
    },
    onError: (e: any) =>
      toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Media Info</DialogTitle>
        </DialogHeader>

        <div className="flex gap-3 items-start">
          {item.mimeType.startsWith("image/") && (
            <img
              src={item.url}
              alt={displayLabel(item)}
              className="w-20 h-20 rounded-lg object-cover flex-shrink-0 border border-border"
            />
          )}
          <p className="text-xs text-muted-foreground break-all pt-1">{item.originalName}</p>
        </div>

        <div className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="media-title">Title</Label>
            <Input
              id="media-title"
              data-testid="input-media-title"
              placeholder="e.g. Bathroom renovation — Geneva 2024"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">
              Used as the primary label for AI context.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="media-description">Description</Label>
            <Textarea
              id="media-description"
              data-testid="input-media-description"
              placeholder="e.g. Complete tile replacement, Carrara marble, heated floor install"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="resize-none"
            />
            <p className="text-[11px] text-muted-foreground">
              Helps the AI explain what the image shows and when to reference it.
            </p>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={onClose} data-testid="button-cancel-edit-media">
            Cancel
          </Button>
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={updateMutation.isPending}
            data-testid="button-save-media-meta"
          >
            {updateMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Media() {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);

  const { data: items = [], isLoading } = useQuery<MediaItem[]>({
    queryKey: ["/api/tenant/media"],
    staleTime: 0,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/tenant/media/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Delete failed");
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/media"] });
      toast({ description: "Media item deleted." });
    },
    onError: (e: any) =>
      toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    let successCount = 0;
    let failCount = 0;
    for (const file of Array.from(files)) {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await fetch("/api/tenant/media/upload", {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}` },
          body: form,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error ?? "Upload failed");
        }
        successCount++;
      } catch {
        failCount++;
      }
    }
    setUploading(false);
    queryClient.invalidateQueries({ queryKey: ["/api/tenant/media"] });
    if (successCount > 0)
      toast({ description: `${successCount} file${successCount > 1 ? "s" : ""} uploaded.` });
    if (failCount > 0)
      toast({
        title: "Some uploads failed",
        description: `${failCount} file${failCount > 1 ? "s" : ""} could not be uploaded.`,
        variant: "destructive",
      });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Image className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Media Library</h1>
            <p className="text-sm text-muted-foreground">
              Service gallery, portfolio images, and visual assets
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <Badge
              variant="secondary"
              className="text-xs"
              data-testid="media-count-badge"
            >
              {items.length} item{items.length !== 1 ? "s" : ""}
            </Badge>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            data-testid="input-media-file"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            data-testid="button-upload-media"
            size="sm"
          >
            <Upload className="w-4 h-4 mr-2" />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </div>

      {/* Hint */}
      <p className="text-xs text-muted-foreground -mt-2">
        Accepted: JPEG, PNG, WebP, GIF, MP4, PDF&nbsp;·&nbsp;Max 20 MB per file&nbsp;·&nbsp;
        Add a title + description so your AI Agent understands each image
      </p>

      {/* Grid / empty / loading */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div
          className="flex flex-col items-center justify-center py-20 border-2 border-dashed border-border rounded-2xl text-center cursor-pointer hover:border-primary/40 transition-colors"
          onClick={() => fileInputRef.current?.click()}
          data-testid="media-empty-state"
        >
          <ImageOff className="w-12 h-12 text-muted-foreground mb-4" />
          <p className="font-semibold text-base">No media yet</p>
          <p className="text-sm text-muted-foreground mt-1 max-w-xs">
            Upload your service photos, before/after shots, or portfolio images.
            Add titles and descriptions so your AI Agent can reference them.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-5"
            data-testid="button-upload-media-empty"
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload files
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="group relative aspect-square rounded-xl overflow-hidden border border-border bg-muted"
              data-testid={`media-item-${item.id}`}
            >
              <MediaThumb item={item} />

              {/* Info overlay */}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2 pointer-events-none">
                <div />
                <div className="space-y-0.5">
                  <p className="text-white text-[11px] font-medium truncate leading-tight">
                    {displayLabel(item)}
                  </p>
                  {item.description && (
                    <p className="text-white/70 text-[10px] line-clamp-2 leading-tight">
                      {item.description}
                    </p>
                  )}
                  <p className="text-white/50 text-[10px]">{formatBytes(item.size)}</p>
                </div>
              </div>

              {/* Action buttons — top-right, visible on hover */}
              <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                {/* Edit button */}
                <button
                  className="w-6 h-6 rounded-md bg-black/60 text-white flex items-center justify-center hover:bg-primary"
                  onClick={() => setEditingItem(item)}
                  data-testid={`edit-media-${item.id}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>

                {/* Delete button */}
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button
                      className="w-6 h-6 rounded-md bg-black/60 text-white flex items-center justify-center hover:bg-destructive"
                      data-testid={`delete-media-${item.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete media item?</AlertDialogTitle>
                      <AlertDialogDescription>
                        &ldquo;{displayLabel(item)}&rdquo; will be permanently removed from your
                        library and disk storage.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => deleteMutation.mutate(item.id)}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        data-testid={`confirm-delete-media-${item.id}`}
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>

              {/* Metadata indicator dot — visible when title or description is set */}
              {(item.title || item.description) && (
                <div
                  className="absolute bottom-1.5 left-1.5 w-2 h-2 rounded-full bg-primary opacity-80"
                  title="Metadata set"
                  data-testid={`media-meta-dot-${item.id}`}
                />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Edit metadata dialog */}
      {editingItem && (
        <EditDialog
          item={editingItem}
          open={!!editingItem}
          onClose={() => setEditingItem(null)}
        />
      )}
    </div>
  );
}
