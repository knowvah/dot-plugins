/** The Docs workflow, read as text: what it may do, and when. */
import { describe, expect, it } from 'vitest';
import { LOGO_URL, REQUIRE_THEME_ENV } from '../.vitepress/theme-source.ts';
import { readRepo } from './helpers/files.ts';

const workflow = readRepo('.github/workflows/docs.yml');
/** Without comments, which may name what the steps must not do. */
const steps = workflow.replace(/(^|[ \t])[ \t]*#.*$/gm, '').replace(/^\s*\n/gm, '');

const [head, jobs] = steps.split(/^jobs:\n/m) as [string, string];
const [build, deploy, check] = jobs.split(/^ {2}(?:deploy|check):\n/m) as [string, string, string];
const MAIN_ONLY = "if: github.ref == 'refs/heads/main'";

/** The steps of a job, in order. */
const stepsOf = (job: string): string[] => job.split(/^ {4}steps:\n/m)[1]!.split(/^ {6}- /m).slice(1);
/** Where the step with this text is among the steps that build the site. */
const buildStep = (text: string): number => {
  const at = stepsOf(build).findIndex((step) => step.includes(text));
  expect(at, text).toBeGreaterThanOrEqual(0);
  return at;
};

/** The lines below `permissions:`. */
const permissionsOf = (part: string): string[] =>
  part.split(/^ *permissions:\n/m)[1]!.match(/^ *[\w-]+: (read|write|none)$/gm)!.map((line) => line.trim());

describe('the Docs workflow', () => {
  it('runs on main, on pull requests to main, and by hand', () => {
    expect(head).toContain('  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\n  workflow_dispatch:\n');
  });

  it('uses only actions that are pinned to a commit', () => {
    const uses = steps.match(/uses: .*/g)!;
    expect(uses.length).toBeGreaterThanOrEqual(5);
    expect(uses.filter((line) => !/^uses: [\w./-]+@[0-9a-f]{40}\s*$/.test(line))).toEqual([]);
  });

  it('can write only in the deployment, and only there what a deployment needs', () => {
    expect(permissionsOf(head)).toEqual(['contents: read']);
    expect(permissionsOf(build)).toEqual(['contents: read', 'packages: read']);
    expect(permissionsOf(deploy)).toEqual(['pages: write', 'id-token: write']);
    expect(check).toContain('    permissions: {}\n');
  });

  it('gives no job the six hours that GitHub allows', () => {
    expect([build, deploy, check].map((job) => /^ {4}timeout-minutes: (\d+)$/m.exec(job)?.[1])).toEqual(['15', '15', '10']);
  });

  it('uploads and deploys from main only', () => {
    const upload = stepsOf(build)[buildStep('upload-pages-artifact')]!;
    expect(upload).toContain(MAIN_ONLY);
    expect(upload).toContain('path: docs-site/.vitepress/dist');
    expect(deploy.split('steps:')[0]).toContain(MAIN_ONLY);
    expect(deploy).toContain('needs: build');
  });

  it('checks the types and the tests before the upload', () => {
    const upload = buildStep('upload-pages-artifact');
    expect(buildStep('run: pnpm --filter dot-plugins-docs typecheck')).toBeLessThan(upload);
    expect(buildStep('run: pnpm --filter dot-plugins-docs test')).toBeLessThan(upload);
  });

  it('keeps the built site for as long as a run can be repeated', () => {
    expect(build).toContain('retention-days: 30');
  });

  it('says so when a run by hand deploys nothing', () => {
    const say = stepsOf(build)[buildStep('GITHUB_STEP_SUMMARY')]!;
    expect(say).toContain("if: github.event_name == 'workflow_dispatch' && github.ref != 'refs/heads/main'");
  });

  it('makes one deployment at a time, and ends it', () => {
    expect(deploy).toContain('    concurrency:\n      group: pages\n      cancel-in-progress: false\n');
  });

  it('runs once at a time for a branch, and stops an older run only for a pull request', () => {
    expect(head).toContain(
      "concurrency:\n  group: docs-${{ github.ref }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n",
    );
  });

  it('looks at the deployed page, and at the logo below the root', () => {
    expect(check).toContain('needs: deploy');
    expect(deploy).toContain('page_url: ${{ steps.deployment.outputs.page_url }}');
    expect(check).toContain('PAGE_URL: ${{ needs.deploy.outputs.page_url }}');
    expect(check).toContain(`"$PAGE_URL" "$root${LOGO_URL}"`);
  });

  it('gives the token to one step, and leaves the @knowvah packages on npm', () => {
    expect(steps.match(/secrets\.\w+/g)).toEqual(['secrets.GITHUB_TOKEN']);
    expect(steps).not.toContain('registry-url');
    expect(steps).not.toContain('@knowvah:registry');
  });

  it('takes the token away before it runs more than the install', () => {
    const [set, install, remove] = ['npm config set', 'run: pnpm install', 'npm config delete'].map(buildStep);
    expect([install, remove]).toEqual([set! + 1, set! + 2]);
    expect(build).toContain('persist-credentials: false');
  });

  it('keeps the private theme out of the cache, which a fork can read', () => {
    expect(steps).not.toMatch(/\bcache:/);
  });

  it('requires the theme, except for a fork', () => {
    const line = steps.split('\n').find((text) => text.includes(`${REQUIRE_THEME_ENV}:`))!;
    expect(line.trim()).toBe(
      `${REQUIRE_THEME_ENV}: \${{ github.event_name == 'pull_request' && ` +
        "github.event.pull_request.head.repo.full_name != github.repository && '0' || '1' }}",
    );
  });
});
