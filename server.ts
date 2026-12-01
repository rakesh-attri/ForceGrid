import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  JiraStory,
  PlaywrightSnapshot,
  RagCategory,
  RunRequestPayload,
  SalesforcePersona,
  SfEnvProfile,
  TargetLanguage,
  TestPlan,
} from './src/types/forcegrid.ts';
import {
  resumePipelineFromPlan,
  runMultiAgentPipeline,
  synthesizePreventionRule,
} from './src/server/agentOrchestrator.ts';
import {
  assembleUniversalRepoFiles,
  auditPlaywrightCode,
} from './src/server/frameworkAssembler.ts';
import { EMBEDDING_MODEL, REASONING_MODEL } from './src/server/gemini.ts';
import {
  executePlaywrightMcpAction,
  isLiveJiraConfigured,
  jiraSearchIssuesUsingJql,
  parseAriaTreeToLocators,
} from './src/server/mcpBridge.ts';
import { hybridRagSearch, indexRagDocument } from './src/server/ragEngine.ts';
import { store } from './src/server/store.ts';
import { isLangfuseConfigured } from './src/server/telemetry.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(raw: string): string {
  return escapeHtml(raw);
}

function buildUniversalSnapshot() {
  const universalRepo = store.getUniversalRepo();
  const preventionRules = store
    .getPreventionRules()
    .map(({ embedding: _e, ...rest }) => rest);
  const universalFiles = assembleUniversalRepoFiles({
    repo: universalRepo,
    preventionRules,
    modelUsed: REASONING_MODEL,
  });
  const universalLintAudit = auditPlaywrightCode(universalFiles);
  return { universalRepo, universalFiles, universalLintAudit, preventionRules };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. Bootstrap full workspace state (including always-ready Universal Repository)
  app.get('/api/state', (_req, res) => {
    const ragDocs = store.getRagDocs().map(({ embedding: _e, ...rest }) => rest);
    const { universalRepo, universalFiles, universalLintAudit, preventionRules } =
      buildUniversalSnapshot();

    res.json({
      stories: store.getStories(),
      snapshots: store.getSnapshots(),
      ragDocs,
      preventionRules,
      runs: store.getRuns(),
      universalRepo,
      universalFiles,
      universalLintAudit,
      jiraLiveConfigured: isLiveJiraConfigured(),
      langfuseConfigured: isLangfuseConfigured(),
      activeModel: REASONING_MODEL,
      embeddingModel: EMBEDDING_MODEL,
    });
  });

  // 2. Universal Repository Settings & Story Cleanup
  app.post('/api/repo/settings', (req, res) => {
    try {
      const body = req.body ?? {};
      const language: TargetLanguage | undefined =
        body.language === 'js' ? 'js' : body.language === 'ts' ? 'ts' : undefined;
      const activeEnvProfile: SfEnvProfile | undefined = ['dev', 'qa', 'uat'].includes(
        body.activeEnvProfile
      )
        ? body.activeEnvProfile
        : undefined;
      const allowedPersonas: SalesforcePersona[] = [
        'System Admin',
        'Sales Rep',
        'Support Agent',
        'Read-Only User',
      ];
      const personas: SalesforcePersona[] | undefined = Array.isArray(body.personas)
        ? body.personas.filter((p: unknown): p is SalesforcePersona =>
            allowedPersonas.includes(p as SalesforcePersona)
          )
        : undefined;

      store.updateRepoSettings({ language, activeEnvProfile, personas });
      const { universalRepo, universalFiles, universalLintAudit } = buildUniversalSnapshot();
      return res.json({ universalRepo, universalFiles, universalLintAudit });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update repository settings.',
      });
    }
  });

  app.delete('/api/repo/stories/:storyKey', (req, res) => {
    const key = String(req.params.storyKey || '').trim().toUpperCase();
    const removed = store.removeAutomatedStory(key);
    if (!removed) {
      return res.status(404).json({ error: `Automated story ${key} not found in Universal Repo.` });
    }
    const { universalRepo, universalFiles, universalLintAudit } = buildUniversalSnapshot();
    return res.json({
      deleted: true,
      stories: store.getStories(),
      universalRepo,
      universalFiles,
      universalLintAudit,
    });
  });

  // 3. Jira MCP routes
  app.post('/api/mcp/jira/search', async (req, res) => {
    try {
      const jql = typeof req.body?.jql === 'string' ? req.body.jql : '';
      const result = await jiraSearchIssuesUsingJql(jql);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Jira MCP search failed.',
      });
    }
  });

  app.post('/api/stories', (req, res) => {
    try {
      const body = req.body ?? {};
      const key = String(body.key || '').trim().toUpperCase();
      const summary = String(body.summary || '').trim();
      const description = String(body.description || '').trim();
      if (!key || !summary) {
        return res.status(400).json({ error: 'Story key and summary are required.' });
      }
      const acRaw: string[] = Array.isArray(body.acceptanceCriteria)
        ? body.acceptanceCriteria.map((s: unknown) => String(s).trim()).filter(Boolean)
        : String(body.acceptanceCriteria || '')
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);

      const story: JiraStory = {
        key,
        summary,
        description: description || summary,
        acceptanceCriteria: acRaw.length
          ? acRaw
          : ['Verify primary Lightning flow completes cleanly with POM methods.'],
        salesforceObject: String(body.salesforceObject || 'Opportunity').trim(),
        targetRelease: String(body.targetRelease || "Summer '26").trim(),
        priority: (['Critical', 'High', 'Medium', 'Low'].includes(body.priority)
          ? body.priority
          : 'High') as JiraStory['priority'],
        status: 'Ready for QA',
        labels: Array.isArray(body.labels)
          ? body.labels.map(String)
          : ['custom-story', 'salesforce-lwc'],
        snapshotId: String(body.snapshotId || store.getSnapshots()[0]?.id || 'snap-lead-convert'),
        source: 'custom',
      };
      store.addStory(story);
      return res.status(201).json({ story });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create Jira story.',
      });
    }
  });

  // 4. Playwright MCP routes
  app.post('/api/mcp/playwright/action', (req, res) => {
    try {
      const { snapshotId, tool, ref, value } = req.body ?? {};
      const allowedTools = [
        'browser_navigate',
        'browser_snapshot',
        'browser_click',
        'browser_type',
      ];
      if (!allowedTools.includes(tool)) {
        return res.status(400).json({ error: 'Invalid Playwright MCP tool name.' });
      }
      const result = executePlaywrightMcpAction({
        snapshotId: String(snapshotId || ''),
        tool,
        ref: typeof ref === 'string' ? ref : undefined,
        value: typeof value === 'string' ? value : undefined,
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Playwright MCP action failed.',
      });
    }
  });

  app.post('/api/snapshots', (req, res) => {
    try {
      const { screenName, salesforceObject, url, ariaTree } = req.body ?? {};
      if (!screenName || !ariaTree) {
        return res
          .status(400)
          .json({ error: 'Screen name and Playwright ARIA snapshot YAML are required.' });
      }
      const cleanAria = String(ariaTree).slice(0, 40_000);
      const snapshot: PlaywrightSnapshot = {
        id: `snap-custom-${Date.now()}`,
        screenName: String(screenName).trim(),
        salesforceObject: String(salesforceObject || 'Custom Object').trim(),
        url: String(url || '/lightning/page/home').trim(),
        ariaTree: cleanAria,
        lwcComponents: ['custom-lwc-component', 'lightning-input', 'lightning-button'],
        knownFailureModes: ['Custom uploaded @playwright/mcp ARIA accessibility snapshot.'],
        locatorMappings: parseAriaTreeToLocators(cleanAria),
      };
      store.addSnapshot(snapshot);
      return res.status(201).json({ snapshot });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save snapshot.',
      });
    }
  });

  // 5. 3-Stage Hybrid RAG routes
  app.post('/api/rag/search', async (req, res) => {
    try {
      const query = String(req.body?.query || '').trim();
      if (!query) {
        return res.status(400).json({ error: 'Search query is required.' });
      }
      const category = (req.body?.category || 'all') as RagCategory | 'all';
      const topK = Math.min(12, Math.max(1, Number(req.body?.topK) || 6));
      const useReranker = req.body?.useReranker !== false;

      const results = await hybridRagSearch({ query, category, topK, useReranker });
      return res.json({ results, embeddingModel: EMBEDDING_MODEL, useReranker });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Hybrid RAG search failed.',
      });
    }
  });

  app.post('/api/rag/documents', async (req, res) => {
    try {
      const { title, category, content, salesforceObject, release, sourceFile } =
        req.body ?? {};
      const validCats: RagCategory[] = [
        'schemas_lwc',
        'docs_poms',
        'failure_memory',
        'flows_apex_rules',
      ];
      if (!title || !content || !validCats.includes(category)) {
        return res
          .status(400)
          .json({ error: 'Valid title, category, and content are required.' });
      }
      const safeContent = String(content).slice(0, 50_000);
      const indexed = await indexRagDocument({
        id: `rag-user-${Date.now()}`,
        title: String(title).trim(),
        category,
        content: safeContent,
        metadata: {
          salesforceObject: String(salesforceObject || 'Global').trim(),
          release: String(release || "Summer '26").trim(),
          sourceFile: String(sourceFile || 'uploaded-doc.md').trim(),
          tags: [category, String(salesforceObject || 'salesforce')],
        },
        createdAt: new Date().toISOString(),
        autoLearned: false,
      });
      const { embedding: _e, ...cleanDoc } = indexed;
      return res.status(201).json({ document: cleanDoc });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to embed and index document.',
      });
    }
  });

  app.delete('/api/rag/documents/:id', (req, res) => {
    const deleted = store.deleteRagDoc(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    return res.json({ deleted: true });
  });

  // 6. Self-Learning Learner Agent routes
  app.post('/api/learner/rules/:id/toggle', (req, res) => {
    const updated = store.togglePreventionRule(req.params.id);
    if (!updated) {
      return res.status(404).json({ error: 'Prevention rule not found.' });
    }
    const { embedding: _e, ...clean } = updated;
    const { universalFiles, universalLintAudit } = buildUniversalSnapshot();
    return res.json({ rule: clean, universalFiles, universalLintAudit });
  });

  app.post('/api/learner/teach', async (req, res) => {
    try {
      const {
        sourceIssueRef,
        salesforceObject,
        releaseCaptured,
        issueSummary,
        errorTrace,
        fixDetails,
      } = req.body ?? {};
      if (!issueSummary || !salesforceObject) {
        return res
          .status(400)
          .json({ error: 'Salesforce Object and Issue Summary are required.' });
      }
      const result = await synthesizePreventionRule({
        sourceIssueRef: String(sourceIssueRef || `INC-${Date.now().toString().slice(-4)}`).trim(),
        salesforceObject: String(salesforceObject).trim(),
        releaseCaptured: String(releaseCaptured || "Summer '26").trim(),
        issueSummary: String(issueSummary).trim(),
        errorTrace: String(errorTrace || issueSummary).trim(),
        fixDetails: String(
          fixDetails || 'Prevent via role-based POM locator guardrail and boundary assertion.'
        ).trim(),
      });
      const { universalFiles, universalLintAudit } = buildUniversalSnapshot();
      return res.status(201).json({ ...result, universalFiles, universalLintAudit });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Learner Agent failed to synthesize rule.',
      });
    }
  });

  // 7. 7-Agent Orchestrator SSE Pipeline (Phase A or Full)
  app.post('/api/pipeline/run', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const body = req.body ?? {};
      const envProfile: SfEnvProfile = ['dev', 'qa', 'uat'].includes(body.envProfile)
        ? body.envProfile
        : 'qa';
      const payload: RunRequestPayload = {
        storyKey: String(body.storyKey || 'SFQA-101'),
        targetRelease: String(body.targetRelease || "Summer '26"),
        envProfile,
        language: body.language === 'js' ? 'js' : 'ts',
        personas:
          Array.isArray(body.personas) && body.personas.length
            ? body.personas
            : ['System Admin', 'Sales Rep'],
        useReranker: body.useReranker !== false,
        maxHealRetries: Math.min(5, Math.max(1, Number(body.maxHealRetries) || 3)),
        failureDrill: [
          'auto_lwc_strict_mode',
          'auto_combobox_timing',
          'product_defect_triage',
          'clean_pass',
        ].includes(body.failureDrill)
          ? body.failureDrill
          : 'auto_lwc_strict_mode',
        pauseAfterPlan: Boolean(body.pauseAfterPlan),
      };

      await runMultiAgentPipeline(payload, sendEvent);
      res.end();
    } catch (err) {
      sendEvent('error', {
        message: err instanceof Error ? err.message : 'Pipeline execution failed.',
      });
      res.end();
    }
  });

  // 8. Resume Pipeline from Human-in-the-Loop Plan Review Checkpoint (Phase B)
  app.post('/api/pipeline/resume', async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const checkpointId = String(req.body?.checkpointId || '').trim();
      const editedPlan = req.body?.editedPlan as TestPlan | undefined;
      if (!checkpointId || !editedPlan || !Array.isArray(editedPlan.testCases)) {
        sendEvent('error', {
          message: 'Valid checkpointId and editedPlan with testCases are required.',
        });
        res.end();
        return;
      }

      await resumePipelineFromPlan(checkpointId, editedPlan, sendEvent);
      res.end();
    } catch (err) {
      sendEvent('error', {
        message: err instanceof Error ? err.message : 'Failed to resume pipeline from plan.',
      });
      res.end();
    }
  });

  // 9. ReportingLabs Single-File HTML / JSON / JUnit XML Export
  app.get('/api/reports/:runId/export', (req, res) => {
    const run = store.getRuns().find((r) => r.id === req.params.runId);
    if (!run || !run.report) {
      return res.status(404).json({ error: 'Execution report not found.' });
    }
    const format = String(req.query.format || 'html').toLowerCase();

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="forcegrid-${run.storyKey.toLowerCase()}-report.json"`
      );
      return res.send(
        JSON.stringify(
          {
            report: run.report,
            triageVerdict: run.triageVerdict,
            reviewerVerdict: run.reviewerVerdict,
            traceSpans: run.traceSpans,
          },
          null,
          2
        )
      );
    }

    if (format === 'junit') {
      const cases = run.testPlan?.testCases ?? [];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="ForceGrid Universal Salesforce Playwright — ${escapeXml(run.storyKey)}" tests="${run.report.totalTests}" failures="${run.report.failedCount}" time="${(run.report.totalDurationMs / 1000).toFixed(2)}">
  <testsuite name="${escapeXml(run.storyKey)} (${escapeXml(run.targetRelease)} · ${escapeXml(run.envProfile.toUpperCase())})" tests="${run.report.totalTests}" failures="${run.report.failedCount}">
${cases
  .map(
    (tc) => `    <testcase classname="${escapeXml(run.storyKey)}" name="${escapeXml(`[${tc.id}] ${tc.title}`)}" time="${((tc.durationMs ?? 1200) / 1000).toFixed(2)}">${
      tc.status === 'blocked_by_bug' || tc.status === 'failed'
        ? `\n      <failure message="${escapeXml(run.report?.jiraBugDraft?.summary || 'Test failed')}"/>\n    `
        : ''
    }</testcase>`
  )
  .join('\n')}
  </testsuite>
</testsuites>`;
      res.setHeader('Content-Type', 'application/xml');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="forcegrid-${run.storyKey.toLowerCase()}-junit.xml"`
      );
      return res.send(xml);
    }

    // Self-contained single-file ReportingLabs-style HTML report
    const cases = run.testPlan?.testCases ?? [];
    const spans = run.traceSpans ?? [];
    const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ReportingLabs — ${escapeHtml(run.storyKey)} (${escapeHtml(run.envProfile.toUpperCase())})</title>
<style>
  body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:#0B1120; color:#F1F5F9; padding:32px; }
  .wrap { max-width:1100px; margin:0 auto; }
  h1 { font-size:24px; margin:0 0 8px; }
  h2 { font-size:16px; margin:24px 0 10px; color:#E2E8F0; }
  .meta { color:#94A3B8; font-size:13px; margin-bottom:24px; }
  .grid { display:grid; grid-template-columns:repeat(4,1fr); gap:16px; margin-bottom:24px; }
  .stat { background:#151E32; border:1px solid #1E293B; border-radius:6px; padding:16px; }
  .stat .label { color:#94A3B8; font-size:12px; }
  .stat .val { font-size:26px; font-weight:700; margin-top:4px; font-variant-numeric:tabular-nums; }
  table { width:100%; border-collapse:collapse; background:#0F172A; border:1px solid #1E293B; border-radius:6px; overflow:hidden; margin-bottom:20px; }
  th, td { text-align:left; padding:10px 14px; border-bottom:1px solid #1E293B; font-size:13px; }
  th { background:#151E32; color:#94A3B8; font-weight:600; }
  .pass { color:#22C55E; } .heal { color:#38BDF8; } .fail { color:#EF4444; } .warn { color:#F59E0B; }
  pre { background:#0B1120; border:1px solid #1E293B; padding:14px; border-radius:6px; overflow:auto; font-size:12px; color:#CBD5E1; }
</style>
</head>
<body>
<div class="wrap">
  <h1>ReportingLabs Execution Report — ${escapeHtml(run.storyKey)}: ${escapeHtml(run.storySummary)}</h1>
  <div class="meta">Environment: ${escapeHtml(run.envProfile.toUpperCase())} · Release: ${escapeHtml(run.targetRelease)} · Trace ID: ${escapeHtml(run.traceId || run.id)} · Triage: ${escapeHtml(run.triageVerdict?.classification || 'N/A')} · Reviewer Gate: ${escapeHtml(run.reviewerVerdict?.decision || 'N/A')} · Executed: ${escapeHtml(run.report.executedAt)}</div>
  <div class="grid">
    <div class="stat"><div class="label">Passed</div><div class="val pass">${run.report.passedCount}</div></div>
    <div class="stat"><div class="label">POM Self-Healed</div><div class="val heal">${run.report.healedCount}</div></div>
    <div class="stat"><div class="label">Failed / Defect</div><div class="val fail">${run.report.failedCount}</div></div>
    <div class="stat"><div class="label">Preventive Guards</div><div class="val">${run.report.preventiveGuardsInjected}</div></div>
  </div>
  <h2>Test Scenarios</h2>
  <table>
    <thead><tr><th>ID</th><th>Title</th><th>Tags</th><th>Persona</th><th>Status</th><th>Duration</th></tr></thead>
    <tbody>
      ${cases
        .map(
          (tc) =>
            `<tr><td>${escapeHtml(tc.id)}</td><td>${escapeHtml(tc.title)}</td><td>${escapeHtml((tc.tags ?? []).join(' '))}</td><td>${escapeHtml(tc.persona)}</td><td class="${tc.status === 'passed' ? 'pass' : tc.status === 'healed' ? 'heal' : 'fail'}">${escapeHtml(tc.status || 'passed')}</td><td>${((tc.durationMs ?? 1200) / 1000).toFixed(2)}s</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  ${
    spans.length
      ? `<h2>7-Agent Trace Waterfall</h2>
  <table>
    <thead><tr><th>Agent</th><th>Status</th><th>Duration</th><th>Metadata</th></tr></thead>
    <tbody>
      ${spans
        .map(
          (s) =>
            `<tr><td>${escapeHtml(s.agent)}</td><td>${escapeHtml(s.status)}</td><td>${(s.durationMs / 1000).toFixed(2)}s</td><td>${escapeHtml(JSON.stringify(s.metadata))}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>`
      : ''
  }
  ${
    run.healingAttempts.length
      ? `<h2>Triage &amp; POM-Scoped Healer Diff</h2>${run.healingAttempts
          .map(
            (h) =>
              `<p><strong>${escapeHtml(h.classification)}</strong> (${escapeHtml(h.targetFile)}) — ${escapeHtml(h.rootCauseAnalysis)}</p><pre>- ${escapeHtml(h.brokenSnippet)}\n+ ${escapeHtml(h.healedSnippet)}</pre>`
          )
          .join('')}`
      : ''
  }
</div>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="reporting-labs-${run.storyKey.toLowerCase()}.html"`
    );
    return res.send(html);
  });

  // Vite dev middleware vs static production dist
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ForceGrid Studio listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ForceGrid server:', err);
  process.exit(1);
});
