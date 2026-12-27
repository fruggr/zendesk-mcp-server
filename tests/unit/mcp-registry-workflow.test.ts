import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * Runs the shell steps of `mcp-registry.yml` as written there, against a fake
 * curl. 3.16.3 missed the MCP registry because npm took five minutes to serve it.
 */

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

const stepScript = (name: string): string => {
  const workflow = readFileSync(join(repoRoot, '.github/workflows/mcp-registry.yml'), 'utf8');
  const step = workflow.split(/^ {6}- /m).find((s) => s.startsWith(`name: ${name}\n`));
  const script = step?.split(/^ {8}run: \|\n/m)[1];
  if (!script) throw new Error(`No script in step "${name}"`);
  const lines = script.split('\n');
  const end = lines.findIndex((line) => line !== '' && !line.startsWith(' '.repeat(10)));
  return (end === -1 ? lines : lines.slice(0, end)).map((line) => line.slice(10)).join('\n');
};

// One reply per line of $REPLIES, the last one repeating: an HTTP status, or
// "down" when the server cannot be reached.
const FAKE_CURL = `#!/bin/sh
for url; do :; done
echo "$url" >> "$CALLS"
n=$(wc -l < "$CALLS")
total=$(wc -l < "$REPLIES")
[ "$n" -gt "$total" ] && n=$total
reply=$(sed -n "\${n}p" "$REPLIES")
status=$reply
[ "$reply" = down ] && status=000
case "$*" in *http_code*) printf %s "$status" ;; esac
[ "$reply" = down ] && exit 7
case "$*" in *-fsS*) [ "$reply" = 200 ] || exit 22 ;; esac
exit 0
`;

let sandbox: string;
const file = (name: string) => join(sandbox, name);

const run = (script: string, replies: string[]) => {
  writeFileSync(file('replies'), `${replies.join('\n')}\n`);
  const result = spawnSync('bash', ['-eo', 'pipefail', '-c', script], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PATH: `${sandbox}${delimiter}${process.env['PATH']}`,
      VERSION: '9.8.7',
      CALLS: file('calls'),
      REPLIES: file('replies'),
      GITHUB_OUTPUT: file('output'),
    },
    encoding: 'utf8',
  });
  return {
    status: result.status,
    stdout: result.stdout,
    output: readFileSync(file('output'), 'utf8'),
    urls: readFileSync(file('calls'), 'utf8').trimEnd().split('\n'),
  };
};

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'mcp-registry-'));
  for (const name of ['calls', 'output']) writeFileSync(file(name), '');
  writeFileSync(file('curl'), FAKE_CURL);
  writeFileSync(file('sleep'), '#!/bin/sh\nexit 0\n');
  for (const name of ['curl', 'sleep']) chmodSync(file(name), 0o755);
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

describe.skipIf(process.platform === 'win32')('mcp-registry.yml', () => {
  describe('registry lookup', () => {
    const lookup = (reply: string) =>
      run(stepScript('Look for the version in the registry'), [reply]);

    it('skips a version already listed', () => {
      const result = lookup('200');
      expect(result.status).toBe(0);
      expect(result.output).toMatchInlineSnapshot(`
        "listed=true
        "
      `);
      expect(result.urls).toMatchInlineSnapshot(`
        [
          "https://registry.modelcontextprotocol.io/v0/servers/io.github.fruggr%2Fzendesk-mcp-server/versions/9.8.7",
        ]
      `);
    });

    it.each(['404', '503', 'down'])('goes on to publish when the registry answers %s', (reply) => {
      const result = lookup(reply);
      expect(result.status).toBe(0);
      expect(result.output).toMatchInlineSnapshot(`""`);
    });
  });

  describe('npm wait', () => {
    const script = () => stepScript('Wait for npm to serve the version');

    it('waits until npm serves the version, through a network failure', () => {
      const result = run(script(), ['404', 'down', '404', '200']);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('npm serves 9.8.7');
      expect(result.urls).toMatchInlineSnapshot(`
        [
          "https://registry.npmjs.org/@fruggr/zendesk-mcp-server/9.8.7",
          "https://registry.npmjs.org/@fruggr/zendesk-mcp-server/9.8.7",
          "https://registry.npmjs.org/@fruggr/zendesk-mcp-server/9.8.7",
          "https://registry.npmjs.org/@fruggr/zendesk-mcp-server/9.8.7",
        ]
      `);
    });

    it('fails once the time limit has passed', () => {
      const limit = '20 * 60';
      expect(script()).toContain(limit);
      const result = run(script().replace(limit, '0'), ['404']);
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('::error::npm still does not serve 9.8.7');
    });
  });
});
