import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Image, Upload, Grid3X3, List, FileImage, FileVideo, File, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

const MEDIA_ITEMS = [
  { id: 1, name: "product-hero.jpg",   type: "image", size: "2.4 MB", date: "2d ago" },
  { id: 2, name: "promo-banner.png",   type: "image", size: "1.1 MB", date: "3d ago" },
  { id: 3, name: "intro-video.mp4",    type: "video", size: "12.3 MB", date: "5d ago" },
  { id: 4, name: "catalog-2025.pdf",   type: "doc",   size: "4.7 MB", date: "1w ago" },
  { id: 5, name: "summer-sale.jpg",    type: "image", size: "890 KB", date: "1w ago" },
  { id: 6, name: "team-photo.jpg",     type: "image", size: "3.2 MB", date: "2w ago" },
  { id: 7, name: "tutorial.mp4",       type: "video", size: "28.5 MB", date: "2w ago" },
  { id: 8, name: "price-list.pdf",     type: "doc",   size: "1.2 MB", date: "3w ago" },
];

const typeIcon = { image: FileImage, video: FileVideo, doc: File };
const typeBadge: Record<string, string> = {
  image: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  video: "bg-violet-500/15 text-violet-400 border-violet-500/20",
  doc:   "bg-amber-500/15 text-amber-400 border-amber-500/20",
};

export default function Media() {
  const [view, setView] = useState<"grid" | "list">("grid");
  const [search, setSearch] = useState("");

  const filtered = MEDIA_ITEMS.filter(m => m.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Media Library</h1>
          <p className="text-muted-foreground text-sm mt-1">Images, videos, and files for your WhatsApp messages</p>
        </div>
        <Button className="bg-primary hover:bg-primary/90 text-white gap-2" data-testid="button-upload-media">
          <Upload className="w-4 h-4" /> Upload
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search files…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="ps-9 bg-muted/30 border-border/60"
            data-testid="input-search-media"
          />
        </div>
        <div className="flex rounded-lg border border-border/60 overflow-hidden">
          <button
            onClick={() => setView("grid")}
            className={`p-2 transition-colors ${view === "grid" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}
            data-testid="button-view-grid"
          >
            <Grid3X3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setView("list")}
            className={`p-2 transition-colors ${view === "list" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground"}`}
            data-testid="button-view-list"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {view === "grid" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {filtered.map(item => {
            const Icon = typeIcon[item.type as keyof typeof typeIcon] ?? File;
            return (
              <Card key={item.id} className="rounded-xl border-border/60 hover:border-primary/30 transition-colors cursor-pointer group" data-testid={`media-item-${item.id}`}>
                <CardContent className="p-0">
                  <div className="aspect-square bg-muted/40 rounded-t-xl flex items-center justify-center group-hover:bg-muted/60 transition-colors">
                    <Icon className="w-10 h-10 text-muted-foreground/40" />
                  </div>
                  <div className="p-3">
                    <p className="text-xs font-medium truncate">{item.name}</p>
                    <div className="flex items-center justify-between mt-1">
                      <Badge className={`text-[10px] ${typeBadge[item.type]}`}>{item.type}</Badge>
                      <span className="text-[10px] text-muted-foreground">{item.size}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="rounded-xl border-border/60">
          <CardContent className="p-0">
            {filtered.map((item, i) => {
              const Icon = typeIcon[item.type as keyof typeof typeIcon] ?? File;
              return (
                <div key={item.id} className={`flex items-center gap-4 px-5 py-3.5 border-b last:border-b-0 border-border/40 hover:bg-muted/20 transition-colors cursor-pointer ${i % 2 === 0 ? "" : "bg-muted/10"}`} data-testid={`media-list-${item.id}`}>
                  <div className="w-9 h-9 rounded-lg bg-muted/40 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{item.name}</p>
                  </div>
                  <Badge className={`text-[10px] ${typeBadge[item.type]}`}>{item.type}</Badge>
                  <span className="text-xs text-muted-foreground w-16 text-end">{item.size}</span>
                  <span className="text-xs text-muted-foreground w-12 text-end">{item.date}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {filtered.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <Image className="w-12 h-12 mx-auto mb-3 opacity-20" />
          <p>No files found</p>
        </div>
      )}
    </div>
  );
}
