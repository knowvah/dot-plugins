import { describe, expect, it } from 'vitest';
import messages from '../data/messages.json';
import { cases } from '../test/helpers/fixtures.js';
import { diagnose, DIAGNOSTIC_CODES, type DiagnoseOptions, type Diagnostic } from './diagnostics.js';
import { buildModel } from './model.js';
import { table } from './table.js';

interface DiagnosticsCase {
  options?: DiagnoseOptions;
  expected: Diagnostic[];
}

const check = (text: string, options?: DiagnoseOptions): Diagnostic[] => diagnose(buildModel(text), options);

/** Each problem as `code level "the text of its range"`, and ` => fix` when it has one. */
function lines(text: string, options?: DiagnoseOptions): string[] {
  return check(text, options).map(({ code, level, start, end, fix }) => {
    const found = `${code} ${level} ${JSON.stringify(text.slice(start, end))}`;
    return fix === undefined ? found : `${found} => ${fix.text}`;
  });
}

const codes = (text: string): string[] => check(text).map(({ code }) => code);

/** `[text, the message, or null when the attribute fits]` */
const PLACE_CASES: [text: string, expected: string | null][] = [
  ['digraph { rankdir=LR }', null],
  ['digraph { graph [rankdir=LR] }', null],
  ['digraph { shape=box }', '"shape" does not apply to a graph. It applies to: node.'],
  ['digraph { rank=same }', '"rank" does not apply to a graph. It applies to: subgraph.'],
  ['digraph { subgraph cluster_a { pencolor=red } }', null],
  ['digraph { subgraph cluster_a { rank=same } }', null],
  ['digraph { subgraph cluster_a { rankdir=LR } }', '"rankdir" does not apply to a cluster. It applies to: graph.'],
  ['digraph { subgraph s { rank=same } }', null],
  ['digraph { subgraph s { rankdir=LR } }', null],
  ['digraph { subgraph s { pencolor=red } }', null],
  ['digraph { { shape=box } }', '"shape" does not apply to a subgraph. It applies to: node.'],
  ['digraph { node [shape=box] }', null],
  ['digraph { a [arrowhead=dot] }', '"arrowhead" does not apply to a node. It applies to: edge.'],
  ['digraph { a -> b [arrowhead=dot] }', null],
  ['digraph { edge [shape=box] }', '"shape" does not apply to an edge. It applies to: node.'],
  ['digraph { a [bgcolor=white] }', '"bgcolor" does not apply to a node. It applies to: graph, cluster.'],
];

/** `[the attribute as written in a node's list or a graph's body, whether it is reported]` */
const VALUE_CASES: [text: string, reported: boolean][] = [
  ['digraph { rankdir=LR }', false],
  ['digraph { rankdir=lr }', false],
  ['digraph { rankdir="L" + "R" }', false],
  ['digraph { rankdir=LRX }', true],
  ['digraph { rankdir=" LR" }', true],
  ['digraph { rankdir="" }', false],
  ['digraph { rankdir=<LRX> }', false],
  ['digraph { a [shape=box] }', false],
  ['digraph { a [shape=Mrecord] }', false],
  ['digraph { a [shape=MRECORD] }', false],
  ['digraph { a [shape=blob] }', true],
  ['digraph { a [style=anything, label=anything, width=wide] }', false],
  ['digraph { center=true }', false],
  ['digraph { center=FALSE }', false],
  ['digraph { center=Yes }', false],
  ['digraph { center=no }', false],
  ['digraph { center=0 }', false],
  ['digraph { center=12 }', false],
  ['digraph { center=-1 }', false],
  ['digraph { center="+1" }', false],
  ['digraph { center=maybe }', true],
  ['digraph { center=1.5 }', true],
  ['digraph { center="1x" }', true],
  ['digraph { a [fixedsize=shape] }', false],
  ['digraph { a [fixedsize=yes] }', false],
  ['digraph { a [fixedsize=1] }', false],
  ['digraph { a [fixedsize=wide] }', true],
  ['digraph { splines=ortho }', false],
  ['digraph { splines=0 }', false],
  ['digraph { splines=orthogonal }', true],
  ['digraph { a -> b [dir=yes] }', true],
  ['digraph { a -> b [dir=1] }', true],
];

/** `[the value as written, whether it is reported]`, for an attribute of each of the two colour types. */
const COLOR_CASES: [written: string, reported: boolean][] = [
  ['crimson', false],
  ['CRIMSON', false],
  ['transparent', false],
  ['"#2e8b57"', false],
  ['"#ff8c0080"', false],
  ['"#f80"', false],
  ['"0.6 0.9 0.8"', false],
  ['"0.3,0.4,1"', false],
  ['"/svg/purple"', false],
  ['"/nope"', false],
  ['"//nope"', false],
  ['"red:blue"', false],
  ['"red;0.3:blue"', false],
  ['"red:"', false],
  ['""', false],
  ['<red>', false],
  ['nope', true],
  ['"#12345"', true],
  ['"0.5 0.5"', true],
  ['"red:nope"', true],
  ['"nope;0.5:red"', true],
  ['3', true],
];

describe('the shared cases', () => {
  const shared = cases<DiagnosticsCase>('diagnostics');

  it('are at least 25', () => {
    expect(shared.length).toBeGreaterThanOrEqual(25);
  });

  it.each(shared)('$name', ({ text, expected }) => {
    expect(check(text, expected.options)).toEqual(expected.expected);
  });

  it('show every code, and a fix for each code that has one', () => {
    const found = shared.flatMap(({ expected }) => expected.expected);
    expect(new Set(found.map(({ code }) => code))).toEqual(new Set(DIAGNOSTIC_CODES));
    const fixed = new Set(found.filter(({ fix }) => fix !== undefined).map(({ code }) => code));
    expect(fixed).toEqual(new Set(['edge-operator', 'unknown-attribute']));
  });

  it('have one case with the unknown-attribute check off', () => {
    expect(shared.filter(({ expected }) => expected.options?.unknownAttributes === false)).toHaveLength(1);
  });
});

describe('the codes', () => {
  it('are the codes of the messages, and "syntax"', () => {
    const inMessages = Object.values(messages as Record<string, { code?: string }>).flatMap(({ code }) => code ?? []);
    expect(new Set(['syntax', ...inMessages])).toEqual(new Set(DIAGNOSTIC_CODES));
  });
});

describe('edge operators', () => {
  it('reports "--" in a digraph, with "->" as the fix', () => {
    expect(check('digraph { a -- b }')).toEqual([
      {
        code: 'edge-operator',
        level: 'error',
        start: 12,
        end: 14,
        message: 'A digraph joins nodes with "->", not "--".',
        fix: { title: 'Change to "->"', start: 12, end: 14, text: '->' },
      },
    ]);
  });

  it('reports "->" in a graph, with "--" as the fix', () => {
    expect(check('graph { a -> b }')).toEqual([
      {
        code: 'edge-operator',
        level: 'error',
        start: 10,
        end: 12,
        message: 'A graph joins nodes with "--", not "->".',
        fix: { title: 'Change to "--"', start: 10, end: 12, text: '--' },
      },
    ]);
  });

  it.each([
    ['digraph { a -> b -> c }', []],
    ['graph { a -- b -- c }', []],
    ['digraph { a -- b -> c -- d }', ['edge-operator error "--" => ->', 'edge-operator error "--" => ->']],
    ['strict graph { a -> { b c } }', ['edge-operator error "->" => --']],
    ['digraph { subgraph s { a -- b } }', ['edge-operator error "--" => ->']],
  ])('in %j gives %j', (text, expected) => {
    expect(lines(text)).toEqual(expected);
  });

  it('reports none without a graph keyword', () => {
    expect(codes('{ a -- b -> c }')).toEqual(['syntax']);
  });
});

describe('unknown attributes', () => {
  it('is a hint with the nearest name as the fix', () => {
    expect(check('digraph { a [colour=red] }')).toEqual([
      {
        code: 'unknown-attribute',
        level: 'hint',
        start: 13,
        end: 19,
        message: 'Unknown attribute "colour".',
        fix: { title: 'Change to "color"', start: 13, end: 19, text: 'color' },
      },
    ]);
  });

  it('is not reported when the option is off, and the option is on by default', () => {
    const text = 'digraph { a [colour=red] }';
    expect(check(text, { unknownAttributes: false })).toEqual([]);
    expect(check(text, {})).toHaveLength(1);
    expect(check(text, { unknownAttributes: true })).toHaveLength(1);
  });

  it.each([
    ['digraph { a [widht=1] }', ['unknown-attribute hint "widht" => width']],
    ['digraph { Label=x }', ['unknown-attribute hint "Label" => label']],
    ['digraph { a [url=x] }', ['unknown-attribute hint "url" => URL']],
    ['digraph { a ["colour"=red] }', ['unknown-attribute hint "\\"colour\\"" => color']],
    ['digraph { a [tooltipText=x] }', ['unknown-attribute hint "tooltipText"']],
    ['digraph { a [colour=red]; b [colour=blue] }', Array(2).fill('unknown-attribute hint "colour" => color')],
    ['digraph { a [colour=notacolor, shap=blob] }', ['unknown-attribute hint "colour" => color', 'unknown-attribute hint "shap" => shape']],
  ])('in %j gives %j', (text, expected) => {
    expect(lines(text)).toEqual(expected);
  });

  it('breaks a tie by the order of the table', () => {
    const names = table.attributes.map(({ name }) => name);
    expect(names.indexOf('len')).toBeLessThan(names.indexOf('lp'));
    expect(lines('digraph { a [le=1] }')).toEqual(['unknown-attribute hint "le" => len']);
  });
});

describe('misplaced attributes', () => {
  it('is a hint on the name that says where the attribute applies', () => {
    expect(check('digraph { a [rankdir=LR] }')).toEqual([
      {
        code: 'misplaced-attribute',
        level: 'hint',
        start: 13,
        end: 20,
        message: '"rankdir" does not apply to a node. It applies to: graph.',
      },
    ]);
  });

  it.each(PLACE_CASES)('in %j: %j', (text, expected) => {
    expect(check(text).map(({ message }) => message)).toEqual(expected === null ? [] : [expected]);
  });
});

describe('invalid values', () => {
  it('is a warning on the value, quotes included', () => {
    expect(check('digraph { rankdir="sideways" }')).toEqual([
      { code: 'invalid-value', level: 'warning', start: 18, end: 28, message: '"sideways" is not a value of rankdir.' },
    ]);
  });

  it('accepts the acceptance text', () => {
    expect(check('digraph { center=yes; a [shape=BOX, color="#ff000080"] }')).toEqual([]);
  });

  it.each(VALUE_CASES)('in %j: reported is %j', (text, reported) => {
    expect(codes(text)).toEqual(reported ? ['invalid-value'] : []);
  });
});

describe('invalid colours', () => {
  it('is a warning on the value that names the first bad colour', () => {
    expect(check('digraph { a [color="red:nope:alsonope"] }')).toEqual([
      { code: 'invalid-color', level: 'warning', start: 19, end: 38, message: '"nope" is not a color.' },
    ]);
  });

  it.each(COLOR_CASES)('%s: reported is %j', (written, reported) => {
    const expected = reported ? ['invalid-color'] : [];
    expect(codes(`digraph { a [color=${written}] }`)).toEqual(expected);
    expect(codes(`digraph { a [fontcolor=${written}] }`)).toEqual(expected);
  });

  it('checks every attribute of the two colour types and no other', () => {
    const typed = table.attributes.filter(({ type }) => type === 'color' || type === 'colorList');
    expect(typed.map(({ name }) => name)).toEqual(['bgcolor', 'color', 'fillcolor', 'fontcolor', 'labelfontcolor', 'pencolor']);
    expect(codes('digraph { a [label=nope, colorscheme=nope] }')).toEqual([]);
  });

  it('is off for the whole text when a colorscheme is set anywhere', () => {
    expect(codes('digraph { a [color=nope]; b [color=3] }')).toEqual(['invalid-color', 'invalid-color']);
    expect(codes('digraph { a [color=nope]; b [color=3]; edge [colorscheme=blues9] }')).toEqual([]);
    expect(codes('digraph { a [color=nope]; subgraph s { colorscheme="" } }')).toEqual([]);
  });
});

describe('diagnose', () => {
  it('gives syntax errors the code "syntax", the level error and the parser\'s range and message', () => {
    const model = buildModel('digraph { a -> }');
    expect(model.errors).toHaveLength(1);
    expect(diagnose(model)).toEqual(model.errors.map((error) => ({ code: 'syntax', level: 'error', ...error })));
  });

  it('sorts by start, a syntax error first where two start together', () => {
    const text = 'digraph {\n  a [colour=red\n  b -- c [rankdir=LR]\n}\n';
    const found = check(text);
    expect(found.map(({ code }) => code)).toEqual(['unknown-attribute', 'syntax', 'edge-operator', 'misplaced-attribute']);
    expect(found.map(({ start }) => start)).toEqual([...found.map(({ start }) => start)].sort((a, b) => a - b));
    expect(codes('digraph { a [=x] }')[0]).toBe('syntax');
  });

  it('reports a misplaced attribute and its bad value together', () => {
    expect(lines('digraph { a [bgcolor=nope, rankdir=sideways] }')).toEqual([
      'misplaced-attribute hint "bgcolor"',
      'invalid-color warning "nope"',
      'misplaced-attribute hint "rankdir"',
      'invalid-value warning "sideways"',
    ]);
  });

  it('finds nothing in an empty text or after the graph', () => {
    expect(check('')).toEqual([]);
    expect(check('digraph { a -> b }\ndigraph { c -- d [colour=x] }')).toEqual([]);
  });

  it('counts offsets in UTF-16 code units', () => {
    const text = 'digraph { "é😀" -- b }';
    expect(lines(text)).toEqual(['edge-operator error "--" => ->']);
    expect(check(text)[0]?.start).toBe(16);
  });
});
