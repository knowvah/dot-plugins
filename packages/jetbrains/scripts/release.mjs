// SPDX-License-Identifier: MIT
// What the publish workflow has to decide, kept where a test can reach it: the version being released, whether the
// tag that started the run is that version's, and whether the Marketplace has the version already.
//
//   node scripts/release.mjs version
//   node scripts/release.mjs check-tag <ref type> <ref name>
//   node scripts/release.mjs published <plugin id>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = 'Usage: release.mjs version | check-tag <ref type> <ref name> | published <plugin id>';
const MARKETPLACE = 'https://plugins.jetbrains.com';
const ASK_TIMEOUT_MS = 30_000;
const ASK_ATTEMPTS = 3;
const ASK_BACKOFF_MS = 100;
const OK = 200;
const NOT_FOUND = 404;
const SERVER_ERROR = 500;

/**
 * `pluginVersion` from the text of `gradle.properties`.
 *
 * @param {string} properties
 * @returns {string}
 */
export function pluginVersion(properties) {
  const version = /^pluginVersion\s*=\s*(\S+)\s*$/m.exec(properties)?.[1];
  if (!version) throw new Error('gradle.properties has no pluginVersion');
  return version;
}

/**
 * The tag that releases a version.
 *
 * @param {string} version
 */
export const tagFor = (version) => `dot-jetbrains-v${version}`;

/**
 * Why the ref that started a run may not release `version`, or null when it may. Only a tag can be wrong: a run
 * started by hand releases whatever `gradle.properties` says.
 *
 * @param {string} refType `tag` or `branch`, as GitHub gives it
 * @param {string} refName
 * @param {string} version
 * @returns {string | null}
 */
export function tagProblem(refType, refName, version) {
  if (refType !== 'tag' || refName === tagFor(version)) return null;
  return `The tag ${refName} does not match pluginVersion ${version}, whose tag is ${tagFor(version)}.`;
}

/**
 * Whether the Marketplace has `version`, from its answer to `/plugins/list?pluginId=<id>`: every update of the
 * plugin as XML, or 404 for a plugin it does not know (before the first upload). Any other answer is refused, so
 * that a failing Marketplace is never taken for "not published".
 *
 * @param {number} status
 * @param {string} body
 * @param {string} version
 * @returns {boolean}
 */
export function marketplaceHas(status, body, version) {
  if (status === NOT_FOUND) return false;
  if (status !== OK) throw new Error(`The Marketplace answered ${status}`);
  // A description is free text, and may quote a version tag.
  const updates = body.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  return [...updates.matchAll(/<version>([^<]*)<\/version>/g)].some((match) => match[1].trim() === version);
}

/**
 * @typedef {object} Deps
 * @property {() => string} properties the text of `gradle.properties`
 * @property {(line: string) => void} log
 * @property {(ms: number) => Promise<void>} wait
 * @property {(url: string) => Promise<{ status: number, body: string }>} get one request, with its own time limit
 */

/**
 * Asks up to three times, waiting 100 ms and then 200 ms: again only after what asking again may change, a failure
 * of the network or of the Marketplace (5xx). The last answer or error is the caller's.
 *
 * @param {string} url
 * @param {Deps} deps
 * @returns {Promise<{ status: number, body: string }>}
 */
async function ask(url, deps) {
  for (let attempt = 1; ; attempt += 1) {
    const last = attempt === ASK_ATTEMPTS;
    try {
      const answer = await deps.get(url);
      if (answer.status < SERVER_ERROR || last) return answer;
    } catch (error) {
      if (last) throw error;
    }
    await deps.wait(ASK_BACKOFF_MS * 2 ** (attempt - 1));
  }
}

/**
 * @param {string} id
 * @param {string} version
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
async function published(id, version, deps) {
  try {
    const answer = await ask(`${MARKETPLACE}/plugins/list?pluginId=${encodeURIComponent(id)}`, deps);
    deps.log(String(marketplaceHas(answer.status, answer.body, version)));
    return 0;
  } catch (error) {
    deps.log(`The Marketplace could not be asked about ${id}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

/**
 * Runs one command. Returns the exit code.
 *
 * @param {string[]} args
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
export async function main(args, deps) {
  const [command, first, second] = args;
  const version = pluginVersion(deps.properties());
  if (command === 'version') {
    deps.log(version);
    return 0;
  }
  if (command === 'check-tag' && first && second) {
    const problem = tagProblem(first, second, version);
    if (problem) deps.log(problem);
    return problem ? 1 : 0;
  }
  if (command === 'published' && first) return published(first, version, deps);
  deps.log(USAGE);
  return 1;
}

/** @type {Deps} */
const REAL = {
  properties: () => readFileSync(new URL('../gradle.properties', import.meta.url), 'utf8'),
  log: (line) => console.log(line),
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  get: async (url) => {
    const response = await fetch(url, { signal: AbortSignal.timeout(ASK_TIMEOUT_MS) });
    return { status: response.status, body: await response.text() };
  },
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2), REAL);
}
