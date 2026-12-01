import { ThinkingLevel, Type } from '@google/genai';
import {
  HybridSearchResult,
  PreventionRule,
  RagCategory,
  RagDocument,
} from '../types/forcegrid.ts';
import { embedTexts, generateStructuredJson, RERANK_MODEL } from './gemini.ts';
import { store } from './store.ts';

function tokenize(text: string): string[] {
  // Split while preserving Salesforce API names, dot paths, and camelCase pieces
  const expanded = text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_\-/.:()[\]{}"'`,;]/g, ' ')
    .toLowerCase();
  return expanded
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function computeBm25Scores(query: string, corpusTexts: string[]): number[] {
  const queryTerms = tokenize(query);
  if (queryTerms.length === 0 || corpusTexts.length === 0) {
    return corpusTexts.map(() => 0);
  }

  const docsTokens = corpusTexts.map((t) => tokenize(t));
  const avgDocLen =
    docsTokens.reduce((sum, toks) => sum + toks.length, 0) / Math.max(1, docsTokens.length);
  const N = docsTokens.length;
  const k1 = 1.5;
  const b = 0.75;

  const df = new Map<string, number>();
  for (const term of new Set(queryTerms)) {
    let count = 0;
    for (const toks of docsTokens) {
      if (toks.includes(term)) count += 1;
    }
    df.set(term, count);
  }

  return docsTokens.map((toks) => {
    const tf = new Map<string, number>();
    for (const tok of toks) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
    let score = 0;
    for (const term of queryTerms) {
      const freq = tf.get(term) ?? 0;
      if (freq === 0) continue;
      const docFreq = df.get(term) ?? 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const num = freq * (k1 + 1);
      const den = freq + k1 * (1 - b + (b * toks.length) / Math.max(1, avgDocLen));
      score += idf * (num / den);
    }
    return score;
  });
}

function stripEmbedding<T extends { embedding?: number[] }>(item: T): Omit<T, 'embedding'> {
  const copy = { ...item };
  delete copy.embedding;
  return copy;
}

export async function ensureDocEmbeddings(): Promise<void> {
  const docs = store.getRagDocs();
  const missing = docs.filter((d) => !d.embedding || d.embedding.length === 0);
  if (missing.length === 0) return;

  const texts = missing.map(
    (d) =>
      `${d.title}\nCategory: ${d.category}\nObject: ${d.metadata.salesforceObject ?? 'General'}\n${d.content}`
  );
  const vectors = await embedTexts(texts);
  missing.forEach((doc, idx) => {
    doc.embedding = vectors[idx];
  });
  store.persist();
}

export async function ensureRuleEmbeddings(): Promise<void> {
  const rules = store.getPreventionRules();
  const missing = rules.filter((r) => !r.embedding || r.embedding.length === 0);
  if (missing.length === 0) return;

  const texts = missing.map(
    (r) =>
      `${r.title}\nObjects: ${r.affectedObjects.join(', ')}\nCategory: ${r.rootCauseCategory}\n${r.summary}\n${r.preventiveTestCaseTemplate}\n${r.locatorGuardrail}`
  );
  const vectors = await embedTexts(texts);
  missing.forEach((rule, idx) => {
    rule.embedding = vectors[idx];
  });
  store.persist();
}

export async function indexRagDocument(doc: RagDocument): Promise<RagDocument> {
  const [vector] = await embedTexts([
    `${doc.title}\nCategory: ${doc.category}\nObject: ${doc.metadata.salesforceObject ?? 'General'}\n${doc.content}`,
  ]);
  doc.embedding = vector;
  return store.addRagDoc(doc);
}

export async function indexPreventionRule(rule: PreventionRule): Promise<PreventionRule> {
  const [vector] = await embedTexts([
    `${rule.title}\nObjects: ${rule.affectedObjects.join(', ')}\nCategory: ${rule.rootCauseCategory}\n${rule.summary}\n${rule.preventiveTestCaseTemplate}\n${rule.locatorGuardrail}`,
  ]);
  rule.embedding = vector;
  return store.addPreventionRule(rule);
}

export async function hybridRagSearch(options: {
  query: string;
  category?: RagCategory | 'all';
  topK?: number;
  useReranker?: boolean;
}): Promise<HybridSearchResult[]> {
  const { query, category = 'all', topK = 6, useReranker = true } = options;
  await ensureDocEmbeddings();

  const allDocs = store.getRagDocs();
  const filtered =
    category === 'all' ? allDocs : allDocs.filter((d) => d.category === category);
  if (filtered.length === 0) return [];

  // Stage 1: Dense vector similarity via gemini-embedding-2
  const [queryVec] = await embedTexts([query]);
  const vectorScores = filtered.map((d) =>
    cosineSimilarity(queryVec, d.embedding ?? [])
  );

  // Stage 2: Pure-TS BM25 lexical scoring
  const corpusTexts = filtered.map(
    (d) =>
      `${d.title} ${d.metadata.salesforceObject ?? ''} ${(d.metadata.tags ?? []).join(' ')} ${d.content}`
  );
  const bm25Scores = computeBm25Scores(query, corpusTexts);

  // Reciprocal Rank Fusion (RRF, k = 60)
  const vectorOrder = filtered
    .map((_, idx) => idx)
    .sort((a, b) => vectorScores[b] - vectorScores[a]);
  const bm25Order = filtered
    .map((_, idx) => idx)
    .sort((a, b) => bm25Scores[b] - bm25Scores[a]);

  const vectorRank = new Map<number, number>();
  vectorOrder.forEach((docIdx, rank) => vectorRank.set(docIdx, rank + 1));
  const bm25Rank = new Map<number, number>();
  bm25Order.forEach((docIdx, rank) => bm25Rank.set(docIdx, rank + 1));

  const RRF_K = 60;
  const maxBm25 = Math.max(0.0001, ...bm25Scores);

  let candidates: HybridSearchResult[] = filtered.map((doc, idx) => {
    const rrf =
      1 / (RRF_K + (vectorRank.get(idx) ?? filtered.length)) +
      1 / (RRF_K + (bm25Rank.get(idx) ?? filtered.length));
    return {
      document: stripEmbedding(doc),
      vectorScore: Number(Math.max(0, vectorScores[idx]).toFixed(4)),
      bm25Score: Number((bm25Scores[idx] / maxBm25).toFixed(4)),
      rrfScore: Number(rrf.toFixed(5)),
      finalScore: Number(rrf.toFixed(5)),
    };
  });

  candidates.sort((a, b) => b.rrfScore - a.rrfScore);
  const rerankPool = candidates.slice(0, Math.min(10, candidates.length));

  // Stage 3: Gemini Semantic Cross-Reranker (replaces heavy transformers.js runtime)
  if (useReranker && rerankPool.length > 1) {
    try {
      const rerankResponse = await generateStructuredJson<{
        rankings: Array<{ id: string; score: number; rationale: string }>;
      }>({
        model: RERANK_MODEL,
        thinkingLevel: ThinkingLevel.LOW,
        systemInstruction:
          'You are a precision semantic reranker for a Salesforce Playwright QA Automation RAG engine. Score each candidate chunk from 0 to 100 based on direct utility for writing, verifying, or healing Salesforce Lightning Playwright tests for the query. Keep each rationale concise (under 18 words).',
        prompt: `QUERY:\n${query}\n\nCANDIDATE CHUNKS:\n${rerankPool
          .map(
            (c) =>
              `[ID: ${c.document.id}] (${c.document.category}) ${c.document.title}\n${c.document.content.slice(0, 420)}`
          )
          .join('\n---\n')}`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rankings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  score: { type: Type.NUMBER },
                  rationale: { type: Type.STRING },
                },
                required: ['id', 'score', 'rationale'],
              },
            },
          },
          required: ['rankings'],
        },
      });

      const scoreMap = new Map(
        rerankResponse.rankings.map((r) => [r.id, r])
      );

      for (const item of rerankPool) {
        const hit = scoreMap.get(item.document.id);
        if (hit) {
          const normalized = Math.max(0, Math.min(100, Math.round(hit.score)));
          item.rerankScore = normalized;
          item.rerankRationale = hit.rationale;
          item.finalScore = Number((normalized / 100).toFixed(4));
        }
      }

      rerankPool.sort((a, b) => (b.rerankScore ?? 0) - (a.rerankScore ?? 0));
      return rerankPool.slice(0, topK);
    } catch (err) {
      console.warn('Gemini semantic reranker fell back to RRF ranking:', err);
    }
  }

  return rerankPool.slice(0, topK);
}

export async function recallPreventionRules(
  query: string,
  salesforceObject: string,
  topK = 4
): Promise<Omit<PreventionRule, 'embedding'>[]> {
  await ensureRuleEmbeddings();
  const activeRules = store.getPreventionRules().filter((r) => r.active);
  if (activeRules.length === 0) return [];

  const [queryVec] = await embedTexts([`${salesforceObject} ${query}`]);
  const corpus = activeRules.map(
    (r) =>
      `${r.title} ${r.affectedObjects.join(' ')} ${r.summary} ${r.locatorGuardrail}`
  );
  const bm25 = computeBm25Scores(`${salesforceObject} ${query}`, corpus);
  const maxBm25 = Math.max(0.0001, ...bm25);

  const objLower = salesforceObject.toLowerCase();

  const scored = activeRules.map((rule, idx) => {
    const vecSim = cosineSimilarity(queryVec, rule.embedding ?? []);
    const objectBoost = rule.affectedObjects.some(
      (o) => objLower.includes(o.toLowerCase()) || o.toLowerCase().includes(objLower)
    )
      ? 0.25
      : 0;
    const score = vecSim * 0.65 + (bm25[idx] / maxBm25) * 0.35 + objectBoost;
    return { rule, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((s) => stripEmbedding(s.rule));
}
