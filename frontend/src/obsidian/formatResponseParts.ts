import type { Query } from '../conversation/conversationModels';
import type { ToolCallsType } from '../conversation/types';

function formatToolCalls(calls?: ToolCallsType[]): string {
  if (!calls || calls.length === 0) {
    return '_No tool calls in this response._\n';
  }
  return calls
    .map((call, i) => {
      const name = call.tool_name || call.action_name || `tool_${i + 1}`;
      const status = call.status ? ` (${call.status})` : '';
      const args =
        call.arguments !== undefined
          ? JSON.stringify(call.arguments, null, 2)
          : '';
      const result =
        call.result !== undefined
          ? JSON.stringify(call.result, null, 2)
          : call.error
            ? String(call.error)
            : '';
      const lines = [
        `### ${i + 1}. ${name}${status}`,
        '',
        args ? `#### Arguments\n\n\`\`\`json\n${args}\n\`\`\`\n` : '',
        result ? `#### Result\n\n\`\`\`\n${result}\n\`\`\`\n` : '',
      ];
      return lines.filter(Boolean).join('\n');
    })
    .join('\n');
}

function formatSources(
  sources?: Array<{ title?: string; text?: string; source?: string }>,
): string {
  if (!sources || sources.length === 0) {
    return '_No sources cited._\n';
  }
  return sources
    .map((s, i) => {
      const title = s.title || s.source || `Source ${i + 1}`;
      const body = s.text || '';
      return `### ${title}\n\n${body}\n`;
    })
    .join('\n');
}

function turnHeader(turn: number, query: Query): string {
  const when = new Date().toISOString();
  const prompt = (query.prompt || '').trim();
  const promptPreview =
    prompt.length > 400 ? `${prompt.slice(0, 400)}…` : prompt;
  return [
    `## Turn ${turn} — ${when}`,
    '',
    promptPreview ? `**User:** ${promptPreview}` : '',
    '',
  ]
    .filter((line, i, arr) => !(line === '' && arr[i - 1] === ''))
    .join('\n');
}

export type BuildNotesOptions = {
  /** 1-based turn index in this chat / Obsidian session */
  turn?: number;
};

/**
 * Map a completed chat query into Obsidian note title → markdown body.
 * Each body is a section suitable for appending into multi-turn notes.
 */
export function buildObsidianNotesFromQuery(
  query: Query,
  options: BuildNotesOptions = {},
): Record<string, string> {
  const turn = options.turn && options.turn > 0 ? options.turn : 1;
  const header = turnHeader(turn, query);
  const notes: Record<string, string> = {};

  // Always record the user message for this turn (appends as follow-ups)
  notes['Follow-ups'] = [
    header,
    query.prompt?.trim() || '_empty prompt_',
    '',
  ].join('\n');

  if (query.thought && query.thought.trim()) {
    notes['Reasoning'] = `${header}\n${query.thought.trim()}\n`;
  }

  if (query.response && query.response.trim()) {
    notes['Answer'] = `${header}\n${query.response.trim()}\n`;
  }

  if (query.tool_calls && query.tool_calls.length > 0) {
    notes['Tool Calls'] = `${header}\n${formatToolCalls(query.tool_calls)}\n`;
  }

  if (query.sources && query.sources.length > 0) {
    notes['Sources'] = `${header}\n${formatSources(
      query.sources as Array<{
        title?: string;
        text?: string;
        source?: string;
      }>,
    )}\n`;
  }

  if (query.error) {
    notes['Error'] = `${header}\n${String(query.error)}\n`;
  }

  notes['Chat Meta'] = [
    header,
    `- **Prompt length:** ${query.prompt?.length ?? 0}`,
    `- **Has answer:** ${Boolean(query.response)}`,
    `- **Tool calls:** ${query.tool_calls?.length ?? 0}`,
    query.error ? `- **Error:** ${query.error}` : '',
    '',
  ]
    .filter(Boolean)
    .join('\n');

  return notes;
}
