import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const REASONING_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
export const RERANK_MODEL = 'gemini-4-hydrogen';
export const EMBEDDING_MODEL = 'gemini-embedding-2';

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check Settings > Secrets to verify your Gemini API key.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 600
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isNonRetryable =
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('400') ||
        msg.includes('403') ||
        msg.includes('404');
      if (isNonRetryable || attempt === maxAttempts) {
        throw error;
      }
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

export async function generateStructuredJson<T>(options: {
  prompt: string;
  systemInstruction: string;
  responseSchema: Record<string, unknown>;
  thinkingLevel?: ThinkingLevel;
  model?: string;
}): Promise<T> {
  const ai = getGeminiClient();
  const model = options.model || REASONING_MODEL;

  const response = await withRetry(() =>
    ai.models.generateContent({
      model,
      contents: options.prompt,
      config: {
        systemInstruction: options.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: options.responseSchema as never,
        thinkingConfig: {
          thinkingLevel: options.thinkingLevel ?? ThinkingLevel.MEDIUM,
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error(`Model ${model} returned an empty response.`);
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    // Strip markdown fences if any model returned them
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    return JSON.parse(cleaned) as T;
  }
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const ai = getGeminiClient();

  const result = await withRetry(() =>
    ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts,
    })
  );

  const embeddings = result.embeddings ?? [];
  if (embeddings.length !== texts.length) {
    throw new Error(
      `Embedding mismatch: expected ${texts.length} vectors from ${EMBEDDING_MODEL}, received ${embeddings.length}.`
    );
  }
  return embeddings.map((e) => e.values ?? []);
}
