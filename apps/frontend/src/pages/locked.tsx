import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function LockedPage() {
  return (
    <div className="flex h-screen items-center justify-center bg-background text-foreground">
      <div className="text-center p-8 max-w-md bg-card rounded-xl shadow-2xl border border-border">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-background mb-6 border border-border">
          <Lock className="h-8 w-8 text-primary" data-testid="icon-locked" />
        </div>
        <h1 className="text-2xl font-bold mb-3 text-foreground" data-testid="heading-locked">
          Subscription Required
        </h1>
        <p className="text-muted-foreground mb-8 leading-relaxed">
          Your dashboard access is currently locked. This happens if your account is pending payment
          approval or has been suspended.
        </p>
        <Button
          data-testid="button-contact-support"
          onClick={() => (window.location.href = "mailto:support@whatsdash.com")}
          className="w-full"
        >
          Contact Support
        </Button>
      </div>
    </div>
  );
}
