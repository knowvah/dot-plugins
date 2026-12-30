import { describe, it, expect } from 'vitest';
import { compile } from '@mdx-js/mdx';
import remarkDot from './index.js';
import DotDiagram from './client.js';
import type { Root, Code } from 'mdast';

/** Two nodes, and an edge with a bend that no engine would choose. */
const POSITIONED_DOT = 'digraph { a [pos="0,0"]; b [pos="100,0"]; a -> b [pos="e,73,0 27,0 40,30 60,30 63,5"] }';
/**
 * That edge as it is drawn when the engine keeps the file's route, which only nop2 does.
 * Output of dot-engine 2.21.3. If an upgrade changes it, render POSITIONED_DOT with nop2 again.
 */
const KEPT_ROUTE = 'M54,-18C67,-48 87,-48 90,-23';

interface Attr {
  name: string;
  value: unknown;
}
interface JsxNode {
  type: string;
  name?: string;
  attributes?: Attr[];
  children?: { value?: string }[];
}

function codeNode(lang: string, value: string, meta?: string): Code {
  return { type: 'code', lang, meta: meta ?? null, value };
}
function transform(code: Code, options = {}): JsxNode {
  const tree: Root = { type: 'root', children: [code] };
  remarkDot(options)(tree);
  return tree.children[0] as unknown as JsxNode;
}
/** The JavaScript that the real MDX compiler makes of a fence. */
async function compileFence(info: string, body: string): Promise<string> {
  const source = `\`\`\`${info}\n${body}\n\`\`\`\n`;
  return String(await compile(source, { remarkPlugins: [remarkDot] }));
}
function attrOf(node: JsxNode, name: string): Attr | undefined {
  return node.attributes?.find((a) => a.name === name);
}

describe('remarkDot — build mode (default)', () => {
  it('renders a dot block to a static <div> with dangerouslySetInnerHTML', () => {
    const node = transform(codeNode('dot', 'digraph { a -> b }'));
    expect(node.type).toBe('mdxJsxFlowElement');
    expect(node.name).toBe('div');
    expect(attrOf(node, 'className')!.value).toBe('dot-diagram');
    const dih = attrOf(node, 'dangerouslySetInnerHTML')!
      .value as { value: string };
    expect(dih.value).toContain('<svg');
  });

  it('keeps the edge routes of the file with engine=nop2', async () => {
    const node = transform(codeNode('dot', POSITIONED_DOT, 'engine=nop2'));
    const dih = attrOf(node, 'dangerouslySetInnerHTML')!
      .value as { value: string };
    expect(dih.value).toContain(KEPT_ROUTE);
    // MDX does not read that text, but the syntax tree next to it.
    expect(await compileFence('dot engine=nop2', POSITIONED_DOT)).toContain(KEPT_ROUTE);
  });

  it('renders an error <div> for invalid DOT', () => {
    const node = transform(codeNode('dot', 'nope {{{'));
    expect(node.name).toBe('div');
    expect(attrOf(node, 'className')!.value).toBe('dot-diagram-error');
    expect(node.children?.[0]?.value).toBeTruthy();
  });

  it('renders an unknown engine as an error <div>, not a build crash', () => {
    // dot-engine 2.x throws a TypeError for an unregistered engine.
    const node = transform(codeNode('dot', 'digraph { a -> b }', 'engine=foo'));
    expect(attrOf(node, 'className')!.value).toBe('dot-diagram-error');
    expect(node.children?.[0]?.value).toContain('Received "foo"');
  });

  it('compiles cleanly through the real MDX pipeline', async () => {
    const out = String(
      await compile('```dot\ndigraph { a -> b }\n```\n', {
        remarkPlugins: [remarkDot],
      }),
    );
    expect(out).toContain('dangerouslySetInnerHTML');
    expect(out).toContain('<svg');
  });
});

describe('remarkDot — client mode', () => {
  it('emits <DotDiagram dot={…}> (raw source) for a client block', () => {
    const node = transform(codeNode('dot', 'digraph{a->b}', 'client'));
    expect(node.type).toBe('mdxJsxFlowElement');
    expect(node.name).toBe('DotDiagram');
    const dot = attrOf(node, 'dot')!.value as { value: string };
    // The `dot` prop is a JSX expression whose source is the JSON-encoded DOT.
    expect(JSON.parse(dot.value)).toBe('digraph{a->b}');
  });

  it('honors a global client mode + per-block engine', () => {
    const node = transform(codeNode('dot', 'graph{a--b}', 'engine=neato'), {
      mode: 'client',
    });
    expect(node.name).toBe('DotDiagram');
    expect(attrOf(node, 'engine')!.value).toBe('neato');
  });

  it('hands engine=nop2 and the unchanged graph to the component', async () => {
    const node = transform(codeNode('dot', POSITIONED_DOT, 'engine=nop2 client'));
    expect(node.name).toBe('DotDiagram');
    expect(attrOf(node, 'engine')!.value).toBe('nop2');
    expect(attrOf(node, 'dangerouslySetInnerHTML')).toBeUndefined();
    const dot = attrOf(node, 'dot')!.value as { value: string };
    expect(JSON.parse(dot.value)).toBe(POSITIONED_DOT);
    // MDX does not read that text, but the syntax tree next to it.
    const compiled = await compileFence('dot engine=nop2 client', POSITIONED_DOT);
    expect(compiled).toContain(JSON.stringify(POSITIONED_DOT));
  });

  it('compiles a client block through the real MDX pipeline', async () => {
    const out = String(
      await compile('```dot client\ndigraph { a -> b }\n```\n', {
        remarkPlugins: [remarkDot],
      }),
    );
    expect(out).toContain('DotDiagram');
    expect(out).toContain('digraph');
  });
});

describe('remarkDot — delegation', () => {
  it('leaves no-render and non-dot blocks as code', () => {
    expect(transform(codeNode('dot', 'digraph{a->b}', 'no-render')).type).toBe(
      'code',
    );
    expect(transform(codeNode('js', 'const x = 1')).type).toBe('code');
  });

  it('respects renderLanguage', () => {
    expect(
      transform(codeNode('dot', 'digraph{a->b}'), {
        renderLanguage: 'graphviz',
      }).type,
    ).toBe('code');
    expect(
      transform(codeNode('graphviz', 'digraph{a->b}'), {
        renderLanguage: 'graphviz',
      }).name,
    ).toBe('div');
  });
});

describe('DotDiagram component', () => {
  it('is a React component', () => {
    expect(typeof DotDiagram).toBe('function');
  });
});
