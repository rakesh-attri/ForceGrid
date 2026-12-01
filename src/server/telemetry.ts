import crypto from 'crypto';
import { AgentRole, AgentTraceSpan } from '../types/forcegrid.ts';

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isLangfuseConfigured(): boolean {
  const pub = process.env.LANGFUSE_PUBLIC_KEY?.trim() ?? '';
  const sec = process.env.LANGFUSE_SECRET_KEY?.trim() ?? '';
  const base = (process.env.LANGFUSE_BASEURL?.trim() || 'https://cloud.langfuse.com').replace(
    /\/+$/,
    ''
  );
  return Boolean(pub && sec && isSafeHttpsUrl(base));
}

export function createTraceId(): string {
  return `fg-${crypto.randomBytes(6).toString('hex')}`;
}

export function createSpan(options: {
  traceId: string;
  agent: AgentRole;
  status: AgentTraceSpan['status'];
  startedAtMs: number;
  metadata?: Record<string, string | number | boolean>;
}): AgentTraceSpan {
  return {
    traceId: options.traceId,
    spanId: `sp-${crypto.randomBytes(4).toString('hex')}`,
    agent: options.agent,
    status: options.status,
    startedAt: new Date(options.startedAtMs).toISOString(),
    durationMs: Math.max(12, Date.now() - options.startedAtMs),
    metadata: options.metadata ?? {},
  };
}

/**
 * Optional non-blocking Langfuse REST ingestion hook.
 * Zero overhead when LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY are unset.
 */
export async function exportTraceToLangfuse(options: {
  traceId: string;
  name: string;
  spans: AgentTraceSpan[];
  metadata: Record<string, unknown>;
}): Promise<boolean> {
  if (!isLangfuseConfigured()) return false;
  try {
    const base = (process.env.LANGFUSE_BASEURL?.trim() || 'https://cloud.langfuse.com').replace(
      /\/+$/,
      ''
    );
    const auth = Buffer.from(
      `${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`
    ).toString('base64');

    const batch = [
      {
        id: crypto.randomUUID(),
        type: 'trace-create',
        timestamp: new Date().toISOString(),
        body: {
          id: options.traceId,
          name: options.name,
          metadata: options.metadata,
        },
      },
      ...options.spans.map((sp) => ({
        id: crypto.randomUUID(),
        type: 'span-create',
        timestamp: sp.startedAt,
        body: {
          id: sp.spanId,
          traceId: options.traceId,
          name: `agent.${sp.agent}`,
          startTime: sp.startedAt,
          endTime: new Date(new Date(sp.startedAt).getTime() + sp.durationMs).toISOString(),
          metadata: { status: sp.status, ...sp.metadata },
        },
      })),
    ];

    const res = await fetch(`${base}/api/public/ingestion`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ batch }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
