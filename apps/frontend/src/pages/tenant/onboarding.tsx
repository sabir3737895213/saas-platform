import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import {
  Smartphone, User, HelpCircle, Package, Zap,
  CheckCircle2, Plus, Trash2, Loader2, ChevronRight, ChevronLeft, KeyRound, Copy,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const STEPS = ["whatsapp", "profile", "faq", "catalog", "activate"] as const;
type Step = typeof STEPS[number];

interface FaqItem { question: string; answer: string; }
interface ProductItem { name: string; price: string; }

const STEP_ICONS: Record<Step, React.ElementType> = {
  whatsapp: Smartphone,
  profile:  User,
  faq:      HelpCircle,
  catalog:  Package,
  activate: Zap,
};

export default function Onboarding() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [step, setStep] = useState<number>(0);
  const [profession, setProfession] = useState("");
  const [description, setDescription] = useState("");
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [faqQ, setFaqQ] = useState("");
  const [faqA, setFaqA] = useState("");
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");

  // ── Pairing code (onboarding) ─────────────────────────────────────────────
  const [obPairingMode, setObPairingMode] = useState(false);
  const [obPairingPhone, setObPairingPhone] = useState("");
  const [obPairingCode, setObPairingCode] = useState<string | null>(null);

  const obPairingMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/tenant/whatsapp/request-pairing-code", { phoneNumber: obPairingPhone });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any).error ?? "Failed to get pairing code");
      return body as { code: string };
    },
    onSuccess: (data) => { setObPairingCode(data.code); },
    onError: (e: any) => toast({ title: "Pairing code failed", description: e.message, variant: "destructive" }),
  });

  const current = STEPS[step];

  // ── WhatsApp session auto-start ────────────────────────────────────────────
  // The worker only generates a QR after POST /api/tenant/session/connect is called.
  // On whatsapp step mount: check status → if not connected, start the session.
  const sessionStarted = useRef(false);
  useEffect(() => {
    if (current !== "whatsapp" || sessionStarted.current) return;
    sessionStarted.current = true;
    apiRequest("GET", "/api/tenant/whatsapp/status")
      .then(r => r.json())
      .then((data: { status: string }) => {
        if (data.status !== "CONNECTED") {
          apiRequest("POST", "/api/tenant/whatsapp/session/connect", {}).catch(() => {});
        }
      })
      .catch(() => {
        apiRequest("POST", "/api/tenant/whatsapp/session/connect", {}).catch(() => {});
      });
  }, [current]);

  // ── WhatsApp QR polling (jwtOnly — works before payment verification) ────────
  const qrQuery = useQuery<{ status: string; qrDataUrl: string | null }>({
    queryKey: ["/api/tenant/whatsapp/qr"],
    refetchInterval: current === "whatsapp" ? 3000 : false,
    staleTime: 0,
    enabled: current === "whatsapp",
  });

  // ── Mutations ───────────────────────────────────────────────────────────────
  const saveProfile = useMutation({
    mutationFn: () =>
      apiRequest("PUT", "/api/tenant/profile", {
        profession,
        description,
        faq: faqs.map(f => `Q: ${f.question}\nA: ${f.answer}`).join("\n\n"),
      }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/tenant/profile"] }),
    onError: () => toast({ title: "Failed to save profile", variant: "destructive" }),
  });

  const saveProducts = useMutation({
    mutationFn: async () => {
      for (const p of products) {
        await apiRequest("POST", "/api/tenant/products", {
          name: p.name,
          price: parseFloat(p.price) || 0,
        });
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/tenant/products"] }),
    onError: () => toast({ title: "Failed to save products", variant: "destructive" }),
  });

  // ── Step navigation ─────────────────────────────────────────────────────────
  const handleNext = async () => {
    if (current === "profile" && (profession || description)) {
      await saveProfile.mutateAsync();
    }
    if (current === "catalog" && products.length > 0) {
      await saveProducts.mutateAsync();
    }
    if (step < STEPS.length - 1) {
      setStep(s => s + 1);
    }
  };

  const handleFinish = () => {
    navigate("/", { replace: true });
  };

  const addFaq = () => {
    if (faqQ.trim() && faqA.trim()) {
      setFaqs(prev => [...prev, { question: faqQ.trim(), answer: faqA.trim() }]);
      setFaqQ("");
      setFaqA("");
    }
  };

  const addProduct = () => {
    if (productName.trim()) {
      setProducts(prev => [...prev, { name: productName.trim(), price: productPrice }]);
      setProductName("");
      setProductPrice("");
    }
  };

  const isLoading = saveProfile.isPending || saveProducts.isPending;

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-xl space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center gap-2.5 mb-2">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
              <Zap className="w-4.5 h-4.5 text-primary-foreground" />
            </div>
            <span className="text-xl font-bold">WhatsDash</span>
          </div>
          <h1 className="text-2xl font-bold">{t("onboarding.title")}</h1>
          <p className="text-muted-foreground text-sm">{t("onboarding.subtitle")}</p>
        </div>

        {/* Step indicators */}
        <div className="flex items-center gap-2 justify-center">
          {STEPS.map((s, i) => {
            const Icon = STEP_ICONS[s];
            const isDone = i < step;
            const isCurrent = i === step;
            return (
              <div key={s} className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-200 ${
                    isDone
                      ? "bg-emerald-500 text-white"
                      : isCurrent
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                  data-testid={`step-indicator-${i}`}
                >
                  {isDone ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`w-8 h-px flex-shrink-0 ${i < step ? "bg-emerald-500" : "bg-border"}`} />
                )}
              </div>
            );
          })}
        </div>

        {/* Step content */}
        <Card className="shadow-sm">
          <CardContent className="p-6 space-y-4">
            {/* Step 0: WhatsApp */}
            {current === "whatsapp" && (
              <div className="space-y-4 text-center">
                <h2 className="text-lg font-semibold">{t("onboarding.whatsapp.heading")}</h2>
                <p className="text-sm text-muted-foreground">{t("onboarding.whatsapp.desc")}</p>

                {/* QR mode (default) */}
                {!obPairingMode && !obPairingCode && (
                  <div className="mx-auto w-52 h-52 bg-muted rounded-xl flex items-center justify-center border-2 border-dashed border-border overflow-hidden">
                    {qrQuery.data?.qrDataUrl ? (
                      <img
                        src={qrQuery.data.qrDataUrl}
                        alt="WhatsApp QR Code"
                        className="w-48 h-48 rounded-md"
                        data-testid="img-whatsapp-qr"
                      />
                    ) : (
                      <div className="space-y-2 text-center">
                        <Loader2 className="w-8 h-8 mx-auto animate-spin text-muted-foreground" />
                        <p className="text-xs text-muted-foreground">{t("onboarding.whatsapp.scanning")}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Connected status */}
                {qrQuery.data?.status === "CONNECTED" && (
                  <p className="text-sm text-emerald-600 font-medium flex items-center justify-center gap-2" data-testid="status-whatsapp-connected">
                    <CheckCircle2 className="w-4 h-4" /> WhatsApp connected!
                  </p>
                )}

                {/* Pairing code input */}
                {obPairingMode && !obPairingCode && (
                  <div className="space-y-3 text-left" data-testid="section-ob-pairing-input">
                    <div className="flex gap-2">
                      <Input
                        type="tel"
                        placeholder="Phone with country code — e.g. 15551234567"
                        value={obPairingPhone}
                        onChange={(e) => setObPairingPhone(e.target.value)}
                        className="flex-1"
                        data-testid="input-ob-pairing-phone"
                      />
                      <Button
                        onClick={() => obPairingMutation.mutate()}
                        disabled={obPairingMutation.isPending || !obPairingPhone.trim()}
                        size="sm"
                        data-testid="button-ob-get-code"
                      >
                        {obPairingMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                        <span className="ml-1">Get Code</span>
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground text-center">
                      We'll give you an 8-digit code to enter in WhatsApp → Settings → Linked Devices → Link with phone number instead
                    </p>
                    <button
                      className="text-xs text-muted-foreground underline underline-offset-2 w-full text-center"
                      onClick={() => setObPairingMode(false)}
                      data-testid="button-ob-back-qr"
                    >
                      ← Back to QR scan
                    </button>
                  </div>
                )}

                {/* Pairing code display */}
                {obPairingCode && (
                  <div className="space-y-3" data-testid="section-ob-pairing-code">
                    <p className="text-sm font-medium">Enter this code in WhatsApp</p>
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-3xl font-mono font-bold tracking-[0.25em] text-primary select-all" data-testid="text-ob-pairing-code">
                        {obPairingCode}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => { navigator.clipboard.writeText(obPairingCode); toast({ title: "Code copied" }); }}
                        data-testid="button-ob-copy-code"
                      >
                        <Copy className="w-4 h-4" />
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">Waiting for pairing… page will update when connected.</p>
                    <button
                      className="text-xs text-muted-foreground underline underline-offset-2"
                      onClick={() => { setObPairingCode(null); setObPairingPhone(""); setObPairingMode(false); }}
                      data-testid="button-ob-reset-pairing"
                    >
                      Start over
                    </button>
                  </div>
                )}

                {/* Switch to pairing mode (only in QR mode, not connected) */}
                {!obPairingMode && !obPairingCode && qrQuery.data?.status !== "CONNECTED" && (
                  <button
                    className="text-xs text-muted-foreground underline underline-offset-2"
                    onClick={() => setObPairingMode(true)}
                    data-testid="button-ob-use-pairing"
                  >
                    Use pairing code instead (recommended on Replit)
                  </button>
                )}

                <p className="text-xs text-muted-foreground">
                  You can also connect WhatsApp later from the WhatsApp page.
                </p>
              </div>
            )}

            {/* Step 1: Business Profile */}
            {current === "profile" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">{t("onboarding.profile.heading")}</h2>
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">{t("onboarding.profile.profession")}</label>
                    <Input
                      placeholder={t("onboarding.profile.professionPlaceholder")}
                      value={profession}
                      onChange={e => setProfession(e.target.value)}
                      data-testid="input-onboarding-profession"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">{t("onboarding.profile.description")}</label>
                    <Textarea
                      placeholder={t("onboarding.profile.descriptionPlaceholder")}
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      rows={4}
                      data-testid="input-onboarding-description"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: FAQ */}
            {current === "faq" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">{t("onboarding.faq.heading")}</h2>
                <p className="text-sm text-muted-foreground">{t("onboarding.faq.desc")}</p>
                <div className="space-y-2">
                  <Input
                    placeholder={t("onboarding.faq.question")}
                    value={faqQ}
                    onChange={e => setFaqQ(e.target.value)}
                    data-testid="input-faq-question"
                  />
                  <Textarea
                    placeholder={t("onboarding.faq.answer")}
                    value={faqA}
                    onChange={e => setFaqA(e.target.value)}
                    rows={2}
                    data-testid="input-faq-answer"
                  />
                  <Button variant="outline" size="sm" onClick={addFaq} className="gap-1.5 transition-colors duration-200" data-testid="button-add-faq">
                    <Plus className="w-3.5 h-3.5" /> {t("onboarding.faq.addFaq")}
                  </Button>
                </div>
                {faqs.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">{t("onboarding.faq.empty")}</p>
                ) : (
                  <ul className="space-y-2">
                    {faqs.map((f, i) => (
                      <li key={i} className="flex items-start justify-between gap-2 p-3 rounded-md bg-muted text-sm" data-testid={`faq-item-${i}`}>
                        <div className="min-w-0">
                          <p className="font-medium truncate">{f.question}</p>
                          <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{f.answer}</p>
                        </div>
                        <button onClick={() => setFaqs(prev => prev.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive flex-shrink-0 transition-colors duration-200">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Step 3: Product Catalog */}
            {current === "catalog" && (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold">{t("onboarding.catalog.heading")}</h2>
                <p className="text-sm text-muted-foreground">{t("onboarding.catalog.desc")}</p>
                <div className="flex gap-2">
                  <Input
                    placeholder={t("onboarding.catalog.name")}
                    value={productName}
                    onChange={e => setProductName(e.target.value)}
                    className="flex-1"
                    data-testid="input-product-name"
                  />
                  <Input
                    placeholder={t("onboarding.catalog.price")}
                    value={productPrice}
                    onChange={e => setProductPrice(e.target.value)}
                    type="number"
                    min="0"
                    className="w-24"
                    data-testid="input-product-price"
                  />
                  <Button variant="outline" size="sm" onClick={addProduct} className="gap-1.5 flex-shrink-0 transition-colors duration-200" data-testid="button-add-product">
                    <Plus className="w-3.5 h-3.5" /> {t("onboarding.catalog.addProduct")}
                  </Button>
                </div>
                {products.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">{t("onboarding.catalog.empty")}</p>
                ) : (
                  <div className="border rounded-md overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted">
                        <tr>
                          <th className="text-start px-3 py-2 font-medium text-muted-foreground">{t("onboarding.catalog.name")}</th>
                          <th className="text-end px-3 py-2 font-medium text-muted-foreground">{t("onboarding.catalog.price")}</th>
                          <th className="w-8" />
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p, i) => (
                          <tr key={i} className="border-t" data-testid={`product-row-${i}`}>
                            <td className="px-3 py-2">{p.name}</td>
                            <td className="px-3 py-2 text-end">{p.price ? `$${p.price}` : "—"}</td>
                            <td className="px-3 py-2">
                              <button onClick={() => setProducts(prev => prev.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive transition-colors duration-200">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Step 4: Activate */}
            {current === "activate" && (
              <div className="text-center space-y-4 py-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h2 className="text-xl font-bold">{t("onboarding.activate.heading")}</h2>
                <p className="text-sm text-muted-foreground max-w-xs mx-auto">{t("onboarding.activate.desc")}</p>
                <Button className="mt-2 gap-2 transition-colors duration-200" onClick={handleFinish} data-testid="button-go-to-dashboard">
                  <Zap className="w-4 h-4" />
                  {t("onboarding.activate.goToDashboard")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Navigation */}
        {current !== "activate" && (
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => setStep(s => Math.max(0, s - 1))}
              disabled={step === 0}
              className="gap-1.5 transition-colors duration-200"
              data-testid="button-onboarding-back"
            >
              <ChevronLeft className="w-4 h-4" />
              {t("onboarding.back")}
            </Button>

            <div className="flex gap-2">
              <Button
                variant="ghost"
                onClick={handleNext}
                className="text-muted-foreground hover:text-foreground transition-colors duration-200"
                data-testid="button-onboarding-skip"
              >
                {t("onboarding.skip")}
              </Button>
              <Button
                onClick={handleNext}
                disabled={isLoading}
                className="gap-1.5 transition-colors duration-200"
                data-testid="button-onboarding-next"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("onboarding.next")}
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
