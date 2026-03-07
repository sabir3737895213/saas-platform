#!/usr/bin/env node
/**
 * Concurrency stress test for atomic devis estimate numbering.
 *
 * Uses the E2E test harness (no AI calls, no cost).
 * Requires the server to be running with E2E_MODE=true.
 *
 * Usage:
 *   E2E_MODE=true E2E_TEST_SECRET=<secret> node scripts/test-concurrency.js
 *   E2E_MODE=true E2E_TEST_SECRET=<secret> node scripts/test-concurrency.js --concurrency=20
 */

const API_BASE = process.env.API_BASE ?? "http://localhost:3000";
const TEST_SECRET = process.env.E2E_TEST_SECRET ?? "e2e-secret-changeme";
const arg = process.argv.find((a) => a.startsWith("--concurrency="));
const CONCURRENCY = arg ? parseInt(arg.split("=")[1], 10) : 12;

async function post(path, body) {
  const res = await fetch(`${API_BASE}/api/test${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-test-secret": TEST_SECRET },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST ${path} → ${res.status}: ${text}`);
  return JSON.parse(text);
}

async function main() {
  console.log(`\n══════════════════════════════════════════════`);
  console.log(` Devis Estimate Number Concurrency Test`);
  console.log(`══════════════════════════════════════════════`);
  console.log(` API:         ${API_BASE}`);
  console.log(` Concurrency: ${CONCURRENCY} simultaneous requests`);
  console.log(` AI costs:    $0.00 (uses E2E seed route, no LLM calls)`);
  console.log(`══════════════════════════════════════════════\n`);

  // Step 1: Bootstrap
  process.stdout.write("1. Bootstrapping test tenant... ");
  let tenantId;
  try {
    const result = await post("/bootstrap");
    tenantId = result.tenantId;
    console.log(`✓  (${result.email})`);
  } catch (err) {
    console.error(`\n   FAILED: ${err.message}`);
    console.error("   Is the server running with E2E_MODE=true?");
    process.exit(1);
  }

  // Step 2: Approve
  process.stdout.write("2. Approving tenant... ");
  await post("/tenant/approve", { tenantId });
  console.log("✓");

  // Step 3: Fire concurrent seed requests
  console.log(`\n3. Firing ${CONCURRENCY} concurrent POST /api/test/seed/devis requests...`);
  const start = Date.now();

  const settled = await Promise.allSettled(
    Array.from({ length: CONCURRENCY }, () => post("/seed/devis", { tenantId }))
  );

  const elapsed = Date.now() - start;

  // Step 4: Collect results
  const succeeded = [];
  const failed = [];

  for (const result of settled) {
    if (result.status === "fulfilled") {
      succeeded.push(result.value);
    } else {
      failed.push(result.reason?.message ?? String(result.reason));
    }
  }

  const estimateNumbers = succeeded
    .map((r) => r.estimateNumber)
    .filter(Boolean);

  const uniqueNumbers = new Set(estimateNumbers);

  // Step 5: Report
  console.log(`\n══════════════════════════════════════════════`);
  console.log(` Results (completed in ${elapsed}ms)`);
  console.log(`══════════════════════════════════════════════`);
  console.log(` Requests:        ${CONCURRENCY}`);
  console.log(` Succeeded:       ${succeeded.length}`);
  console.log(` Failed:          ${failed.length}`);
  console.log(` Estimate numbers generated: ${estimateNumbers.length}`);
  console.log(` Unique numbers:  ${uniqueNumbers.size}`);

  if (estimateNumbers.length > 0) {
    const sorted = [...estimateNumbers].sort();
    console.log(`\n Generated numbers (sorted):`);
    sorted.forEach((n) => console.log(`   ${n}`));
  }

  if (failed.length > 0) {
    console.log(`\n Failures:`);
    failed.forEach((msg, i) => console.log(`   [${i + 1}] ${msg}`));
  }

  console.log(`\n══════════════════════════════════════════════`);

  // Step 6: Verdict
  const hasDuplicates = uniqueNumbers.size < estimateNumbers.length;
  const hasGaps = (() => {
    if (estimateNumbers.length < 2) return false;
    const seqs = estimateNumbers
      .map((n) => parseInt(n.split("-").pop(), 10))
      .filter((n) => !isNaN(n))
      .sort((a, b) => a - b);
    for (let i = 1; i < seqs.length; i++) {
      if (seqs[i] - seqs[i - 1] !== 1) return true;
    }
    return false;
  })();

  if (hasDuplicates) {
    console.error(" ❌  RACE CONDITION DETECTED");
    console.error("     Duplicate estimate numbers found — advisory lock is NOT working.");
    process.exit(1);
  } else if (succeeded.length === 0) {
    console.error(" ⚠️   No successful requests — check server logs.");
    process.exit(1);
  } else if (hasGaps) {
    console.log(" ⚠️   Non-consecutive sequences detected (possible pre-existing rows).");
    console.log("     This is acceptable if prior test data exists — no duplicates found.");
    console.log("\n ✅  PASS — pg_advisory_xact_lock is working correctly.");
  } else {
    console.log(" ✅  PASS — all estimate numbers are unique and sequential.");
    console.log("     pg_advisory_xact_lock is working correctly.");
  }

  console.log(`══════════════════════════════════════════════\n`);
}

main().catch((err) => {
  console.error("\nUnexpected error:", err.message);
  process.exit(1);
});
