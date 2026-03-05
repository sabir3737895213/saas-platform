import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Bot, Send, Save, Loader2, Sparkles, User, RefreshCw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { BusinessProfile } from "@shared/schema";

const profileSchema = z.object({
  profession: z.string().min(1, "Profession is required"),
  description: z.string().min(10, "Description must be at least 10 characters"),
  offers: z.string().optional(),
  faq: z.string().optional(),
  guidelines: z.string().optional(),
});

type ProfileForm = z.infer<typeof profileSchema>;

interface Message {
  role: "user" | "bot";
  content: string;
}

const SAMPLE_RESPONSES: Record<string, string> = {
  default: "Hello! I'm your AI assistant. How can I help you today?",
  hello: "Hi there! Welcome. I'm here to assist you. What would you like to know?",
  price: "Our pricing varies by product. Could you tell me which item you're interested in?",
  hours: "We're open Monday–Saturday, 9am to 6pm. Is there anything else I can help you with?",
  product: "We have a great selection! Let me know what you're looking for and I'll point you in the right direction.",
};

function getSimulatedResponse(msg: string, profile: BusinessProfile | null | undefined): string {
  const lower = msg.toLowerCase();
  if (lower.includes("hello") || lower.includes("hi")) return SAMPLE_RESPONSES.hello;
  if (lower.includes("price") || lower.includes("cost") || lower.includes("how much")) return SAMPLE_RESPONSES.price;
  if (lower.includes("hour") || lower.includes("open") || lower.includes("schedule")) return SAMPLE_RESPONSES.hours;
  if (lower.includes("product") || lower.includes("item") || lower.includes("offer")) return SAMPLE_RESPONSES.product;
  if (profile?.description) return `As ${profile.profession ?? "a business"}, ${profile.description.slice(0, 120)}…`;
  return SAMPLE_RESPONSES.default;
}

export default function AiAgent() {
  const { toast } = useToast();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [messages, setMessages] = useState<Message[]>([
    { role: "bot", content: "Hello! I'm your AI assistant preview. Type a message to test how I'll respond to your customers." },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  const { data: profile, isLoading } = useQuery<BusinessProfile | null>({
    queryKey: ["/api/tenant/profile"],
  });

  const form = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      profession: "", description: "", offers: "", faq: "", guidelines: "",
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        profession: profile.profession ?? "",
        description: profile.description ?? "",
        offers: profile.offers ?? "",
        faq: profile.faq ?? "",
        guidelines: profile.guidelines ?? "",
      });
    }
  }, [profile]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const saveMutation = useMutation({
    mutationFn: async (data: ProfileForm) => {
      const res = await apiRequest("PUT", "/api/tenant/profile", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tenant/profile"] });
      toast({ title: "AI Agent saved", description: "Your AI profile has been updated." });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const sendMessage = () => {
    const text = input.trim();
    if (!text) return;
    setMessages(prev => [...prev, { role: "user", content: text }]);
    setInput("");
    setIsTyping(true);
    setTimeout(() => {
      setIsTyping(false);
      setMessages(prev => [...prev, { role: "bot", content: getSimulatedResponse(text, profile) }]);
    }, 900 + Math.random() * 600);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const resetChat = () => {
    setMessages([{ role: "bot", content: "Hello! I'm your AI assistant preview. Type a message to test how I'll respond." }]);
  };

  return (
    <div className="h-full overflow-auto">
      <div className="p-6 space-y-6 max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
            <Bot className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">AI Agent Settings</h1>
            <p className="text-muted-foreground text-sm mt-1">
              Configure how your AI agent responds to customer messages
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Left: Configuration Form */}
          <div className="space-y-4">
            <Card className="rounded-xl border-border/60">
              <CardHeader className="pb-4">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  Agent Configuration
                </CardTitle>
                <CardDescription className="text-xs">
                  Define your business identity. The AI uses this to answer customer questions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20 w-full" />)}
                  </div>
                ) : (
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit((d) => saveMutation.mutate(d))} className="space-y-4">
                      <FormField
                        control={form.control}
                        name="profession"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Business Type / Profession</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g. Restaurant, Clothing Store, Tech Startup"
                                className="bg-muted/30 border-border/60"
                                data-testid="input-profession"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="description"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Business Description</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="Describe your business, what you sell, your mission…"
                                rows={3}
                                className="bg-muted/30 border-border/60 resize-none"
                                data-testid="input-description"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="offers"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Current Offers &amp; Promotions</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="List your current deals, discounts or special offers…"
                                rows={2}
                                className="bg-muted/30 border-border/60 resize-none"
                                data-testid="input-offers"
                                {...field}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="faq"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">FAQ &amp; Common Questions</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="Q: What are your hours?\nA: Mon–Sat 9am–6pm"
                                rows={4}
                                className="bg-muted/30 border-border/60 resize-none font-mono text-xs"
                                data-testid="input-faq"
                                {...field}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="guidelines"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-medium">Agent Guidelines</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="Instructions for the AI: tone, what to avoid, escalation rules…"
                                rows={3}
                                className="bg-muted/30 border-border/60 resize-none"
                                data-testid="input-guidelines"
                                {...field}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                      <Button
                        type="submit"
                        disabled={saveMutation.isPending}
                        className="w-full bg-primary hover:bg-primary/90 text-white"
                        data-testid="button-save-ai-agent"
                      >
                        {saveMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin me-2" /> : <Save className="w-4 h-4 me-2" />}
                        Save Agent Config
                      </Button>
                    </form>
                  </Form>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Test Chat Window (Sticky) */}
          <div className="xl:sticky xl:top-6 xl:self-start">
            <Card className="rounded-xl border-border/60 flex flex-col" style={{ height: "calc(100vh - 8rem)", minHeight: 500, maxHeight: 700 }}>
              <CardHeader className="pb-3 border-b border-border/60 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                      <Bot className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <CardTitle className="text-sm">Test AI Simulation</CardTitle>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span className="text-[10px] text-muted-foreground">Online</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="text-[10px] bg-primary/15 text-primary border-primary/20">Preview</Badge>
                    <Button variant="ghost" size="icon" className="w-7 h-7" onClick={resetChat} data-testid="button-reset-chat">
                      <RefreshCw className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/10">
                {messages.map((msg, i) => (
                  <div key={i} className={`flex gap-2 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                      msg.role === "bot" ? "bg-primary/20" : "bg-slate-600/50"
                    }`}>
                      {msg.role === "bot" ? <Bot className="w-3.5 h-3.5 text-primary" /> : <User className="w-3.5 h-3.5 text-slate-300" />}
                    </div>
                    <div
                      className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
                        msg.role === "bot"
                          ? "bg-card border border-border/60 rounded-tl-sm"
                          : "bg-primary text-white rounded-tr-sm"
                      }`}
                      data-testid={msg.role === "bot" ? `message-bot-${i}` : `message-user-${i}`}
                    >
                      {msg.content}
                    </div>
                  </div>
                ))}
                {isTyping && (
                  <div className="flex gap-2">
                    <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-3.5 h-3.5 text-primary" />
                    </div>
                    <div className="bg-card border border-border/60 rounded-2xl rounded-tl-sm px-4 py-3 flex gap-1 items-center">
                      {[0, 1, 2].map(i => (
                        <span key={i} className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
                      ))}
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="p-3 border-t border-border/60 flex-shrink-0">
                <div className="flex gap-2">
                  <Input
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a test message…"
                    className="flex-1 bg-muted/30 border-border/60 text-sm"
                    data-testid="input-chat-test"
                  />
                  <Button
                    size="icon"
                    onClick={sendMessage}
                    disabled={!input.trim() || isTyping}
                    className="bg-primary hover:bg-primary/90 text-white flex-shrink-0"
                    data-testid="button-send-chat"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground/60 mt-2 text-center">
                  This is a local simulation — real AI uses OpenRouter
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
