/**
 * The texts both editors show for a check or a fix. They live in `data/messages.json` so that the VS Code
 * extension and the JetBrains plugin read the same words.
 */
import raw from '../data/messages.json';

/** How serious a finding is. Each editor maps the three to its own levels. */
export type Level = 'error' | 'warning' | 'hint';

/**
 * The ids in `data/messages.json`. Written out, not derived from the file, so that the package's declarations
 * do not depend on a JSON file; a test keeps the two the same.
 */
export const MESSAGE_IDS = [
  'edge-operator.directed',
  'edge-operator.undirected',
  'unknown-attribute',
  'misplaced-attribute',
  'invalid-value',
  'invalid-color',
  'fix.replace',
] as const;

export type MessageId = (typeof MESSAGE_IDS)[number];

interface MessageEntry {
  /** The check's code. A text that is not a finding (a fix's title) has none. */
  code?: string;
  level?: string;
  text: string;
}

const ENTRIES: Readonly<Record<string, MessageEntry>> = raw;
const PLACEHOLDER = /\{(\d+)\}/g;

function entry(id: MessageId): MessageEntry {
  const found = ENTRIES[id];
  if (found === undefined) throw new Error(`Unknown message id "${id}"`);
  return found;
}

/** The text of message `id`, with `{0}`, `{1}`, ... replaced by `args`. */
export function message(id: MessageId, ...args: string[]): string {
  return entry(id).text.replace(PLACEHOLDER, (_match, digits: string) => {
    const value = args[Number(digits)];
    if (value === undefined) throw new Error(`Message "${id}" needs argument ${digits}`);
    return value;
  });
}
