/**
 * The DOT language as the editors see it. The VS Code extension bundles this package; the JetBrains plugin
 * has the same rules in Kotlin and reads this package's `data/` and `fixtures/` folders.
 */
export { message, MESSAGE_IDS, type Level, type MessageId } from './messages.js';
export {
  attribute,
  table,
  type AttributeInfo,
  type AttributeStatus,
  type DotTable,
  type Place,
  type Rgba,
} from './table.js';
export { tokenAt, tokenize } from './lexer.js';
export { isTrivia, isUnterminated, KEYWORDS, TOKEN_TYPES, type Keyword, type Token, type TokenType } from './token.js';
export { MAX_NESTING, parse, type ParseResult } from './parser.js';
export { childNodes, isNode, NODE_KINDS, tokensOf, type NodeKind, type ParseError, type TreeChild, type TreeNode } from './tree.js';
export { idText, isHtmlId, quoteIfNeeded } from './ids.js';
export {
  buildModel,
  isClusterName,
  type AttributeSite,
  type DotModel,
  type EdgeOperator,
  type GraphKind,
  type NodeOccurrence,
} from './model.js';
export { distance, MAX_DISTANCE, nearest } from './distance.js';
export { colorForm, colorItems, type ColorForm, type ColorItem } from './color-forms.js';
export {
  diagnose,
  DIAGNOSTIC_CODES,
  fitsPlace,
  type DiagnoseOptions,
  type Diagnostic,
  type DiagnosticCode,
  type Fix,
} from './diagnostics.js';
export { completionsAt, COMPLETION_KINDS, type Completion, type CompletionKind } from './completion.js';
export { outline, OUTLINE_KINDS, type OutlineEntry, type OutlineKind } from './outline.js';
export { folds, type Fold } from './folding.js';
export {
  occurrencesAt,
  RENAME_ERRORS,
  renameEdits,
  type NodeOccurrences,
  type RenameError,
  type RenameResult,
  type TextEdit,
  type TextRange,
} from './nodes.js';
export { docsUrl, hoverAt, type Hover, type HoverFacts } from './hover.js';
export { colorOf, colorsIn, colorText, type ColorEntry } from './colors.js';
