// @vitest-environment jsdom
// What a graph can put into the page that shows its drawing. The drawings come
// from the real engine and are read as HTML, as every plugin inserts them.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderDiagram } from './browser.js';
import { renderDotSvg, resolveConfig, toInlineSvg } from './index.js';

const CONFIG = resolveConfig({});
const PLAIN = 'digraph { a }';
/** Linear work takes a few milliseconds here, quadratic work many seconds. */
const SLOW_MS = 1000;
const SAFE_LINK = 'https://example.com/?a=1&b=2';

beforeAll(() => {
  // Force the headless estimate measurer even though jsdom defines `document`.
  process.env.GV_FORCE_ESTIMATE = '1';
  process.env.GV_FONT_QUIET = '1';
});

function inline(dot: string): string {
  const { svg, error } = renderDotSvg(dot, 'dot', CONFIG);
  if (svg === undefined) throw new Error(error?.message);
  return svg;
}

function asHtml(svg: string): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = svg;
  return host;
}

/** Elements and attributes of a page that would run a script. */
function scriptsIn(svg: string): string[] {
  return [...asHtml(svg).querySelectorAll('*')].flatMap((element) => [
    ...(/^(script|iframe|img|foreignobject)$/i.test(element.tagName) ? [element.tagName] : []),
    ...[...element.attributes]
      .filter(({ name, value }) => /^on/i.test(name)
        || (/href$/i.test(name) && /^(javascript|vbscript|data):/i.test(value.replace(/[\u0000-\u0020]/g, ''))))
      .map(({ name }) => name),
  ]);
}

const linksIn = (svg: string): (string | null)[] =>
  [...asHtml(svg).querySelectorAll('a')].map((a) => a.getAttribute('xlink:href'));

describe('the part of the document that is embedded', () => {
  it.each([
    '><svg onload=alert(1)></svg>',
    '><img src=x onerror=alert(1)>',
    '><!DOCTYPE svg><svg onload=alert(1)></svg>',
  ])('leaves out the address of the style sheet: %s', (address) => {
    expect(inline(`digraph { stylesheet="${address}" a }`)).toBe(inline(PLAIN));
  });

  it('is the same in the browser', async () => {
    const { svg } = await renderDiagram('digraph { stylesheet="><svg onload=alert(1)></svg>" a }', 'dot', false);
    expect(svg).toBe(inline(PLAIN));
  });

  it('keeps a text that looks like the start of a document', () => {
    const svg = inline('digraph { a [label="<!DOCTYPE <svg"] }');
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(asHtml(svg).querySelector('text')?.textContent).toBe('<!DOCTYPE <svg');
  });

  it('is everything when there is nothing before the drawing', () => {
    expect(toInlineSvg('<svg><g/></svg>')).toBe('<svg><g/></svg>');
    expect(toInlineSvg('')).toBe('');
  });
});

describe('links', () => {
  it.each([
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript:alert(1)',
    'java&Tab;script&colon;alert(1)',
    'java&NewLine;script:alert(1)',
    'vbscript:x',
    'data:text/html,x',
  ])('that run a script are removed: %j', (url) => {
    const svg = inline(`digraph { a [URL="${url}" tooltip="tip"] }`);
    expect(linksIn(svg)).toEqual([null]);
    expect(asHtml(svg).querySelector('a')?.getAttribute('xlink:title')).toBe('tip');
  });

  it.each([
    'URL="javascript:alert(1<2,2>1)"',
    'URL="javascript:alert(1)" tooltip="<a >"',
    'URL="javascript:alert(1)" target="<a >"',
    'URL="javascript:alert(1)" id="<a >"',
    'URL="javascript:alert(1)" label="<a >"',
  ])('that run a script are removed next to < and >: %s', (attributes) => {
    expect(linksIn(inline(`digraph { a [${attributes}] }`))).toEqual([null]);
  });

  it('do not take long to look for in a text that only starts them', () => {
    const text = '<a '.repeat(100_000);
    const start = performance.now();
    expect(toInlineSvg(text)).toBe(text);
    expect(performance.now() - start).toBeLessThan(SLOW_MS);
  });

  it('are removed from an HTML label', () => {
    expect(linksIn(inline('digraph { a [label=<<table href="javascript:alert(1)"><tr><td>x</td></tr></table>>] }')))
      .toEqual([null]);
  });

  it.each([SAFE_LINK, '#a', '/guide/javascript:x', 'mailto:a@example.com', 'vscode://file/a', '&#106avascript:x', 'data:image/png;base64,AA'])(
    'of other kinds stay: %s',
    (url) => {
      expect(linksIn(inline(`digraph { a [URL="${url}"] }`))).toEqual([url]);
    },
  );

  it('stay as they are in a text', () => {
    const label = 'xlink:href=\\"javascript:x\\"';
    expect(asHtml(inline(`digraph { a [label="${label}"] }`)).querySelector('text')?.textContent)
      .toBe('xlink:href="javascript:x"');
  });
});

describe('no attribute of a graph brings a script into the page', () => {
  const TEXTS = ['"><svg onload=alert(1)>', "'><img src=x onerror=alert(1)>", '--><script>alert(1)</script>', 'x" onload="alert(1)', 'javascript:alert(1)'];
  const NAMES = [
    'URL', 'bgcolor', 'class', 'color', 'colorscheme', 'comment', 'edgeURL', 'edgehref', 'edgetarget', 'edgetooltip',
    'fillcolor', 'fontcolor', 'fontname', 'headURL', 'headlabel', 'headtarget', 'headtooltip', 'href', 'id', 'image',
    'label', 'labelURL', 'labelfontcolor', 'labelfontname', 'labeltarget', 'labeltooltip', 'pencolor', 'style',
    'stylesheet', 'tailURL', 'taillabel', 'tailtarget', 'tailtooltip', 'target', 'tooltip', 'xlabel',
  ];
  const cases = NAMES.flatMap((name) => TEXTS.map((text) => [name, text] as const));

  it.each(cases)('%s=%j', (name, text) => {
    const value = `${name}="${text.replaceAll('"', '\\"')}"`;
    // With a link and labels of its own, so that every attribute has a place in the drawing.
    const dot = `digraph {
      ${value}
      node [URL="${SAFE_LINK}"]; edge [URL="${SAFE_LINK}" label=l headlabel=h taillabel=t]
      subgraph cluster_a { URL="${SAFE_LINK}"; ${value}; a [${value}] }
      a -> b [${value}]
    }`;
    const { svg } = renderDotSvg(dot, 'dot', CONFIG);
    // A graph that the engine refuses has no drawing, and so no script.
    expect(scriptsIn(svg ?? '')).toEqual([]);
  });

  it.each(TEXTS)('a name: %j', (text) => {
    const name = `"${text.replaceAll('"', '\\"')}"`;
    expect(scriptsIn(inline(`digraph ${name} { ${name} -> b; subgraph ${name} { c } }`))).toEqual([]);
  });
});
