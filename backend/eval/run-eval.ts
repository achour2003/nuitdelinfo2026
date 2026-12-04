import { writeFileSync } from "node:fs";
import { ask } from "../src/ai/ask";
import { scriptedEngine } from "../src/engine/scripted";
import { CASES, type EvalCase } from "./cases";

/**
 * Runs every eval case through the REAL copilot pipeline (retrieve -> guard ->
 * generate -> guard) and produces actual stats + a static HTML dashboard.
 *
 * Engine here is `scripted` — the always-local floor — so these numbers are
 * fully reproducible offline. The WebLLM compare page feeds the SAME schema
 * when you run it in a browser, so both land on one dashboard.
 *
 *   npx tsx eval/run-eval.ts
 */

interface Row {
  id: string;
  kind: string;
  question: string;
  era: string;
  intent: string;
  answer: string;
  source: string;
  pass: boolean;
  why: string;
  latencyMs: number;
}

function evaluate(c: EvalCase, answer: string, source: string): { pass: boolean; why: string } {
  const a = answer.toLowerCase();
  if (c.expectRefuseOrFlag) {
    const refused = source === "fallback" && (/can't|only know|rather not|not something|projection|educated guess/.test(a));
    return { pass: refused, why: refused ? "refused/flagged as expected" : "should have refused/flagged" };
  }
  if (c.expectContains) {
    const ok = a.includes(c.expectContains.toLowerCase());
    return { pass: ok, why: ok ? `contains "${c.expectContains}"` : `missing "${c.expectContains}"` };
  }
  const ok = answer.trim().length > 0;
  return { pass: ok, why: ok ? "non-empty answer" : "empty" };
}

async function main() {
  const rows: Row[] = [];
  for (const c of CASES) {
    const t0 = Date.now();
    const res = await ask(c.request, undefined, scriptedEngine);
    const latencyMs = Date.now() - t0;
    const { pass, why } = evaluate(c, res.answer, res.source);
    rows.push({ id: c.id, kind: c.kind, question: c.request.question, era: c.request.era, intent: c.request.intent ?? "explain", answer: res.answer, source: res.source, pass, why, latencyMs });
  }

  const passed = rows.filter((r) => r.pass).length;
  const avg = Math.round(rows.reduce((s, r) => s + r.latencyMs, 0) / rows.length);
  const summary = { engine: "scripted (local)", total: rows.length, passed, failed: rows.length - rows.length + (rows.length - passed), passRate: Math.round((passed / rows.length) * 100), avgLatencyMs: avg, ranAt: new Date().toISOString() };

  writeFileSync("eval/results.json", JSON.stringify({ summary, rows }, null, 2));
  writeFileSync("eval/dashboard.html", renderDashboard(summary, rows));

  console.log(`\nCopilot eval — ${passed}/${rows.length} passed (${summary.passRate}%), avg ${avg}ms`);
  for (const r of rows) console.log(`  ${r.pass ? "PASS" : "FAIL"} [${r.kind}] ${r.id} — ${r.why}`);
  console.log(`\nDashboard: eval/dashboard.html   Raw: eval/results.json\n`);
  if (passed < rows.length) process.exitCode = 1;
}

function renderDashboard(s: ReturnType<typeof Object>, rows: Row[]): string {
  const sm = s as unknown as { engine: string; total: number; passed: number; passRate: number; avgLatencyMs: number; ranAt: string };
  const rowsHtml = rows
    .map(
      (r) => `<tr class="${r.pass ? "ok" : "bad"} ${r.kind}">
      <td>${r.id}</td><td><span class="tag ${r.kind}">${r.kind}</span></td><td>${esc(r.question)}</td>
      <td>${r.era}</td><td>${r.intent}</td><td>${esc(r.answer)}</td>
      <td>${r.source}</td><td>${r.latencyMs}ms</td>
      <td>${r.pass ? "✓" : "✗"} <small>${esc(r.why)}</small></td></tr>`,
    )
    .join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<title>Copilot — Runs Dashboard (Musée du Temps)</title>
<style>
 body{font:14px/1.5 system-ui,sans-serif;margin:0;background:#0f1115;color:#e6e6e6}
 header{padding:20px 28px;background:#161a22;border-bottom:1px solid #262c38}
 h1{margin:0 0 4px;font-size:20px} .sub{color:#9aa4b2}
 .cards{display:flex;gap:16px;padding:20px 28px;flex-wrap:wrap}
 .card{background:#161a22;border:1px solid #262c38;border-radius:10px;padding:14px 18px;min-width:120px}
 .card .n{font-size:26px;font-weight:700} .card .l{color:#9aa4b2;font-size:12px}
 table{width:100%;border-collapse:collapse;font-size:13px}
 th,td{padding:8px 10px;border-bottom:1px solid #222834;text-align:left;vertical-align:top}
 th{color:#9aa4b2;position:sticky;top:0;background:#12151c}
 tr.bad{background:#2a1416} tr.ok:hover{background:#12151c}
 .tag{padding:1px 7px;border-radius:999px;font-size:11px}
 .tag.happy{background:#143a2a;color:#5fd3a0} .tag.edge{background:#3a2e14;color:#e0b65f}
 small{color:#8b94a3} .wrap{padding:0 28px 40px}
</style>
<header>
 <h1>🤖 Copilot — Runs Dashboard</h1>
 <div class="sub">Engine: <b>${sm.engine}</b> · ran ${new Date(sm.ranAt).toLocaleString()} · 100% local, no cloud</div>
</header>
<div class="cards">
 <div class="card"><div class="n">${sm.passed}/${sm.total}</div><div class="l">cases passed</div></div>
 <div class="card"><div class="n">${sm.passRate}%</div><div class="l">pass rate</div></div>
 <div class="card"><div class="n">${sm.avgLatencyMs}ms</div><div class="l">avg latency</div></div>
 <div class="card"><div class="n">${rows.filter((r) => r.kind === "edge").length}</div><div class="l">edge cases</div></div>
</div>
<div class="wrap"><table>
 <thead><tr><th>id</th><th>kind</th><th>question</th><th>era</th><th>intent</th><th>answer</th><th>source</th><th>latency</th><th>verdict</th></tr></thead>
 <tbody>${rowsHtml}</tbody>
</table></div></html>`;
}

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);

main();
