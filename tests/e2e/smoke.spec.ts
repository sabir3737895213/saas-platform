import { test, expect, type Page } from "@playwright/test";

const API_BASE = "http://localhost:3000";
const FRONTEND_BASE = "http://localhost:5000";
const TEST_SECRET = process.env.E2E_TEST_SECRET ?? "e2e-secret-changeme";
const STORE_KEY = "whatsdash-auth";

async function apiTest(path: string, body?: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}/api/test${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-test-secret": TEST_SECRET,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`/api/test${path} → ${res.status} ${await res.text()}`);
  return res.json();
}

function buildAuthStore(token: string, tenantId: string, paymentVerified: boolean) {
  return JSON.stringify({
    state: {
      token,
      adminToken: null,
      user: {
        id: tenantId,
        name: "E2E Test Tenant",
        email: "e2e@test.com",
        plan: "PRO",
        paymentVerified,
        messagesUsed: 0,
        tokensUsed: 0,
        preferredLocale: null,
        preferredLanguage: null,
      },
    },
    version: 0,
  });
}

async function injectAuth(page: Page, token: string, tenantId: string, paymentVerified: boolean) {
  await page.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    { key: STORE_KEY, value: buildAuthStore(token, tenantId, paymentVerified) }
  );
}

// TC1 — Landing page loads without auth
test("TC1 Landing loads at '/'", async ({ page }) => {
  await page.goto(FRONTEND_BASE + "/");
  await expect(page.locator('[data-testid="page-landing"]')).toBeVisible();
  await expect(page.locator('[data-testid="text-brand-name"]')).toHaveText("WhatsDash");
  await expect(page.locator('[data-testid="text-hero-title"]')).not.toBeEmpty();
});

// TC2, TC3, TC4, TC5 share the same bootstrapped tenant
test.describe("E2E backbone", () => {
  let tenantId: string;
  let tenantJwt: string;

  test.beforeAll(async () => {
    const result = await apiTest("/bootstrap");
    tenantId = result.tenantId;
    tenantJwt = result.tenantJwt;
  });

  // TC2 — Unpaid tenant gating
  test("TC2 Unpaid tenant is redirected to /checkout", async ({ page }) => {
    await injectAuth(page, tenantJwt, tenantId, false);
    await page.goto(FRONTEND_BASE + "/devis/downloads");
    await page.waitForURL("**/checkout");
    expect(page.url()).toContain("/checkout");
  });

  // TC3 — Approve tenant and access protected route
  test("TC3 Approved tenant can access /devis/downloads", async ({ page }) => {
    await apiTest("/tenant/approve", { tenantId });
    await injectAuth(page, tenantJwt, tenantId, true);
    await page.goto(FRONTEND_BASE + "/devis/downloads");
    await page.waitForURL("**/devis/downloads");
    expect(page.url()).toContain("/devis/downloads");
  });

  // TC4 — RTL direction when ar-MA locale is selected
  test("TC4 Switching to ar-MA sets html[dir=rtl]", async ({ page }) => {
    await apiTest("/tenant/approve", { tenantId });
    await injectAuth(page, tenantJwt, tenantId, true);
    await page.goto(FRONTEND_BASE + "/orders");
    await page.waitForSelector('[data-testid="button-language-switcher"]');
    await page.click('[data-testid="button-language-switcher"]');
    await page.click('[data-testid="lang-option-ar-MA"]');
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  // TC5 — Seeded devis appears on downloads page
  test("TC5 Seeded devis appears on /devis/downloads", async ({ page }) => {
    await apiTest("/tenant/approve", { tenantId });
    const { estimateNumber } = await apiTest("/seed/devis", { tenantId });
    await injectAuth(page, tenantJwt, tenantId, true);
    await page.goto(FRONTEND_BASE + "/devis/downloads");
    await page.waitForSelector('[data-testid="input-search-estimates"]');
    await page.fill('[data-testid="input-search-estimates"]', estimateNumber);
    await expect(page.locator(`text=${estimateNumber}`)).toBeVisible();
  });
});
