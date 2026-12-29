import { describe, expect, it } from 'vitest';
import { main, marketplaceHas, pluginVersion, tagFor, tagProblem } from './release.mjs';

const PROPERTIES = `# Plugin coordinates.
pluginGroup=com.knowvah.dot
pluginVersion = 1.0.0
platformVersion=2026.2
`;

const LIST = `<?xml version='1.0' encoding='UTF-8'?><plugin-repository><category name="Languages">
<idea-plugin downloads="2" size="1"><name>DOT</name><id>com.knowvah.dot</id>
<description><![CDATA[<p>Not a version: <version>9.9.9</version></p>]]></description>
<version>1.0.1</version><idea-version since-build="262"/></idea-plugin>
<idea-plugin downloads="1" size="1"><name>DOT</name><id>com.knowvah.dot</id><version>1.0.0</version></idea-plugin>
</category></plugin-repository>`;

type Answer = { status: number; body: string } | Error;

/** What `main` printed, asked and waited, given the Marketplace's answers in order (the last one repeats). */
function io(...answers: Answer[]) {
  const out: string[] = [];
  const asked: string[] = [];
  const waits: number[] = [];
  const queue: Answer[] = answers.length ? [...answers] : [{ status: 200, body: LIST }];
  return {
    out,
    asked,
    waits,
    deps: {
      properties: () => PROPERTIES,
      log: (line: string) => void out.push(line),
      wait: async (ms: number) => void waits.push(ms),
      get: async (url: string) => {
        asked.push(url);
        const answer = queue.length > 1 ? queue.shift()! : queue[0]!;
        if (answer instanceof Error) throw answer;
        return answer;
      },
    },
  };
}

describe('pluginVersion', () => {
  it('reads the version from gradle.properties', () => {
    expect(pluginVersion(PROPERTIES)).toBe('1.0.0');
  });

  it('refuses a file without one', () => {
    expect(() => pluginVersion('pluginGroup=com.knowvah.dot\n')).toThrow('gradle.properties has no pluginVersion');
  });
});

describe('tagProblem', () => {
  it('lets the tag of this version through', () => {
    expect(tagFor('1.0.0')).toBe('dot-jetbrains-v1.0.0');
    expect(tagProblem('tag', 'dot-jetbrains-v1.0.0', '1.0.0')).toBeNull();
  });

  it('names both when the tag is of another version', () => {
    expect(tagProblem('tag', 'dot-jetbrains-v1.0.1', '1.0.0')).toBe(
      'The tag dot-jetbrains-v1.0.1 does not match pluginVersion 1.0.0, whose tag is dot-jetbrains-v1.0.0.',
    );
  });

  it('has nothing to say about a run that no tag started', () => {
    expect(tagProblem('branch', 'main', '1.0.0')).toBeNull();
  });
});

describe('marketplaceHas', () => {
  it('finds a version in the list of updates', () => {
    expect(marketplaceHas(200, LIST, '1.0.0')).toBe(true);
    expect(marketplaceHas(200, LIST, '1.0.1')).toBe(true);
  });

  it('does not find one that is not there, or only part of one', () => {
    expect(marketplaceHas(200, LIST, '1.0.2')).toBe(false);
    expect(marketplaceHas(200, LIST, '1.0')).toBe(false);
  });

  it('does not take a version quoted in a description for an update', () => {
    expect(marketplaceHas(200, LIST, '9.9.9')).toBe(false);
  });

  it('takes "no such plugin" as not having it', () => {
    expect(marketplaceHas(404, '{"statusCode":404,"message":"Can\'t find Plugin with id com.knowvah.dot"}', '1.0.0')).toBe(false);
  });

  it('refuses any other answer, so that nothing is guessed', () => {
    expect(() => marketplaceHas(503, 'busy', '1.0.0')).toThrow('The Marketplace answered 503');
  });
});

describe('main', () => {
  it('prints the version', async () => {
    const { out, deps } = io();

    expect(await main(['version'], deps)).toBe(0);
    expect(out).toEqual(['1.0.0']);
  });

  it('passes a matching tag and a run without a tag', async () => {
    expect(await main(['check-tag', 'tag', 'dot-jetbrains-v1.0.0'], io().deps)).toBe(0);
    expect(await main(['check-tag', 'branch', 'main'], io().deps)).toBe(0);
  });

  it('fails a tag of another version, and says why', async () => {
    const { out, deps } = io();

    expect(await main(['check-tag', 'tag', 'dot-jetbrains-v1.0.1'], deps)).toBe(1);
    expect(out).toEqual(['The tag dot-jetbrains-v1.0.1 does not match pluginVersion 1.0.0, whose tag is dot-jetbrains-v1.0.0.']);
  });

  it('asks the Marketplace for the plugin by its id and says whether it has this version', async () => {
    const { out, asked, deps } = io();

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(0);
    expect(asked).toEqual(['https://plugins.jetbrains.com/plugins/list?pluginId=com.knowvah.dot']);
    expect(out).toEqual(['true']);
  });

  it('says false for a plugin the Marketplace does not know yet', async () => {
    const { out, deps } = io({ status: 404, body: '{}' });

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(0);
    expect(out).toEqual(['false']);
  });

  it('asks once when the answer is one it knows', async () => {
    const { asked, waits, deps } = io({ status: 404, body: '{}' });

    await main(['published', 'com.knowvah.dot'], deps);

    expect(asked).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  it('asks again after a failure of the Marketplace or of the network, waiting longer each time', async () => {
    const { out, asked, waits, deps } = io({ status: 503, body: 'busy' }, new Error('timed out'), { status: 200, body: LIST });

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(0);
    expect(out).toEqual(['true']);
    expect(asked).toHaveLength(3);
    expect(waits).toEqual([100, 200]);
  });

  it('fails when the Marketplace cannot be asked in three tries', async () => {
    const { out, asked, deps } = io(new Error('timed out'));

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(1);
    expect(out).toEqual(['The Marketplace could not be asked about com.knowvah.dot: timed out']);
    expect(asked).toHaveLength(3);
  });

  it('fails when the Marketplace keeps failing, and never calls that "not published"', async () => {
    const { out, asked, deps } = io({ status: 503, body: 'busy' });

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(1);
    expect(out).toEqual(['The Marketplace could not be asked about com.knowvah.dot: The Marketplace answered 503']);
    expect(asked).toHaveLength(3);
  });

  it('does not ask again about an answer that asking again cannot change', async () => {
    const { out, asked, deps } = io({ status: 403, body: 'no' });

    expect(await main(['published', 'com.knowvah.dot'], deps)).toBe(1);
    expect(out).toEqual(['The Marketplace could not be asked about com.knowvah.dot: The Marketplace answered 403']);
    expect(asked).toHaveLength(1);
  });

  it('refuses a command it does not have', async () => {
    const { out, deps } = io();

    expect(await main(['publish'], deps)).toBe(1);
    expect(out).toEqual(['Usage: release.mjs version | check-tag <ref type> <ref name> | published <plugin id>']);
  });
});
