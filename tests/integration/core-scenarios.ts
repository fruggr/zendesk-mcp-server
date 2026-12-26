import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readPackageInfo } from '../../src/utils/package-info';
import {
  errorHandlers,
  MOCK_BRAND,
  MOCK_BRAND_SECOND,
  MOCK_BRAND_THIRD,
  MOCK_PROMOTED_ARTICLE,
  MOCK_TICKET,
  promotedArticlesHandler,
} from '../msw-handlers';
import { mswServer } from '../setup';
import { type ConnectedClient, type IntegrationHarness, makeConfig } from './harness';

/** Names of the text blocks returned by a tool call, joined for easy asserts. */
const textOf = (result: { content?: Array<{ type: string; text?: string }> }): string =>
  (result.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('\n');

const toolNames = (tools: Array<{ name: string }>): string[] => tools.map((t) => t.name);

/** The first line of a proxy's operation list that mentions `create_article(`. */
const CREATE_ARTICLE_LINE = /^.*create_article\(.*$/m;

/** Text of a resources/read result, joined for easy asserts. */
const resourceTextOf = (read: { contents?: Array<{ text: string } | { blob: string }> }): string =>
  (read.contents ?? []).map((c) => ('text' in c ? c.text : '')).join('\n');

/**
 * Shared, transport-agnostic integration scenarios. Every assertion here goes
 * through a real MCP client over the harness's transport — `tools/list` and
 * `tools/call` cross the wire, the server dispatches to the actual tool, and the
 * Zendesk HTTP call is served by MSW. A later HTTP harness reuses this verbatim.
 */
export const registerCoreScenarios = (harness: IntegrationHarness): void => {
  describe(`[${harness.name}] core MCP roundtrip`, () => {
    let connected: ConnectedClient | undefined;

    afterEach(async () => {
      await connected?.close();
      connected = undefined;
    });

    describe('capabilities', () => {
      // Diagnostics go to stderr only: the `logging` capability is deprecated
      // as of 2026-07-28 (SEP-2577), and one process-wide MCP sink could reach
      // another user's HTTP session.
      it('does not advertise the logging capability', async () => {
        connected = await harness.connect(makeConfig());
        expect(connected.client.getServerCapabilities()?.logging).toBeUndefined();
      });

      it('advertises the resources capability when help_center is active', async () => {
        connected = await harness.connect(makeConfig());
        expect(connected.client.getServerCapabilities()?.resources).toBeDefined();
      });
    });

    describe('instructions + topology resource', () => {
      it('sends Help Center instructions referencing the topology resource', async () => {
        connected = await harness.connect(makeConfig());
        const instructions = connected.client.getInstructions();
        expect(instructions).toContain('zendesk-hc://topology');
        expect(instructions).toContain('testsubdomain');
      });

      it('opens the instructions with the server name and version (#469)', async () => {
        connected = await harness.connect(makeConfig());
        const { name, version } = readPackageInfo();
        expect(connected.client.getInstructions()?.split('\n')[0]).toBe(
          `Server: ${name} ${version}.`,
        );
      });

      it('keeps only the version line and drops the resource when help_center is filtered out', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace', namespaces: ['users'] }));
        const { name, version } = readPackageInfo();
        expect(connected.client.getInstructions()).toBe(`Server: ${name} ${version}.`);
        expect(connected.client.getServerCapabilities()?.resources).toBeUndefined();
      });

      it('keeps only the SLA alert resources when tickets is the one namespace', async () => {
        connected = await harness.connect(
          makeConfig({ mode: 'namespace', namespaces: ['tickets'] }),
        );
        const { resourceTemplates } = await connected.client.listResourceTemplates();
        expect(resourceTemplates.map((t) => t.uriTemplate)).toEqual([
          'zendesk-sla://alerts/{scope}',
          'zendesk-sla://alerts/views/{view}',
          'zendesk-sla://alerts{?query}',
        ]);
      });

      it('drops the Help Center instructions and the topology resource when topology is disabled', async () => {
        connected = await harness.connect(makeConfig({ topology: false }));
        // The Help Center block of the instructions is topology-gated; the SLA
        // line belongs to tickets and stays.
        expect(connected.client.getInstructions()).toMatch(/^Server: .+\.\n\nSLA alerts: /);
        // The article resources are a separate,
        // still-enabled feature, so the resources capability is still advertised
        // — only the topology resource itself is gone from the listing.
        expect(connected.client.getServerCapabilities()?.resources).toBeDefined();
        const { resources } = await connected.client.listResources();
        expect(resources.map((r) => r.uri)).not.toContain('zendesk-hc://topology');
      });

      it('keeps the read-by-id article resource (and the resources capability) when topology and promoted listing are both off', async () => {
        connected = await harness.connect(makeConfig({ topology: false, promotedArticles: false }));
        expect(connected.client.getInstructions()).not.toContain('Help Center');
        // Read-by-id stays registered whenever help_center is active, so the
        // resources capability persists; only the topology resource and the promoted
        // listing are gone. (Namespace filtering is what removes resources entirely.)
        expect(connected.client.getServerCapabilities()?.resources).toBeDefined();
        const uris = (await connected.client.listResources()).resources.map((r) => r.uri);
        expect(uris).not.toContain('zendesk-hc://topology');
        expect(uris.some((u) => u.startsWith('zendesk-hc://article/'))).toBe(false);
      });

      it('lists and reads the topology resource with the live tenant structure', async () => {
        connected = await harness.connect(makeConfig());
        const { resources } = await connected.client.listResources();
        expect(resources.map((r) => r.uri)).toContain('zendesk-hc://topology');

        const read = await connected.client.readResource({ uri: 'zendesk-hc://topology' });
        const text = resourceTextOf(read);
        expect(text).toContain('en-us'); // default locale
        expect(text).toContain('(800)'); // category General
        expect(text).toContain('(600)'); // section FAQ
        expect(text).toContain('admin'); // current user role
      });

      it('exposes the resource and instructions under a custom scheme when --hc-resource-scheme is set (#169)', async () => {
        connected = await harness.connect(makeConfig({ hcResourceScheme: 'wiki' }));

        const instructions = connected.client.getInstructions();
        expect(instructions).toContain('wiki://topology');
        expect(instructions).not.toContain('zendesk-hc://');

        const { resources } = await connected.client.listResources();
        expect(resources.map((r) => r.uri)).toContain('wiki://topology');
        expect(resources.map((r) => r.uri)).not.toContain('zendesk-hc://topology');

        const read = await connected.client.readResource({ uri: 'wiki://topology' });
        const text = resourceTextOf(read);
        expect(text).toContain('en-us');
        expect(text).toContain('(800)');
      });

      it('still renders the topology for a content-editor token that is forbidden the admin-only parts (#161)', async () => {
        mswServer.use(errorHandlers.permissionGroupsForbidden);
        connected = await harness.connect(makeConfig());

        const read = await connected.client.readResource({ uri: 'zendesk-hc://topology' });
        const text = resourceTextOf(read);
        // The readable structure still comes back instead of a -32603 failure.
        expect(text).toContain('(800)');
        expect(text).toContain('(600)');
        expect(text).toContain('admin');
        // The admin-only section is flagged unavailable, not silently empty.
        expect(text).toMatch(/Guide.?admin/i);
      });
    });

    describe('help-center article resources', () => {
      it('lists only the promoted articles as article resources', async () => {
        mswServer.use(promotedArticlesHandler);
        connected = await harness.connect(makeConfig());
        const { resources } = await connected.client.listResources();
        const uris = resources.map((r) => r.uri);

        expect(uris).toContain('zendesk-hc://article/5001'); // promoted
        expect(uris).not.toContain('zendesk-hc://article/5000'); // not promoted

        // Each article entry carries its own title/description (not the template's
        // generic one) so a resource picker can tell them apart — the entry must
        // not inherit the template metadata verbatim.
        const promoted = resources.find((r) => r.uri === 'zendesk-hc://article/5001');
        expect(promoted?.title).toBe('Featured guide');
        expect(promoted?.description).toContain('Featured guide');
        expect(promoted?.description).toContain('5001');
      });

      it('reads any article id as a Markdown resource', async () => {
        connected = await harness.connect(makeConfig());
        const read = await connected.client.readResource({ uri: 'zendesk-hc://article/5001' });
        const text = resourceTextOf(read);

        expect(text).toContain('(5001)');
        expect(text).toContain('Testing guide'); // body converted from HTML
        expect(text).not.toContain('<p>'); // not a raw HTML dump
      });

      it('keeps resources/list working (topology still listed) when the promoted scan fails', async () => {
        mswServer.use(errorHandlers.articlesListError);
        connected = await harness.connect(makeConfig());
        const uris = (await connected.client.listResources()).resources.map((r) => r.uri);

        expect(uris).toContain('zendesk-hc://topology');
      });

      it('disables the promoted pre-listing (zero scan) but keeps the tool and read-by-id when --no-promoted-articles', async () => {
        // Count any /articles scan: with the pre-listing off there must be none. A
        // successful handler (not an error one) would let an accidental scan pass
        // silently on the "no entries" check alone, so assert the request count too.
        let scanCount = 0;
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/help_center/articles', () => {
            scanCount += 1;
            return HttpResponse.json({
              articles: [MOCK_PROMOTED_ARTICLE],
              meta: { has_more: false, after_cursor: '' },
              count: 1,
            });
          }),
        );
        connected = await harness.connect(makeConfig({ mode: 'all', promotedArticles: false }));

        // The list callback short-circuits → no promoted entries AND no scan request.
        const uris = (await connected.client.listResources()).resources.map((r) => r.uri);
        expect(uris.some((u) => u.startsWith('zendesk-hc://article/'))).toBe(false);
        expect(scanCount).toBe(0);

        // ...but the companion tool stays: an explicit, on-demand call, not a
        // preload, so it scans only when the LLM asks for it.
        const names = toolNames((await connected.client.listTools()).tools);
        expect(names).toContain('list_promoted_articles');
        await connected.client.callTool({ name: 'list_promoted_articles', arguments: {} });
        expect(scanCount).toBe(1);

        // ...but reading an UNLISTED (non-promoted) article by id still works —
        // read-by-id is NOT disabled by the flag. Article 5000 is never promoted.
        const read = await connected.client.readResource({ uri: 'zendesk-hc://article/5000' });
        expect(resourceTextOf(read)).toContain('(5000)');
      });

      it('exposes the list_promoted_articles tool when the feature is enabled (default)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const names = toolNames((await connected.client.listTools()).tools);
        expect(names).toContain('list_promoted_articles');
      });

      it('honors a custom --hc-resource-scheme for both listing and reading (#169)', async () => {
        mswServer.use(promotedArticlesHandler);
        connected = await harness.connect(makeConfig({ hcResourceScheme: 'wiki' }));
        const uris = (await connected.client.listResources()).resources.map((r) => r.uri);

        expect(uris).toContain('wiki://article/5001');
        expect(uris).not.toContain('zendesk-hc://article/5001');

        const read = await connected.client.readResource({ uri: 'wiki://article/5001' });
        expect(resourceTextOf(read)).toContain('(5001)');
      });

      it('carries a brand dimension in the article URIs in multi mode', async () => {
        // With several brands an article id alone does not say WHICH Help
        // Center holds it, so resources/list names the brand exactly like a
        // tool call's brand_id — and the read resolves it through the same
        // allow-list + resolver as the tools.
        mswServer.use(
          promotedArticlesHandler,
          http.get('https://brand424242.zendesk.com/api/v2/help_center/articles', () =>
            HttpResponse.json({
              articles: [MOCK_PROMOTED_ARTICLE],
              meta: { has_more: false, after_cursor: '' },
              count: 1,
            }),
          ),
          http.get('https://brand424242.zendesk.com/api/v2/help_center/articles/:id', () =>
            HttpResponse.json({ article: MOCK_PROMOTED_ARTICLE }),
          ),
        );
        connected = await harness.connect(
          makeConfig({
            mode: 'all',
            brandIds: [String(MOCK_BRAND.id), String(MOCK_BRAND_SECOND.id)],
          }),
        );

        // One promoted listing per allowed brand, each with a brand-scoped URI.
        const { resources } = await connected.client.listResources();
        const uris = resources.map((r) => r.uri);
        expect(uris).toContain(`zendesk-hc://brands/${MOCK_BRAND.id}/articles/5001`);
        expect(uris).toContain('zendesk-hc://brands/424242/articles/5001');
        expect(uris.some((u) => u.startsWith('zendesk-hc://article/'))).toBe(false);

        // A brand-scoped URI reads through the brand's own Help Center.
        const read = await connected.client.readResource({
          uri: 'zendesk-hc://brands/424242/articles/5001',
        });
        expect(resourceTextOf(read)).toContain('(5001)');

        // A brand that exists on the account but sits outside the allow-list is
        // refused by the shared guard — the same error a tool call gets.
        await expect(
          connected.client.readResource({
            uri: `zendesk-hc://brands/${MOCK_BRAND_THIRD.id}/articles/5001`,
          }),
        ).rejects.toThrow(/not allowed/);
        // And a brand that exists nowhere fails at resolution, same as a tool call.
        await expect(
          connected.client.readResource({ uri: 'zendesk-hc://brands/999999/articles/5001' }),
        ).rejects.toThrow(/Unknown brand "999999"/);
      });

      it("accepts any brand in the article URIs in 'all' mode", async () => {
        mswServer.use(
          promotedArticlesHandler,
          http.get('https://brand424242.zendesk.com/api/v2/help_center/articles', () =>
            HttpResponse.json({
              articles: [MOCK_PROMOTED_ARTICLE],
              meta: { has_more: false, after_cursor: '' },
              count: 1,
            }),
          ),
          http.get('https://brand424242.zendesk.com/api/v2/help_center/articles/:id', () =>
            HttpResponse.json({ article: MOCK_PROMOTED_ARTICLE }),
          ),
          // The third brand's Help Center has no promoted articles — the scan
          // still answers, so one failing brand does not empty the listing.
          http.get('https://brand777777.zendesk.com/api/v2/help_center/articles', () =>
            HttpResponse.json({
              articles: [],
              meta: { has_more: false, after_cursor: '' },
              count: 0,
            }),
          ),
        );
        connected = await harness.connect(makeConfig({ mode: 'all', brandIds: ['all'] }));

        const { resources } = await connected.client.listResources();
        const uris = resources.map((r) => r.uri);
        expect(uris).toContain('zendesk-hc://brands/testsubdomain/articles/5001');
        expect(uris).toContain('zendesk-hc://brands/brand424242/articles/5001');

        const read = await connected.client.readResource({
          uri: 'zendesk-hc://brands/brand424242/articles/5001',
        });
        expect(resourceTextOf(read)).toContain('(5001)');
      });

      it('keeps the unscoped article URIs in single-lock mode', async () => {
        mswServer.use(promotedArticlesHandler);
        connected = await harness.connect(
          makeConfig({ mode: 'all', brandIds: [String(MOCK_BRAND_SECOND.id)] }),
        );
        const uris = (await connected.client.listResources()).resources.map((r) => r.uri);
        expect(uris).toContain('zendesk-hc://article/5001');
        expect(uris.some((u) => u.includes('/brands/'))).toBe(false);

        const read = await connected.client.readResource({ uri: 'zendesk-hc://article/5001' });
        expect(resourceTextOf(read)).toContain('(5001)');
      });
    });

    describe('tools/list', () => {
      it('exposes individual tools in "all" mode', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const { tools } = await connected.client.listTools();
        const names = toolNames(tools);

        expect(names).toContain('get_current_user');
        expect(names).toContain('get_ticket');
        expect(names).toContain('create_ticket');
        expect(names).toContain('list_sla_policies');
        expect(names).toContain('list_views');
        expect(names).toContain('get_view_tickets');
      });

      it('reaches list_sla_policies over the wire and returns the policy matrix', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'list_sla_policies',
          arguments: {},
        });
        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('SLA contractuels fruggr - Bugs/Incidents');
      });

      it('reads group:me as the only group of the caller through the tickets proxy (#389)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const result = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'search_tickets', params: { query: 'status<solved group:me' } },
        });
        expect(result.isError).toBeFalsy();
        expect(textOf(result).split('\n')[0]).toMatchInlineSnapshot(
          `"Note: group:me was read as group:300, your only group."`,
        );
      });

      it('exposes list_brands and requires brand_id in multi-brand mode', async () => {
        // Unset: no list_brands, no brand_id on the schemas.
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        let names = toolNames((await connected.client.listTools()).tools);
        expect(names).not.toContain('list_brands');
        await connected.close();

        // Multi: list_brands appears, and brand-scoped tools require brand_id.
        connected = await harness.connect(
          makeConfig({ mode: 'all', brandIds: ['424242', '360001234567'] }),
        );
        names = toolNames((await connected.client.listTools()).tools);
        expect(names).toContain('list_brands');

        const brands = await connected.client.callTool({ name: 'list_brands', arguments: {} });
        expect(brands.isError).toBeFalsy();
        expect(textOf(brands)).toContain('Second brand');

        // brand_id required: a call without it fails.
        const missing = await connected.client.callTool({
          name: 'list_categories',
          arguments: {},
        });
        expect(missing.isError).toBe(true);

        // With an allowed brand_id the call resolves through the brand host.
        const scoped = await connected.client.callTool({
          name: 'list_categories',
          arguments: { brand_id: 424242 },
        });
        expect(scoped.isError).toBeFalsy();
        expect(textOf(scoped)).toContain('General');

        // A brand outside the allow-list is rejected.
        const rejected = await connected.client.callTool({
          name: 'list_categories',
          arguments: { brand_id: 999999 },
        });
        expect(rejected.isError).toBe(true);
      });

      it('exposes one proxy per namespace in "namespace" mode', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const { tools } = await connected.client.listTools();
        const names = toolNames(tools);

        expect(names).toContain('zendesk_tickets');
        expect(names).toContain('zendesk_help_center');
        expect(names).toContain('zendesk_users');
        // The end-user surface is opt-in: absent unless named explicitly.
        expect(names).not.toContain('zendesk_requests');
        // No individual tools leak through the proxy facade.
        expect(names).not.toContain('get_current_user');
      });

      it('hands a proxy its parameter names in the schema, under the description cap (#329)', async () => {
        for (const readOnly of [false, true]) {
          connected = await harness.connect(makeConfig({ mode: 'namespace', readOnly }));
          const { tools } = await connected.client.listTools();
          const proxy = tools.find((t) => t.name === 'zendesk_help_center');
          const properties = proxy?.inputSchema.properties as
            | Record<string, { description?: string }>
            | undefined;
          const operationField = properties?.['operation']?.description ?? '';

          // Claude Code cuts tool descriptions past 2048 chars; the detail rides in
          // the schema, which it passes whole.
          expect(proxy?.description?.length).toBeLessThanOrEqual(2048);
          expect(operationField).toContain(
            '- get_article_section(article_id*, locale*, section_index*',
          );
          expect(properties?.['params']?.description).toContain('"operation"');
          // Read-only drops the write operation; otherwise it is listed with its params.
          expect(CREATE_ARTICLE_LINE.exec(operationField)?.[0]).toEqual(
            readOnly
              ? undefined
              : expect.stringMatching(
                  /^- create_article\([^)]*\blabel_names\b[^)]*\): .*\(write\)$/,
                ),
          );
          await connected.close();
          connected = undefined;
        }
      });

      it('stamps every input schema with the JSON Schema 2020-12 dialect and no execution block', async () => {
        for (const mode of ['all', 'namespace', 'single'] as const) {
          connected = await harness.connect(makeConfig({ mode }));
          const { tools } = await connected.client.listTools();
          expect(tools.length).toBeGreaterThan(0);
          for (const tool of tools) {
            expect(tool.inputSchema['$schema']).toBe(
              'https://json-schema.org/draft/2020-12/schema',
            );
            expect(tool.execution).toBeUndefined();
          }
          await connected.close();
          connected = undefined;
        }
      });

      it('exposes the requests proxy only when that namespace is named', async () => {
        connected = await harness.connect(
          makeConfig({ mode: 'namespace', namespaces: ['requests'] }),
        );
        const { tools } = await connected.client.listTools();

        expect(toolNames(tools)).toEqual(['zendesk_requests']);
      });

      it('leaves the end-user tools out of flat mode by default', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const names = toolNames((await connected.client.listTools()).tools);

        expect(names).toContain('get_ticket');
        expect(names).not.toContain('create_request');
        expect(names).not.toContain('list_request_forms');
      });

      it('exposes a single Zendesk proxy in "single" mode, the preferences beside it', async () => {
        connected = await harness.connect(makeConfig({ mode: 'single' }));
        const { tools } = await connected.client.listTools();

        expect(toolNames(tools)).toEqual(['zendesk', 'connector_preferences']);
      });

      it('keeps the single Zendesk proxy read-only under --read-only', async () => {
        connected = await harness.connect(makeConfig({ mode: 'single', readOnly: true }));
        const { tools } = await connected.client.listTools();
        const zendesk = tools.find((tool) => tool.name === 'zendesk');
        const preferences = tools.find((tool) => tool.name === 'connector_preferences');

        expect(zendesk?.description?.startsWith('[RO] ')).toBe(true);
        expect(zendesk?.annotations?.readOnlyHint).toBe(true);
        expect(preferences?.description?.startsWith('[RO]')).toBe(false);
        expect(preferences?.annotations?.readOnlyHint).toBe(false);
      });

      it('applies the namespace filter', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace', namespaces: ['users'] }));
        const { tools } = await connected.client.listTools();

        expect(toolNames(tools)).toEqual(['zendesk_users']);
      });

      it('applies the read-only filter to the opt-in namespace too', async () => {
        connected = await harness.connect(
          makeConfig({ mode: 'all', namespaces: ['requests'], readOnly: true }),
        );
        const names = toolNames((await connected.client.listTools()).tools);

        // "Follow my tickets but do not let me open new ones" is a real
        // deployment shape, and it falls out of the existing filter for free.
        expect(names).toContain('list_requests');
        expect(names).toContain('get_request');
        expect(names).not.toContain('create_request');
        expect(names).not.toContain('mark_request_solved');
      });

      it('applies the read-only filter', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all', readOnly: true }));
        const names = toolNames((await connected.client.listTools()).tools);

        expect(names).toContain('get_current_user');
        expect(names).not.toContain('create_ticket');
        expect(names).not.toContain('update_ticket');
        expect(names).not.toContain('archive_article');
        expect(names).not.toContain('set_section_translation');
        expect(names).not.toContain('set_category_translation');
        // The read side of the same feature survives the filter.
        expect(names).toContain('find_translation_gaps');
        // --read-only means "no Zendesk writes": the server's own preferences stay.
        expect(names).toContain('configure_sla_alerts');
      });

      it('keeps the preferences proxy under --read-only without costing the Zendesk proxies their read-only hint', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace', readOnly: true }));
        const { tools } = await connected.client.listTools();
        const byName = new Map(tools.map((t) => [t.name, t]));
        expect([...byName.keys()]).toEqual([
          'zendesk_tickets',
          'zendesk_help_center',
          'zendesk_users',
          'connector_preferences',
        ]);
        expect(byName.get('zendesk_tickets')?.annotations?.readOnlyHint).toBe(true);
        expect(byName.get('zendesk_tickets')?.description).toMatch(/^\[RO\] /);
        const prefs = byName.get('connector_preferences');
        expect(prefs?.annotations).toEqual({
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        });
        expect(prefs?.description).not.toMatch(/^\[RO\]/);
      });
    });

    describe('tools/call', () => {
      it('dispatches a direct tool call to the mocked Zendesk API', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_current_user',
          arguments: {},
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('Test User');
      });

      it('reads a view by title and returns its tickets over the wire', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_view_tickets',
          arguments: { view: 'Unassigned tickets' },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('Ticket #1');
      });

      it("reads a ticket's change history over the wire", async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_ticket_history',
          arguments: { ticket_id: 1 },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('Change history for ticket #1');
        expect(textOf(result)).toContain('**status**: new → open');
      });

      it("reads a ticket's comment thread newest-first over the wire", async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'list_ticket_comments',
          arguments: { ticket_id: 1 },
        });

        expect(result.isError).toBeFalsy();
        const text = textOf(result);
        expect(text).toContain('# Comments on ticket #1 (newest first)');
        // Defaults applied end-to-end: newest first, author resolved to a name.
        expect(text).toContain('### Internal note (id 3001) by User 9998 (9998)');
        expect(text.indexOf('id 3001')).toBeLessThan(text.indexOf('id 3000'));
      });

      it('uploads and attaches a file when posting a public comment', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'add_public_comment',
          arguments: {
            ticket_id: 1,
            body: 'See attached',
            attachments: [
              { file_name: 'a.log', file_base64: 'aGVsbG8=', content_type: 'text/plain' },
            ],
          },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('with 1 attachment(s)');
      });

      it('adds a ticket follower and reports who is subscribed afterwards', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'update_ticket',
          arguments: { ticket_id: 1, followers: { add: [501] } },
        });

        expect(result.isError).toBeFalsy();
        const text = textOf(result);
        // Proves the whole chain over the wire: the nested add/remove object
        // survives schema validation, the handler maps it to Zendesk's action
        // shape, and the response reports the resulting subscriber list.
        expect(text).toContain('### Subscribers');
        expect(text).toContain('- **Followers**: User 501 (501)');
        expect(text).not.toContain('Unconfirmed');
      });

      it('links an incident to a problem through the input name get_ticket shows (#486)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const read = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'get_ticket', params: { ticket_id: 1 } },
        });
        const input = textOf(read).match(/\*\*Problem\*\* \(([a-z_]+)\): none/)?.[1];
        expect(input).toBe('problem_id');

        const write = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: {
            operation: 'update_ticket',
            params: { ticket_id: 1, [input as string]: 77 },
          },
        });

        expect(write.isError).toBeFalsy();
        expect(textOf(write)).toContain('**Type**: incident | **Problem** (problem_id): 77');
        expect(textOf(write)).not.toContain('Not applied');
      });

      it('dispatches through the single proxy at runtime', async () => {
        connected = await harness.connect(makeConfig({ mode: 'single' }));
        const result = await connected.client.callTool({
          name: 'zendesk',
          arguments: { operation: 'get_current_user', params: {} },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('Test User');
      });

      it('writes an article back through the input name its read output shows (#339)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const read = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: { operation: 'get_article', params: { article_id: 5000 } },
        });
        const input = textOf(read).match(/\*\*Labels\*\* \(([a-z_]+)\)/)?.[1];
        expect(input).toBe('label_names');

        const write = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: {
            operation: 'update_article',
            params: { article_id: 5000, [input as string]: ['guide', 'faq'] },
          },
        });
        expect(write.isError).toBeFalsy();
        expect(textOf(write)).toContain('- **Labels** (label_names): guide, faq');
      });

      it('rejects an unknown parameter in "all" mode instead of silently dropping it (#100)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'list_tickets',
          arguments: { per_page: 3 },
        });
        expect(result.isError).toBe(true);
        // Same wording as the proxy path: the SDK validates through our parser (#206).
        expect(textOf(result)).toMatch(
          /^Input validation error: Invalid arguments for tool list_tickets: Unknown parameter\(s\): per_page\. Valid parameters: .*page_size/,
        );
      });

      it('reports a wrongly typed parameter in "all" mode as a tool error naming the field', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_ticket',
          arguments: { ticket_id: 'abc' },
        });
        expect(result.isError).toBe(true);
        expect(textOf(result)).toMatchInlineSnapshot(
          `"Input validation error: Invalid arguments for tool get_ticket: Invalid parameter(s): ticket_id: Invalid input: expected number, received string"`,
        );
      });

      it('words a validation error the same in all three modes: one parser behind each (#206)', async () => {
        const params = { article_id: 'abc', locale: 5 };
        const expected =
          'Invalid parameter(s): article_id: Invalid input: expected number, received string; locale: Invalid input: expected string, received number';

        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const all = await connected.client.callTool({ name: 'get_article', arguments: params });
        await connected.close();
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const namespace = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: { operation: 'get_article', params },
        });
        await connected.close();
        connected = await harness.connect(makeConfig({ mode: 'single' }));
        const single = await connected.client.callTool({
          name: 'zendesk',
          arguments: { operation: 'get_article', params },
        });

        expect([all.isError, namespace.isError, single.isError]).toEqual([true, true, true]);
        // The SDK keeps its own prefix in `all` mode; the body after it is ours.
        expect(textOf(all)).toBe(
          `Input validation error: Invalid arguments for tool get_article: ${expected}`,
        );
        expect(textOf(namespace)).toBe(expected);
        expect(textOf(single)).toBe(expected);
      });

      it('names a nested unknown key and its valid siblings, in "all" mode and through a proxy', async () => {
        const params = {
          ticket_id: 1,
          body: 'x',
          attachments: [{ file_name: 'a.txt', file_base64: 'eA==', filename: 'b.txt' }],
        };
        const expected =
          'Unknown parameter(s): attachments.0.filename. Valid parameters for attachments.0: content_type, file_base64, file_name.';

        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const all = await connected.client.callTool({
          name: 'add_private_note',
          arguments: params,
        });
        await connected.close();
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const proxied = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'add_private_note', params },
        });

        expect(all.isError).toBe(true);
        expect(textOf(all)).toBe(
          `Input validation error: Invalid arguments for tool add_private_note: ${expected}`,
        );
        expect(proxied.isError).toBe(true);
        expect(textOf(proxied)).toBe(expected);
      });

      it('rejects an empty attachment_ids in "all" mode and through a proxy', async () => {
        const params = { ticket_id: 1, attachment_ids: [] };
        const expected =
          "Invalid parameter(s): attachment_ids: attachment_ids cannot be empty: omit it to collect the attachments of the ticket's comments";

        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const all = await connected.client.callTool({
          name: 'get_ticket_attachments',
          arguments: params,
        });
        await connected.close();
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const proxied = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'get_ticket_attachments', params },
        });

        expect(all.isError).toBe(true);
        expect(textOf(all)).toBe(
          `Input validation error: Invalid arguments for tool get_ticket_attachments: ${expected}`,
        );
        expect(proxied.isError).toBe(true);
        expect(textOf(proxied)).toBe(expected);
      });

      it('caps attachment_ids at 25 through a proxy too', async () => {
        const params = {
          ticket_id: 1,
          attachment_ids: Array.from({ length: 26 }, (_, i) => i + 1),
        };
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const proxied = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'get_ticket_attachments', params },
        });
        expect(proxied.isError).toBe(true);
        expect(textOf(proxied)).toBe(
          'Invalid parameter(s): attachment_ids: attachment_ids takes at most 25 ids: split a longer selection over several calls',
        );
      });

      it('names an attachment id that is not on the ticket instead of listing it under the ticket', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_ticket_attachments',
          arguments: { ticket_id: 1, attachment_ids: [30002, 77777] },
        });
        const texts = (result.content as Array<{ type: string; text?: string }>)
          .slice(0, 2)
          .map((block) => block.text);
        expect(result.isError).toBeFalsy();
        expect(texts).toEqual([
          '# Attachments for ticket #1 (1 total)',
          'Not attachments of ticket #1 (absent from all its comments), so not listed: 77777.',
        ]);
      });

      it('lists real attachments before inline ones and names skipped inline copies, through a proxy', async () => {
        const file = (id: number, inline: boolean) => ({
          id,
          file_name: `f-${id}.pdf`,
          content_url: `https://testsubdomain.zendesk.com/attachments/token/def/?name=f-${id}.pdf`,
          content_type: 'application/pdf',
          size: 4,
          inline,
        });
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
            HttpResponse.json({
              comments: [
                {
                  id: 1,
                  body: '',
                  author_id: 1,
                  public: true,
                  created_at: '2026-01-01T00:00:00Z',
                  attachments: [file(1, true)],
                },
                {
                  id: 2,
                  body: '',
                  author_id: 1,
                  public: true,
                  created_at: '2026-01-02T00:00:00Z',
                  attachments: [file(2, true), file(3, false)],
                },
              ],
              meta: { has_more: false, after_cursor: '' },
            }),
          ),
        );
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const result = await connected.client.callTool({
          name: 'zendesk_tickets',
          arguments: { operation: 'get_ticket_attachments', params: { ticket_id: 1 } },
        });
        const texts = (result.content as Array<{ text?: string }>).map((block) =>
          (block.text ?? '').replace(/ — https\S+/, ''),
        );
        expect(texts).toEqual([
          '# Attachments for ticket #1 (2 total)',
          '1 repeated inline attachment(s) skipped (ids 2): same type and size as one already listed, as when a reply quotes an earlier email.',
          '**f-3.pdf** (id 3, application/pdf, 4 bytes)',
          '**f-1.pdf** (id 1, application/pdf, 4 bytes)',
        ]);
      });

      it('advertises nested objects as closed over the wire, so a client sees the strictness', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const { tools } = await connected.client.listTools();
        const schema = tools.find((tool) => tool.name === 'update_ticket')?.inputSchema as {
          additionalProperties?: unknown;
          properties: Record<string, { items?: { additionalProperties?: unknown } }>;
        };
        expect(schema.additionalProperties).toBe(false);
        expect(schema.properties['custom_fields']?.items?.additionalProperties).toBe(false);
      });

      it('rejects a call to an unknown tool with a JSON-RPC invalid-params error', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        await expect(
          connected.client.callTool({ name: 'nope', arguments: {} }),
        ).rejects.toMatchObject({
          code: -32602,
          message: expect.stringContaining('Tool nope not found'),
        });
      });

      it('rejects an unknown parameter through a proxy instead of silently dropping it (#100)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'single' }));
        const result = await connected.client.callTool({
          name: 'zendesk',
          arguments: { operation: 'list_tickets', params: { per_page: 3 } },
        });
        expect(result.isError).toBe(true);
        const text = textOf(result);
        expect(text).toContain('per_page');
        expect(text).toContain('page_size');
      });

      it('lists content tags with defaults applied and filters by name prefix (#132)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));

        // No arguments: the schema defaults (sort=name, page_size=30) are
        // applied by the SDK, so the full referential comes back enumerable.
        const all = await connected.client.callTool({
          name: 'list_content_tags',
          arguments: {},
        });
        expect(all.isError).toBeFalsy();
        const allText = textOf(all);
        expect(allText).toContain('ai');
        expect(allText).toContain('mistral');

        // name_prefix narrows the listing to a single tag.
        const filtered = await connected.client.callTool({
          name: 'list_content_tags',
          arguments: { name_prefix: 'mi' },
        });
        expect(filtered.isError).toBeFalsy();
        const filteredText = textOf(filtered);
        expect(filteredText).toContain('mistral');
        expect(filteredText).not.toContain('scanner');
      });

      it('sorts articles by title without a locale, in "all" mode and through a proxy (#508)', async () => {
        const seen: string[] = [];
        mswServer.use(
          http.get(
            'https://testsubdomain.zendesk.com/api/v2/help_center/en-us/articles',
            ({ request }) => {
              seen.push(new URL(request.url).search);
              return HttpResponse.json({
                articles: [{ ...MOCK_PROMOTED_ARTICLE, title: 'Default locale article' }],
              });
            },
          ),
        );
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const direct = await connected.client.callTool({
          name: 'list_articles',
          arguments: { sort_by: 'title' },
        });
        await connected.close();
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));
        const proxied = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: { operation: 'list_articles', params: { sort_by: 'title' } },
        });
        for (const result of [direct, proxied]) {
          expect(result.isError).toBeFalsy();
          expect(textOf(result)).toContain('Default locale article');
        }
        // The schema defaults apply on both routes.
        const query = '?page%5Bsize%5D=100&sort_by=title&sort_order=asc';
        expect(seen).toEqual([query, query]);
      });

      it('compares translations, surfacing the outdated flag and section status over the wire (#135)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'compare_translations',
          arguments: { article_id: 5000, source_locale: 'fr', target_locale: 'en-us' },
        });

        expect(result.isError).toBeFalsy();
        const text = textOf(result);
        // en-us is outdated:true in the translations-list fixture.
        expect(text).toContain('outdated flag');
        expect(text.toLowerCase()).toContain('yes');
        // Per-section presence status, not a word-count verdict.
        expect(text).toContain('| Idx | Heading | Status');
        expect(text).not.toContain('different');
      });

      it('walks the end-user journey through the requests proxy (#48)', async () => {
        // The opt-in namespace has to be named, both here and in production.
        connected = await harness.connect(
          makeConfig({ mode: 'namespace', namespaces: ['requests'] }),
        );

        const forms = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: { operation: 'list_request_forms', params: {} },
        });
        expect(forms.isError).toBeFalsy();
        expect(textOf(forms)).toContain('Report a bug');

        // The form spec is the cross-call join: the form carries field ids, and
        // the field definitions come from a second endpoint.
        const spec = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: { operation: 'get_request_form', params: { form_id: 900 } },
        });
        expect(spec.isError).toBeFalsy();
        expect(textOf(spec)).toContain('How severe is it? (field id 360000000001)');

        const submitted = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: {
            operation: 'create_request',
            params: {
              subject: 'Export is broken',
              body: 'Nothing downloads.',
              form_id: 900,
              custom_fields: [{ id: 360000000001, value: 'severity_2' }],
            },
          },
        });
        expect(submitted.isError).toBeFalsy();
        expect(textOf(submitted)).toContain('submitted');

        const thread = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: {
            operation: 'get_request',
            params: { request_id: 5001, include_comments: true },
          },
        });
        expect(thread.isError).toBeFalsy();
        expect(textOf(thread)).toContain('Comment by Sam Support (support agent)');
      });

      it('refuses to report a phantom solve through the requests proxy (#48)', async () => {
        connected = await harness.connect(
          makeConfig({ mode: 'namespace', namespaces: ['requests'] }),
        );

        // Request 5002 is unassigned, so Zendesk would answer 200 and change
        // nothing. Over the wire, that must read as a refusal, not a success.
        const result = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: { operation: 'mark_request_solved', params: { request_id: 5002 } },
        });
        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('cannot be marked solved by you');
      });

      it('cannot reach a ticket operation through the requests proxy (#48)', async () => {
        connected = await harness.connect(
          makeConfig({ mode: 'namespace', namespaces: ['requests'] }),
        );

        // Each proxy dispatches only within its own namespace, so the end-user
        // proxy must not be a back door to the agent surface.
        const result = await connected.client.callTool({
          name: 'zendesk_requests',
          arguments: { operation: 'create_ticket', params: { subject: 'x', description: 'y' } },
        });
        expect(textOf(result)).toContain('Unknown operation "create_ticket"');
      });

      it('audits then publishes a section translation through the help_center proxy (#224)', async () => {
        connected = await harness.connect(makeConfig({ mode: 'namespace' }));

        // Section 600 has a `fr` translation that is still a draft, so the audit
        // must report it as a draft rather than as missing.
        const audit = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: { operation: 'find_translation_gaps', params: { locale: 'fr' } },
        });
        expect(audit.isError).toBeFalsy();
        expect(textOf(audit)).toContain('(600) — draft translation (not published)');

        const published = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: {
            operation: 'set_section_translation',
            params: { section_id: 600, locale: 'fr', draft: false },
          },
        });
        expect(published.isError).toBeFalsy();
        expect(textOf(published)).toContain('Translation updated for section #600 in "fr"');

        // The category level is iso with the section one and shares the same
        // upsert, but its write path could not be validated against the live
        // tenant (#225, S12), so it gets its own wire-level pass here.
        const category = await connected.client.callTool({
          name: 'zendesk_help_center',
          arguments: {
            operation: 'set_category_translation',
            params: { category_id: 800, locale: 'fr', name: 'Général' },
          },
        });
        expect(category.isError).toBeFalsy();
        expect(textOf(category)).toContain('Translation updated for category #800 in "fr"');
      });

      it('archives a Help Center article over the wire when confirmed', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'archive_article',
          arguments: { article_id: 5000, confirm: true },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('Article #5000 archived');
      });

      it('reorders a Help Center article over the wire', async () => {
        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'reorder_article',
          arguments: { article_id: 5000, target: 'bottom' },
        });

        expect(result.isError).toBeFalsy();
        expect(textOf(result)).toContain('section #600');
      });

      it('surfaces a Zendesk API error as an MCP tool error', async () => {
        mswServer.use(errorHandlers.usersMeUnauthorized);

        connected = await harness.connect(makeConfig({ mode: 'all' }));
        const result = await connected.client.callTool({
          name: 'get_current_user',
          arguments: {},
        });

        expect(result.isError).toBe(true);
        expect(textOf(result)).toContain('Authentication failed');
      });
    });

    describe('SLA alerting', () => {
      // The mocked running metric breaches at 2099-06-18T21:37:00Z: 97 minutes
      // after this clock, inside the default 8h critical window for waits.
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2099-06-18T20:00:00Z'));
      });
      afterEach(() => {
        vi.useRealTimers();
      });

      const searchText = async (slaPush: boolean): Promise<string> => {
        connected = await harness.connect(makeConfig({ mode: 'all', slaPush }));
        const result = await connected.client.callTool({
          name: 'search_tickets',
          arguments: { query: 'status:open' },
        });
        return `${result.isError ? 'ERROR ' : ''}${textOf(result)}`;
      };

      it('pushes the urgency line into the SLA block under --sla-push', async () => {
        expect(await searchText(true)).toContain(
          '- **Urgency**: CRITICAL — requester_wait_time due in 1h37m',
        );
      });

      it('notifies a subscriber when an alert set changes', async () => {
        // The poll timer is faked too; the transports keep their real setTimeout.
        vi.useRealTimers();
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
        vi.setSystemTime(new Date('2099-06-18T20:00:00Z'));
        // A cache shorter than the poll, as in production (60s against 300s).
        connected = await harness.connect(
          makeConfig({
            mode: 'namespace',
            slaPollSeconds: 60,
            slaCacheTtlSeconds: 30,
            slaPush: true,
          }),
        );
        const updates: string[] = [];
        connected.client.setNotificationHandler('notifications/resources/updated', (n) => {
          updates.push(n.params.uri);
        });
        let searches = 0;
        const countSearches = ({ request }: { request: Request }): void => {
          if (new URL(request.url).pathname.endsWith('/search')) searches += 1;
        };
        mswServer.events.on('request:start', countSearches);
        // 2025 subscribes; 2026 listens, the article URI riding along unpolled.
        const client = connected.client;
        let stop = async (): Promise<void> => {
          await client.unsubscribeResource({ uri: 'zendesk-sla://alerts/mine' });
        };
        let stopped = false;
        try {
          if (harness.era === '2025') {
            await client.subscribeResource({ uri: 'zendesk-sla://alerts/mine' });
          } else {
            const listen = await client.listen({
              resourceSubscriptions: ['zendesk-sla://alerts/mine', 'zendesk-hc://articles/1'],
            });
            // biome-ignore lint/suspicious/noConditionalExpect: only the 2026 handshake reports a honored filter to check.
            expect(listen.honoredFilter.resourceSubscriptions).toContain(
              'zendesk-sla://alerts/mine',
            );
            stop = () => listen.close();
          }
          // The subscription takes its baseline first.
          await vi.waitFor(() => expect(searches).toBe(1));
          // The CRITICAL metric is now reported breached: the alert set changed.
          mswServer.use(
            http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
              HttpResponse.json({
                results: [
                  {
                    ...MOCK_TICKET,
                    slas: {
                      policy_metrics: [
                        {
                          metric: 'requester_wait_time',
                          stage: 'active',
                          breach_at: '2099-06-18T19:00:00Z',
                        },
                      ],
                    },
                  },
                ],
                count: 1,
              }),
            ),
          );
          await vi.advanceTimersByTimeAsync(60_000);
          await vi.waitFor(() => expect(searches).toBe(2));
          await vi.waitFor(() => expect(updates).toEqual(['zendesk-sla://alerts/mine']));
          // No one listening any more: polling stops.
          stopped = true;
          await stop();
          await vi.advanceTimersByTimeAsync(120_000);
          expect(searches).toBe(2);
        } finally {
          // A failed assertion must not leave a counter or a poll behind for the next tests.
          mswServer.events.removeListener('request:start', countSearches);
          if (!stopped) await stop().catch(() => undefined);
        }
      });

      it('pushes no urgency line by default, and keeps the SLA block', async () => {
        const text = await searchText(false);
        expect(text).toMatch(/^Results: 1\n\n## Ticket #1/);
        expect(text).toContain('### SLA');
        expect(text).not.toContain('Urgency');
      });
    });
  });
};
