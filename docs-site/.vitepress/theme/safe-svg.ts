/**
 * Takes the links that would run a script out of a drawing. dot-engine escapes the text of a
 * graph, but it writes `URL="javascript:…"` as it is, and a reader may paste a graph from
 * somewhere else into a live sample.
 */
const LINK_ATTRIBUTES = ['href', 'xlink:href'];

/** What a browser leaves out of an address before it reads the scheme. */
const IGNORED = /[\u0000-\u0020]/g;
const RUNS_SCRIPT = /^(?:(?:javascript|vbscript):|data:(?!image\/))/i;

/** For the browser only when there is a link; the server renders an empty drawing. */
export function withoutScriptLinks(svg: string): string {
  if (!svg.includes('href=')) return svg;
  // As HTML, which is how `v-html` reads it.
  const { body } = new DOMParser().parseFromString(svg, 'text/html');
  const unsafe = [...body.querySelectorAll('*')].flatMap((element) =>
    LINK_ATTRIBUTES
      .filter((name) => RUNS_SCRIPT.test((element.getAttribute(name) ?? '').replace(IGNORED, '')))
      .map((name) => ({ element, name })),
  );
  for (const { element, name } of unsafe) element.removeAttribute(name);
  return unsafe.length === 0 ? svg : body.innerHTML;
}
