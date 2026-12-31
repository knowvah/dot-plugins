/** The part of `import.meta` that says which file Node was started with. An older Node has no `main`. */
export type ScriptMeta = Pick<ImportMeta, 'filename'> & { main?: boolean };

/**
 * Runs `main` when the file that calls this is the one that Node was started with, and not when
 * it is imported. Fails on a Node that does not say so, where the script would do nothing.
 */
export function whenRun(meta: ScriptMeta, main: () => void, started: string | undefined = process.argv[1]): void {
  if (meta.main === undefined && meta.filename === started) {
    throw new Error(`This needs Node 26 or later (import.meta.main); this is ${process.version}.`);
  }
  if (meta.main) main();
}
