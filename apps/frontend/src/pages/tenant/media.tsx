import { Image, Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

export default function Media() {
  const { toast } = useToast();

  return (
    <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center">
        <Image className="w-8 h-8 text-primary" />
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Media Library</h1>
        <p className="text-muted-foreground text-sm max-w-md">
          Upload and manage images, videos, and documents to use directly in your
          WhatsApp messages and campaigns.
        </p>
      </div>

      <Badge className="px-3 py-1 text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        Coming Soon
      </Badge>

      <Button
        variant="outline"
        className="gap-2"
        data-testid="button-notify-media"
        onClick={() =>
          toast({
            title: "You're on the list!",
            description: "We'll notify you when the Media Library is ready.",
          })
        }
      >
        <Bell className="w-4 h-4" />
        Notify Me
      </Button>
    </div>
  );
}
