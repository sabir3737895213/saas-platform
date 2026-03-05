import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Bot, Send, Zap, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";

interface AiTestResult {
  reply: string;
  model: string;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  remainingTokens: number;
}

export default function AiTest() {
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<AiTestResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const testMutation = useMutation({
    mutationFn: async (msg: string) => {
      const res = await apiRequest("POST", "/api/tenant/ai/test", { message: msg });
      return res.json() as Promise<AiTestResult>;
    },
    onSuccess: (data) => {
      setResult(data);
      setErrorMsg(null);
    },
    onError: async (e: any) => {
      let msg = e.message ?? "Something went wrong";
      try {
        const parsed = JSON.parse(msg.replace(/^\d+:\s*/, ""));
        msg = parsed.error ?? msg;
      } catch {}
      setErrorMsg(msg);
      setResult(null);
      toast({ title: "AI test failed", description: msg, variant: "destructive" });
    },
  });

  const handleSend = () => {
    if (!message.trim()) return;
    testMutation.mutate(message);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="p-6 space-y-6 overflow-auto h-full max-w-3xl mx-auto">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Bot className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-ai-test-title">Test AI Assistant</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Send a message directly to the AI model configured for your account
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Your Message</CardTitle>
          <CardDescription>
            Type a message to test the AI. Press Ctrl+Enter to send.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            data-testid="input-ai-message"
            placeholder="Ask the AI anything..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={testMutation.isPending}
            rows={5}
            maxLength={2000}
            className="resize-none font-mono text-sm bg-background/50"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">
              {message.length}/2000 characters
            </span>
            <Button
              data-testid="button-send-test"
              onClick={handleSend}
              disabled={testMutation.isPending || !message.trim()}
              className="gap-2"
            >
              {testMutation.isPending ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Sending...</>
              ) : (
                <><Send className="w-4 h-4" /> Send Test</>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Error state */}
      {errorMsg && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-destructive">Error</p>
              <p className="text-sm text-muted-foreground mt-0.5" data-testid="text-ai-error">{errorMsg}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Success result */}
      {result && (
        <Card className="border-primary/20">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                AI Reply
              </CardTitle>
              <Badge variant="secondary" className="text-xs font-mono" data-testid="badge-model">
                {result.model}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p
              className="text-sm leading-relaxed whitespace-pre-wrap bg-muted/30 rounded-lg p-4 border border-border"
              data-testid="text-ai-reply"
            >
              {result.reply}
            </p>

            <Separator />

            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Prompt tokens</p>
                <p className="text-lg font-bold tabular-nums mt-0.5" data-testid="text-prompt-tokens">
                  {result.usage.prompt_tokens.toLocaleString()}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Reply tokens</p>
                <p className="text-lg font-bold tabular-nums mt-0.5" data-testid="text-completion-tokens">
                  {result.usage.completion_tokens.toLocaleString()}
                </p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Total used</p>
                <p className="text-lg font-bold tabular-nums mt-0.5 text-primary" data-testid="text-total-tokens">
                  {result.usage.total_tokens.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-primary/5 border border-primary/10">
              <Zap className="w-4 h-4 text-primary flex-shrink-0" />
              <span className="text-sm text-muted-foreground">Remaining capacity:</span>
              <span
                className="text-sm font-semibold text-primary ms-auto"
                data-testid="text-remaining-tokens"
              >
                {result.remainingTokens.toLocaleString()} tokens
              </span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
