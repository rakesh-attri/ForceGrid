import {
  AriaLocatorMapping,
  JiraStory,
  McpToolTrace,
  PlaywrightSnapshot,
} from '../types/forcegrid.ts';
import { store } from './store.ts';

function isSafeExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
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

export function isLiveJiraConfigured(): boolean {
  const url = process.env.JIRA_URL?.trim() ?? '';
  const email = process.env.JIRA_EMAIL?.trim() ?? '';
  const token = process.env.JIRA_API_TOKEN?.trim() ?? '';
  return Boolean(url && email && token && isSafeExternalHttpsUrl(url));
}

export async function jiraSearchIssuesUsingJql(jql: string): Promise<{
  stories: JiraStory[];
  trace: McpToolTrace;
  mode: 'live-jira' | 'sandbox';
}> {
  const started = Date.now();
  const cleanJql = jql.trim();

  if (isLiveJiraConfigured()) {
    const baseUrl = process.env.JIRA_URL!.trim().replace(/\/+$/, '');
    const email = process.env.JIRA_EMAIL!.trim();
    const token = process.env.JIRA_API_TOKEN!.trim();
    const authHeader = Buffer.from(`${email}:${token}`).toString('base64');

    const res = await fetch(
      `${baseUrl}/rest/api/3/search/jql?jql=${encodeURIComponent(cleanJql || 'ORDER BY updated DESC')}&maxResults=12`,
      {
        headers: {
          Authorization: `Basic ${authHeader}`,
          Accept: 'application/json',
        },
      }
    );

    if (res.ok) {
      const payload = (await res.json()) as {
        issues?: Array<{
          key: string;
          fields?: {
            summary?: string;
            description?: unknown;
            priority?: { name?: string };
            status?: { name?: string };
            labels?: string[];
          };
        }>;
      };
      const mapped: JiraStory[] = (payload.issues ?? []).map((issue) => ({
        key: issue.key,
        summary: issue.fields?.summary ?? 'Untitled Jira Story',
        description:
          typeof issue.fields?.description === 'string'
            ? issue.fields.description
            : JSON.stringify(issue.fields?.description ?? ''),
        acceptanceCriteria: [
          'Verify primary Salesforce Lightning flow from Jira issue description.',
          'Validate role-based permissions and field-level security.',
        ],
        salesforceObject: 'Lead / Opportunity',
        targetRelease: "Summer '26",
        priority: (issue.fields?.priority?.name as JiraStory['priority']) || 'High',
        status: 'Ready for QA',
        labels: issue.fields?.labels ?? ['jira-live'],
        snapshotId: store.getSnapshots()[0]?.id ?? 'snap-lead-convert',
        source: 'live-jira',
      }));

      return {
        stories: mapped,
        mode: 'live-jira',
        trace: {
          id: `mcp-${Date.now()}`,
          server: 'jira-mcp',
          tool: 'searchJiraIssuesUsingJql',
          arguments: { jql: cleanJql || 'ORDER BY updated DESC' },
          resultSummary: `Fetched ${mapped.length} live Jira issue(s) via Atlassian REST API v3.`,
          durationMs: Date.now() - started,
          timestamp: new Date().toISOString(),
        },
      };
    }
  }

  // Built-in Salesforce Jira Sandbox JQL matching
  const all = store.getStories();
  const q = cleanJql.toLowerCase();
  const matched = !q
    ? all
    : all.filter((s) => {
        const hay =
          `${s.key} ${s.summary} ${s.description} ${s.salesforceObject} ${s.targetRelease} ${s.priority} ${s.labels.join(' ')}`.toLowerCase();
        const keyMatch = q.match(/sfqa-\d+/i);
        if (keyMatch) return s.key.toLowerCase() === keyMatch[0].toLowerCase();
        // Match individual meaningful tokens from JQL
        const tokens = q
          .replace(/project|status|priority|labels|and|or|=|~|in|order|by|desc|asc|["'()]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2);
        if (tokens.length === 0) return true;
        return tokens.some((tok) => hay.includes(tok));
      });

  return {
    stories: matched,
    mode: 'sandbox',
    trace: {
      id: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      server: 'jira-mcp',
      tool: 'searchJiraIssuesUsingJql',
      arguments: { jql: cleanJql || 'project = SFQA ORDER BY priority DESC' },
      resultSummary: `Matched ${matched.length} Salesforce story record(s) from Jira MCP backlog.`,
      durationMs: Math.max(18, Date.now() - started),
      timestamp: new Date().toISOString(),
    },
  };
}

export function jiraGetIssue(storyKey: string): {
  story: JiraStory | undefined;
  trace: McpToolTrace;
} {
  const started = Date.now();
  const story = store
    .getStories()
    .find((s) => s.key.toLowerCase() === storyKey.toLowerCase());

  return {
    story,
    trace: {
      id: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      server: 'jira-mcp',
      tool: 'getJiraIssue',
      arguments: { issueIdOrKey: storyKey },
      resultSummary: story
        ? `Retrieved ${story.key}: "${story.summary}" (${story.acceptanceCriteria.length} acceptance criteria).`
        : `Issue ${storyKey} not found.`,
      durationMs: Math.max(14, Date.now() - started),
      timestamp: new Date().toISOString(),
    },
  };
}

export function parseAriaTreeToLocators(ariaTree: string): AriaLocatorMapping[] {
  const mappings: AriaLocatorMapping[] = [];
  const lines = ariaTree.split('\n');
  const lineRegex =
    /-\s+(button|textbox|combobox|option|radio|checkbox|link|heading|searchbox|spinbutton|alert|status|dialog|tabpanel)\s+"([^"]+)"(?:\s+\[[^\]]+\])*?\s*\[ref=(e\d+)\]/i;

  for (const line of lines) {
    const m = line.match(lineRegex);
    if (!m) continue;
    const role = m[1].toLowerCase();
    const name = m[2];
    const ref = m[3];
    const exactSuffix =
      role === 'button' || role === 'option' ? ', exact: true' : '';
    const lwcMap: Record<string, string> = {
      button: 'lightning-button',
      textbox: 'lightning-input',
      combobox: 'lightning-combobox',
      spinbutton: 'lightning-input[type=number]',
      alert: 'slds-notify_alert',
      status: 'force-toast-message',
      dialog: 'lightning-modal',
      option: 'lightning-base-combobox-item',
    };
    mappings.push({
      ref,
      role,
      name,
      lwcTag: lwcMap[role] ?? 'lwc-component',
      playwrightLocator: `page.getByRole('${role}', { name: '${name.replace(/'/g, "\\'")}'${exactSuffix} })`,
      note:
        role === 'button'
          ? 'Exact accessible name prevents Playwright strict-mode sibling collisions.'
          : role === 'combobox'
            ? 'Click combobox, then select teleported option via page.getByRole("option").'
            : 'Native ARIA role pierces open LWC Shadow DOM automatically.',
    });
  }
  return mappings;
}

export function executePlaywrightMcpAction(options: {
  snapshotId: string;
  tool: 'browser_navigate' | 'browser_snapshot' | 'browser_click' | 'browser_type';
  ref?: string;
  value?: string;
}): {
  snapshot: PlaywrightSnapshot;
  trace: McpToolTrace;
  resolvedLocator?: string;
  observation: string;
} {
  const started = Date.now();
  const snapshots = store.getSnapshots();
  const snapshot =
    snapshots.find((s) => s.id === options.snapshotId) ?? snapshots[0];

  let resolvedLocator: string | undefined;
  let observation = '';

  if (options.tool === 'browser_navigate') {
    observation = `Navigated via headless ECA frontdoor session to ${snapshot.url}. Lightning Experience shell hydrated (${snapshot.lwcComponents.length} LWC components detected).`;
  } else if (options.tool === 'browser_snapshot') {
    observation = `Captured ARIA accessibility snapshot for "${snapshot.screenName}" (${snapshot.locatorMappings.length} semantic interactive refs mapped).`;
  } else if (options.tool === 'browser_click' || options.tool === 'browser_type') {
    const parsed = snapshot.locatorMappings.length
      ? snapshot.locatorMappings
      : parseAriaTreeToLocators(snapshot.ariaTree);
    const hit = parsed.find((m) => m.ref === options.ref) ?? parsed[0];
    resolvedLocator = hit?.playwrightLocator;
    observation = hit
      ? `${options.tool === 'browser_click' ? 'Clicked' : `Typed "${options.value ?? ''}" into`} [${hit.ref}] ${hit.role} "${hit.name}" (${hit.lwcTag}). Resolved semantic locator: ${hit.playwrightLocator}`
      : `Executed ${options.tool} on ${snapshot.screenName}.`;
  }

  return {
    snapshot,
    resolvedLocator,
    observation,
    trace: {
      id: `mcp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      server: 'playwright-mcp',
      tool: options.tool,
      arguments: {
        ...(options.tool === 'browser_navigate' ? { url: snapshot.url } : {}),
        ...(options.ref ? { ref: options.ref } : {}),
        ...(options.value ? { text: options.value } : {}),
      },
      resultSummary: observation,
      durationMs: Math.max(24, Date.now() - started),
      timestamp: new Date().toISOString(),
    },
  };
}
