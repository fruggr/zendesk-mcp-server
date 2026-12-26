import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  CHARACTER_LIMIT,
  DEFAULT_LOCALE_TTL_MS,
  MAX_BASE64_INPUT_CHARS,
} from '../../../src/constants';
import type { ToolContext } from '../../../src/tools/definitions';
import { createHelpCenterTools } from '../../../src/tools/help-center';
import {
  MOCK_ARTICLE,
  MOCK_BRAND,
  MOCK_BRAND_SECOND,
  MOCK_CATEGORY,
  MOCK_CATEGORY_TRANSLATION,
  MOCK_LOCALES,
  MOCK_SECTION,
  MOCK_SECTION_TRANSLATION,
  MOCK_TRANSLATION,
  manyContentTagsHandler,
  promotedArticlesHandler,
  withTranslationsSideload,
} from '../../msw-handlers';
import { mswServer } from '../../setup';
import { withCaller } from '../../tool-context';
import { firstText } from '../../tool-result';

const ctx: ToolContext = {
  subdomain: 'testsubdomain',
  resolveBrandSubdomain: (idOrSubdomain: string) =>
    Promise.resolve(/^\d+$/.test(idOrSubdomain) ? `brand${idOrSubdomain}` : idOrSubdomain),
  getToken: () => 'test-token',
};
const HC_BASE = 'https://testsubdomain.zendesk.com/api/v2/help_center';

const helpCenterTools = (context: ToolContext) =>
  withCaller(createHelpCenterTools(context), context);

const findTool = (name: string) => {
  const tools = helpCenterTools(ctx);
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`Tool ${name} not found`);
  return tool;
};

describe('help center tools', () => {
  it('creates 29 tools when no --brand-ids is set (list_brands stays hidden)', () => {
    expect(helpCenterTools(ctx)).toHaveLength(29);
  });

  it('creates 30 tools in multi mode (list_brands exposed)', () => {
    const multiCtx: ToolContext = { ...ctx, brandIds: ['424242', '777777'] };
    expect(helpCenterTools(multiCtx)).toHaveLength(30);
  });

  it('creates 30 tools in all mode (list_brands exposed)', () => {
    const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
    expect(helpCenterTools(allCtx)).toHaveLength(30);
  });

  it('creates 29 tools in single-lock mode (list_brands stays hidden)', () => {
    const singleCtx: ToolContext = { ...ctx, brandIds: ['424242'] };
    expect(helpCenterTools(singleCtx)).toHaveLength(29);
  });

  describe('brand_id field gating per mode', () => {
    // The account-wide Guide tools (permission groups, content tags) have no
    // brand dimension and never take brand_id.
    const accountWide = new Set([
      'list_permission_groups',
      'list_content_tags',
      'create_content_tag',
      'list_user_segments',
    ]);

    it('no brand-scoped tool has a brand_id field when --brand-ids is unset', () => {
      const lacking = helpCenterTools(ctx)
        .filter((t) => !accountWide.has(t.name))
        .filter((t) => 'brand_id' in t.inputSchema.shape)
        .map((t) => t.name);
      expect(lacking).toEqual([]);
    });

    it('no brand-scoped tool has a brand_id field in single-lock mode', () => {
      const singleCtx: ToolContext = { ...ctx, brandIds: ['424242'] };
      const lacking = helpCenterTools(singleCtx)
        .filter((t) => !accountWide.has(t.name))
        .filter((t) => 'brand_id' in t.inputSchema.shape)
        .map((t) => t.name);
      expect(lacking).toEqual([]);
    });

    it.each([
      ['unset', undefined],
      ['single-lock', ['424242']],
    ])('no tool description mentions brands when --brand-ids is %s', (_mode, brandIds) => {
      // Unset and single-lock promise the tool surface of a single-brand
      // install: brand vocabulary there is noise an agent cannot act on.
      const mentioning = helpCenterTools({ ...ctx, brandIds })
        .filter((t) => /brand/i.test(t.description))
        .map((t) => t.name);
      expect(mentioning).toEqual([]);
    });

    it('every brand-scoped tool has a REQUIRED brand_id field in multi mode', () => {
      const multiCtx: ToolContext = { ...ctx, brandIds: ['424242', '777777'] };
      const tools = helpCenterTools(multiCtx).filter(
        (t) => !accountWide.has(t.name) && t.name !== 'list_brands',
      );
      expect(tools.length).toBeGreaterThan(0);
      for (const tool of tools) {
        const field = tool.inputSchema.shape['brand_id'];
        expect(field, `${tool.name} missing brand_id`).toBeDefined();
        // Required, not optional: parsing without it must fail.
        expect(tool.inputSchema.safeParse({}).success, `${tool.name} brand_id optional`).toBe(
          false,
        );
      }
    });

    it('every brand-scoped tool has a REQUIRED brand_id field in all mode', () => {
      const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
      const tool = helpCenterTools(allCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      expect(tool.inputSchema.shape['brand_id']).toBeDefined();
      expect(tool.inputSchema.safeParse({}).success).toBe(false);
      expect(tool.inputSchema.safeParse({ brand_id: 424242 }).success).toBe(true);
    });

    it('accepts a SUBDOMAIN string as brand_id, not only a numeric id', () => {
      // Regression: the description tells the caller to pass one of the allowed
      // subdomains (e.g. 'docs'), but a bare z.number() rejected the string at
      // validation time before the resolver (which accepts both) could see it.
      const multiCtx: ToolContext = { ...ctx, brandIds: ['support', 'docs'] };
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      expect(tool.inputSchema.safeParse({ brand_id: 'docs' }).success).toBe(true);
      expect(tool.inputSchema.safeParse({ brand_id: 424242 }).success).toBe(true);
      // Still rejected: missing, and an empty string is not a valid subdomain.
      expect(tool.inputSchema.safeParse({}).success).toBe(false);
      expect(tool.inputSchema.safeParse({ brand_id: '' }).success).toBe(false);
    });

    it('list_user_segments has NO brand_id field even in multi mode (segments are account-wide)', () => {
      // User segments are shared across brands — the endpoint has no brand
      // dimension — so requiring brand_id would force a meaningless parameter.
      const multiCtx: ToolContext = { ...ctx, brandIds: ['424242', '777777'] };
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_user_segments');
      if (!tool) throw new Error('list_user_segments not found');
      expect('brand_id' in tool.inputSchema.shape).toBe(false);
      // And it parses with no params at all.
      expect(tool.inputSchema.safeParse({}).success).toBe(true);
    });

    it('list_user_segments does NOT scope the request to a brand host (account-wide)', async () => {
      // The fetch must hit the account default host, not a per-brand host,
      // matching the topology resource's unscoped /user_segments fetch.
      let seenUrl = '';
      mswServer.use(
        http.get(`${HC_BASE}/user_segments`, ({ request }) => {
          seenUrl = request.url;
          return HttpResponse.json({ user_segments: [] });
        }),
      );
      const multiCtx: ToolContext = { ...ctx, brandIds: ['424242', '777777'] };
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_user_segments');
      if (!tool) throw new Error('list_user_segments not found');
      await tool.handler({});
      expect(seenUrl).toContain('testsubdomain.zendesk.com');
    });
  });

  describe('list_brands', () => {
    const multiCtx: ToolContext = { ...ctx, brandIds: ['360001234567', '424242'] };

    it('is absent when --brand-ids is unset', () => {
      expect(helpCenterTools(ctx).find((t) => t.name === 'list_brands')).toBeUndefined();
    });

    it('is absent in single-lock mode', () => {
      const singleCtx: ToolContext = { ...ctx, brandIds: ['424242'] };
      expect(helpCenterTools(singleCtx).find((t) => t.name === 'list_brands')).toBeUndefined();
    });

    it('lists the account brands from the Support API (not Help Center)', async () => {
      const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
      const tool = helpCenterTools(allCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      expect(text).toContain('Main brand');
      expect(text).toContain('360001234567');
    });

    it('is read-only', () => {
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      expect(tool.readOnly).toBe(true);
    });

    it('follows cursor pagination so later brands are not dropped', async () => {
      const base = 'https://testsubdomain.zendesk.com/api/v2';
      mswServer.use(
        http.get(`${base}/brands`, ({ request }) => {
          const url = new URL(request.url);
          if (url.searchParams.get('page[after]') === 'cursor2') {
            return HttpResponse.json({
              brands: [{ ...MOCK_BRAND, id: 2, name: 'Second brand' }],
              meta: { has_more: false, after_cursor: '' },
            });
          }
          return HttpResponse.json({
            brands: [{ ...MOCK_BRAND, id: 1, name: 'First brand' }],
            meta: { has_more: true, after_cursor: 'cursor2' },
          });
        }),
      );
      const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
      const tool = helpCenterTools(allCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      expect(text).toContain('First brand');
      expect(text).toContain('Second brand');
    });

    it('fails loudly when /brands keeps signalling more pages without a usable cursor', async () => {
      // The tool shares the resolver's pagination walk, stuck-cursor guard
      // included: a stuck or offset-paginating server must surface as an error,
      // not an endless loop or a silently truncated listing.
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/brands', () =>
          HttpResponse.json({ brands: [], meta: { has_more: true, after_cursor: '' } }),
        ),
      );
      const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
      const tool = helpCenterTools(allCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      await expect(tool.handler({})).rejects.toThrow(/no usable after_cursor/);
    });

    it('bypasses the shared resolver cache so the listing is always fresh', async () => {
      // list_brands is the discovery/diagnostic surface: it must NOT be served
      // from the resolver's memoised brand list, so it walks /brands itself on
      // every call.
      let calls = 0;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/brands', () => {
          calls += 1;
          return HttpResponse.json({ brands: [MOCK_BRAND, MOCK_BRAND_SECOND] });
        }),
      );
      const allCtx: ToolContext = { ...ctx, brandIds: ['all'] };
      const tool = helpCenterTools(allCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      await tool.handler({});
      await tool.handler({});
      expect(calls).toBe(2);
    });

    it('filters the listing to the allowed brands in multi mode', async () => {
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      // The /brands mock returns MOCK_BRAND (360001234567) and Second brand
      // (424242); the allow-list keeps both.
      expect(text).toContain('Main brand');
      expect(text).toContain('424242');
    });

    it('drops brands outside the allow-list in multi mode', async () => {
      const narrowCtx: ToolContext = { ...ctx, brandIds: ['424242', '999999'] };
      const tool = helpCenterTools(narrowCtx).find((t) => t.name === 'list_brands');
      if (!tool) throw new Error('list_brands not found');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      expect(text).toContain('424242');
      expect(text).not.toContain('Main brand');
    });
  });

  describe('brand scoping (--brand-ids)', () => {
    const singleCtx: ToolContext = { ...ctx, brandIds: ['424242'] };
    const multiCtx: ToolContext = { ...ctx, brandIds: ['424242', '777777'] };

    it('scopes Help Center reads to the locked brand host in single mode', async () => {
      let seenUrl = '';
      mswServer.use(
        http.get('https://brand424242.zendesk.com/api/v2/help_center/categories', ({ request }) => {
          seenUrl = request.url;
          return HttpResponse.json({ categories: [MOCK_CATEGORY] });
        }),
      );
      const tool = helpCenterTools(singleCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      const result = await tool.handler({});
      expect(seenUrl).toContain('/help_center/categories');
      expect(firstText(result)).toContain('General');
    });

    it('scopes Help Center writes to the locked brand host in single mode', async () => {
      let seenUrl = '';
      mswServer.use(
        http.put(
          'https://brand424242.zendesk.com/api/v2/help_center/articles/9001',
          ({ request }) => {
            seenUrl = request.url;
            return HttpResponse.json({ article: MOCK_ARTICLE });
          },
        ),
      );
      const tool = helpCenterTools(singleCtx).find((t) => t.name === 'update_article');
      if (!tool) throw new Error('update_article not found');
      await tool.handler({ article_id: 9001, promoted: true });
      expect(seenUrl).toContain('/help_center/articles/9001');
    });

    it('scopes a per-call brand_id to that brand host in multi mode', async () => {
      let seenUrl = '';
      mswServer.use(
        http.get('https://brand777777.zendesk.com/api/v2/help_center/categories', ({ request }) => {
          seenUrl = request.url;
          return HttpResponse.json({ categories: [MOCK_CATEGORY] });
        }),
      );
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      const result = await tool.handler({ brand_id: 777777 });
      expect(seenUrl).toContain('/help_center/categories');
      expect(firstText(result)).toContain('General');
    });

    it('rejects a missing brand_id in multi mode', async () => {
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      await expect(tool.handler({})).rejects.toThrow(/brand_id is required/);
    });

    it('rejects a per-call brand_id outside the allow-list in multi mode', async () => {
      const tool = helpCenterTools(multiCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      await expect(tool.handler({ brand_id: 999999 })).rejects.toThrow(/not allowed/);
    });

    it('rejects a per-call brand_id in single-lock mode (no field, strict parse)', async () => {
      const tool = helpCenterTools(singleCtx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      // brand_id is absent from the schema, so a hand-crafted call that passes
      // it anyway is rejected by the resolver, before any request.
      await expect(tool.handler({ brand_id: 424242 })).rejects.toThrow(/brand_id/);
      await expect(tool.handler({ brand_id: 999999 })).rejects.toThrow(/brand_id/);
    });

    it('rejects a per-call brand_id when --brand-ids is unset', async () => {
      const tool = helpCenterTools(ctx).find((t) => t.name === 'list_categories');
      if (!tool) throw new Error('list_categories not found');
      await expect(tool.handler({ brand_id: 424242 })).rejects.toThrow(/brand_id/);
    });
  });

  describe('list_promoted_articles', () => {
    it('states it takes no filter parameters rather than advising pagination when truncating', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/articles`, () =>
          HttpResponse.json({
            articles: Array.from({ length: 300 }, (_, i) => ({
              ...MOCK_ARTICLE,
              id: 8000 + i,
              title: 'x'.repeat(150),
              promoted: true,
            })),
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
      );
      const text = firstText(await findTool('list_promoted_articles').handler({})) ?? '';
      expect(text).toContain(
        'list_promoted_articles takes no filter parameters, so this listing cannot be narrowed from the call; read a single article with get_article.',
      );
      expect(text).not.toContain('Use pagination or filters');
    });

    it('lists only the promoted articles, with the admin-only status note', async () => {
      mswServer.use(promotedArticlesHandler);
      const tool = findTool('list_promoted_articles');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';

      expect(text).toContain('Featured guide'); // promoted (5001)
      expect(text).toContain('5001');
      expect(text).not.toContain('How to test'); // non-promoted (5000) filtered out
      // The admin-only caveat rides along on each promoted article.
      expect(text).toContain('**Promoted**');
      expect(text).toMatch(/Help Center admin|Guide admin/);
    });

    it('reports when nothing is promoted', async () => {
      // The default /articles handler returns a single non-promoted article.
      const tool = findTool('list_promoted_articles');
      const result = await tool.handler({});
      expect(firstText(result)).toContain('No promoted articles');
    });

    it('flags truncation and the API cost when the scan hits the page cap', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/articles`, () =>
          HttpResponse.json({
            articles: [{ ...MOCK_ARTICLE, id: 5001, promoted: true }],
            meta: { has_more: true, after_cursor: 'next-cursor' },
            count: 100,
          }),
        ),
      );
      const tool = findTool('list_promoted_articles');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      expect(text).toMatch(/cap|omitted|missing/i);
      expect(text).toMatch(/Zendesk API request/i); // surfaces the cost to the LLM
    });

    it('surfaces the scan cost when it fans out over several pages', async () => {
      let n = 0;
      mswServer.use(
        http.get(`${HC_BASE}/articles`, () => {
          n += 1;
          return HttpResponse.json({
            articles: [{ ...MOCK_ARTICLE, id: 5000 + n, promoted: true }],
            meta: { has_more: n < 2, after_cursor: n < 2 ? 'next' : '' },
            count: 2,
          });
        }),
      );
      const tool = findTool('list_promoted_articles');
      const result = await tool.handler({});
      const text = firstText(result) ?? '';
      expect(text).not.toMatch(/cap/i); // not truncated
      expect(text).toContain('2 Zendesk API requests');
    });
  });

  describe('search_articles', () => {
    it('searches articles', async () => {
      const tool = findTool('search_articles');
      const result = await tool.handler({ query: 'testing', per_page: 100, page: 1 });
      expect(firstText(result)).toContain('How to test');
    });

    it('does not include article body', async () => {
      const tool = findTool('search_articles');
      const result = await tool.handler({ query: 'testing', per_page: 100, page: 1 });
      expect(firstText(result)).not.toContain('Testing guide');
    });
  });

  describe('get_article', () => {
    it('routes a truncated article to the section tools instead of advising pagination', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id`, () =>
          HttpResponse.json({
            article: { ...MOCK_ARTICLE, body: `<p>${'x'.repeat(CHARACTER_LIMIT)}</p>` },
          }),
        ),
      );
      const tool = findTool('get_article');
      const text = tool.handler({ article_id: 5000 }).then(firstText);
      await expect(text).resolves.toContain('get_article_section');
      await expect(text).resolves.not.toContain('Use pagination or filters');
    });

    it('returns article with translations list', async () => {
      const tool = findTool('get_article');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toContain('How to test');
      expect(firstText(result)).toContain('Available translations');
      expect(firstText(result)).toContain('fr');
    });

    it('supports locale parameter', async () => {
      const tool = findTool('get_article');
      const result = await tool.handler({ article_id: 5000, locale: 'fr' });
      expect(firstText(result)).toContain('5000');
    });

    it('does not show the large-article hint on small articles', async () => {
      const tool = findTool('get_article');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).not.toContain('get_article_outline');
    });

    it('prepends a hint pointing to get_article_outline on large articles (by size)', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id`, () =>
          HttpResponse.json({
            article: { ...MOCK_ARTICLE, body: '<p>x</p>'.repeat(500) },
          }),
        ),
      );
      const tool = findTool('get_article');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toContain('get_article_outline');
      expect(firstText(result)).toContain('update_article_section');
    });

    const withBody = (body: string) =>
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id`, () =>
          HttpResponse.json({ article: { ...MOCK_ARTICLE, body } }),
        ),
      );

    it('leaves a short article with many sections alone: the section count is not a size', async () => {
      withBody('<h2>A</h2><p>1</p><h2>B</h2><p>2</p><h2>C</h2><p>3</p><h2>D</h2><p>4</p>');
      const result = await findTool('get_article').handler({ article_id: 5000 });
      expect(firstText(result)).not.toContain('Large article');
    });

    it('triggers on the body size alone, from 3000 characters, and reports the section count', async () => {
      const body = `<h2>A</h2><p>${'x'.repeat(2983)}</p>`;
      expect(body).toHaveLength(3000);
      withBody(body);
      const result = await findTool('get_article').handler({ article_id: 5000 });
      expect((firstText(result) ?? '').split('\n').slice(0, 4).join('\n')).toMatchInlineSnapshot(`
        "> ⚠ Large article (3000 chars, 1 sections).
        > For targeted edits, prefer get_article_outline + get_article_section +
        > update_article_section to avoid re-sending the full body on each write.
        ## How to test (5000)"
      `);
    });

    it('stays silent one character under the threshold', async () => {
      withBody(`<p>${'x'.repeat(2992)}</p>`);
      const result = await findTool('get_article').handler({ article_id: 5000 });
      expect(firstText(result)).not.toContain('Large article');
    });
  });

  describe('update_article_translation description', () => {
    it('steers callers toward update_article_section for targeted edits', () => {
      const tool = findTool('update_article_translation');
      expect(tool.description).toContain('update_article_section');
    });
  });

  describe('get_article description', () => {
    it('mentions get_article_outline as a lighter alternative', () => {
      const tool = findTool('get_article');
      expect(tool.description).toContain('get_article_outline');
    });
  });

  describe('list_categories', () => {
    it('lists categories', async () => {
      const tool = findTool('list_categories');
      const result = await tool.handler({ page_size: 25 });
      expect(firstText(result)).toContain('General');
    });
  });

  describe('list_sections', () => {
    it('lists sections', async () => {
      const tool = findTool('list_sections');
      const result = await tool.handler({ page_size: 25 });
      expect(firstText(result)).toContain('FAQ');
    });

    it('filters by category_id', async () => {
      const tool = findTool('list_sections');
      const result = await tool.handler({ category_id: 800, page_size: 25 });
      expect(firstText(result)).toContain('FAQ');
    });
  });

  describe('list_articles', () => {
    it('lists articles', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({ page_size: 25 });
      expect(firstText(result)).toContain('How to test');
    });

    it('does not include article body', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({ page_size: 25 });
      expect(firstText(result)).not.toContain('Testing guide');
    });

    it('filters by section_id', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({ section_id: 600, page_size: 25 });
      expect(firstText(result)).toContain('How to test');
    });

    it('filters by locale', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({ locale: 'fr', page_size: 25 });
      expect(firstText(result)).toContain('How to test');
    });

    it('includes translation locales when include_translations is true', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({ page_size: 25, include_translations: true });
      expect(firstText(result)).toContain('Translations');
      expect(firstText(result)).toContain('fr');
      expect(firstText(result)).toContain('en-us');
    });

    it('supports sort_by and sort_order', async () => {
      const tool = findTool('list_articles');
      const result = await tool.handler({
        page_size: 25,
        sort_by: 'created_at',
        sort_order: 'desc',
      });
      expect(firstText(result)).toContain('How to test');
    });
  });

  // Zendesk only sorts by title on a path that names a locale (#508).
  describe('list_articles sorted by title', () => {
    let seen: URL[] = [];
    const seenPaths = () => seen.map((url) => url.pathname.split('/help_center')[1]);

    const recordUrl = ({ request }: { request: Request }): void => {
      seen.push(new URL(request.url));
    };

    beforeEach(() => {
      seen = [];
      mswServer.events.on('request:start', recordUrl);
    });

    afterEach(() => {
      mswServer.events.removeListener('request:start', recordUrl);
      vi.useRealTimers();
    });

    it('lists the default locale when none is given', async () => {
      const result = await findTool('list_articles').handler({
        page_size: 25,
        cursor: 'abc',
        sort_by: 'title',
        sort_order: 'desc',
      });
      expect(firstText(result)).toContain('How to test');
      expect(seenPaths()).toEqual(['/locales', '/en-us/articles']);
      expect(Object.fromEntries(seen[1]?.searchParams ?? [])).toEqual({
        'page[size]': '25',
        'page[after]': 'abc',
        sort_by: 'title',
        sort_order: 'desc',
      });
    });

    it('keeps the section filter', async () => {
      await findTool('list_articles').handler({ section_id: 600, sort_by: 'title' });
      expect(seenPaths()).toEqual(['/locales', '/en-us/sections/600/articles']);
    });

    it('uses the given locale without looking up the default one', async () => {
      await findTool('list_articles').handler({ locale: 'fr', sort_by: 'title' });
      expect(seenPaths()).toEqual(['/fr/articles']);
    });

    it('looks up no locale for another sort', async () => {
      await findTool('list_articles').handler({ sort_by: 'updated_at' });
      expect(seenPaths()).toEqual(['/articles']);
    });

    it('reuses the default locale until it expires', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const tool = findTool('list_articles');
      await tool.handler({ sort_by: 'title' });
      vi.advanceTimersByTime(DEFAULT_LOCALE_TTL_MS - 1);
      await tool.handler({ sort_by: 'title' });
      expect(seenPaths()).toEqual(['/locales', '/en-us/articles', '/en-us/articles']);

      mswServer.use(
        http.get(`${HC_BASE}/locales`, () =>
          HttpResponse.json({ ...MOCK_LOCALES, default_locale: 'fr' }),
        ),
      );
      vi.advanceTimersByTime(1);
      await tool.handler({ sort_by: 'title' });
      expect(seenPaths().slice(3)).toEqual(['/locales', '/fr/articles']);
    });

    it('does not remember a failed lookup', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/locales`, () => new HttpResponse(null, { status: 403 }), {
          once: true,
        }),
      );
      const tool = findTool('list_articles');
      await expect(tool.handler({ sort_by: 'title' })).rejects.toMatchObject({ status: 403 });
      expect(firstText(await tool.handler({ sort_by: 'title' }))).toContain('How to test');
    });

    it("uses each brand's own default locale", async () => {
      const brandBase = (id: number) => `https://brand${id}.zendesk.com/api/v2/help_center`;
      mswServer.use(
        ...[
          { id: 424242, locale: 'fr' },
          { id: 777777, locale: 'de' },
        ].flatMap(({ id, locale }) => [
          http.get(`${brandBase(id)}/locales`, () =>
            HttpResponse.json({ locales: [locale], default_locale: locale }),
          ),
          http.get(`${brandBase(id)}/${locale}/articles`, () =>
            HttpResponse.json({ articles: [MOCK_ARTICLE] }),
          ),
        ]),
      );
      const tool = helpCenterTools({ ...ctx, brandIds: ['424242', '777777'] }).find(
        (t) => t.name === 'list_articles',
      );
      if (!tool) throw new Error('list_articles not found');
      await tool.handler({ brand_id: 424242, sort_by: 'title' });
      await tool.handler({ brand_id: 777777, sort_by: 'title' });
      expect(seen.map((url) => `${url.host}${url.pathname.split('/help_center')[1]}`)).toEqual([
        'brand424242.zendesk.com/locales',
        'brand424242.zendesk.com/fr/articles',
        'brand777777.zendesk.com/locales',
        'brand777777.zendesk.com/de/articles',
      ]);
    });
  });

  describe('list_article_translations', () => {
    it('lists translations for an article', async () => {
      const tool = findTool('list_article_translations');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toContain('fr');
      expect(firstText(result)).toContain('Comment tester');
    });

    it('does not include translation body', async () => {
      const tool = findTool('list_article_translations');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).not.toContain('Guide de test');
    });

    it('says the listing cannot be narrowed rather than advising pagination', async () => {
      // The schema is {article_id} alone — there is nothing to paginate (#265).
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/translations`, () =>
          HttpResponse.json({
            translations: Array.from({ length: 300 }, (_, i) => ({
              ...MOCK_TRANSLATION,
              id: 9000 + i,
              title: 'x'.repeat(100),
            })),
            count: 300,
          }),
        ),
      );
      const tool = findTool('list_article_translations');
      const text = firstText(await tool.handler({ article_id: 5000 })) ?? '';
      expect(text).toContain('list_article_translations takes only article_id');
      expect(text).not.toContain('Use pagination or filters');
    });
  });

  describe('create_article_translation', () => {
    it('creates a translation', async () => {
      const tool = findTool('create_article_translation');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'fr',
        title: 'Comment tester',
        body: '<p>Guide</p>',
        draft: false,
      });
      expect(firstText(result)).toContain('Translation created');
      expect(firstText(result)).toContain('"fr"');
    });
  });

  describe('update_article_translation', () => {
    it('updates a translation', async () => {
      const tool = findTool('update_article_translation');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'fr',
        title: 'Updated title',
      });
      expect(firstText(result)).toContain('Translation updated');
    });
  });

  // A locale-filtered listing does NOT hide a draft-translated node: with an admin
  // token it comes back under its draft name (#225). A description implying
  // otherwise would have an agent conclude "listed ⇒ published" on exactly the
  // path these tools exist to fix.
  describe('translation-gap tool descriptions', () => {
    it.each(['list_section_translations', 'list_category_translations', 'find_translation_gaps'])(
      '%s does not promise that a draft translation is hidden from the locale listing',
      (name) => {
        const { description } = findTool(name);
        expect(description).toMatch(/draft.*may still be listed|may still be listed.*draft/is);
        expect(description).not.toMatch(/omits.*unpublished draft|invisible to list_sections/is);
      },
    );
  });

  // Sections and categories are iso by design, so every behaviour is asserted on
  // BOTH levels from one table: a new case cannot land on one level only.
  // Categories need that most — live validation of their write path was skipped
  // for want of an expendable category (#225, S12).
  const NODE_LEVELS = [
    {
      level: 'section',
      listTool: 'list_section_translations',
      writeTool: 'set_section_translation',
      idParam: 'section_id',
      nodeId: 600,
      segment: 'sections',
      fixture: MOCK_SECTION_TRANSLATION,
      // Ids of the fixture's own translations, and a name only that level uses.
      sourceTranslationId: 7100,
      targetTranslationId: 7101,
      localizedName: 'FAQ (fr)',
    },
    {
      level: 'category',
      listTool: 'list_category_translations',
      writeTool: 'set_category_translation',
      idParam: 'category_id',
      nodeId: 800,
      segment: 'categories',
      fixture: MOCK_CATEGORY_TRANSLATION,
      sourceTranslationId: 7200,
      targetTranslationId: 7201,
      localizedName: 'Général',
    },
  ] as const;

  describe.each(NODE_LEVELS)('$listTool', (node) => {
    const call = (extra: Record<string, unknown> = {}) =>
      findTool(node.listTool).handler({ [node.idParam]: node.nodeId, ...extra });

    it('reports each locale with its localized name, description state and draft state', async () => {
      const text = firstText(await call()) ?? '';
      expect(text).toContain(`Translation: en-us (${node.sourceTranslationId})`);
      expect(text).toContain(`Translation: fr (${node.targetTranslationId})`);
      // `title` is the localized NAME here, not an article title — the rendering
      // has to say so, otherwise the caller maps the wrong field back.
      expect(text).toContain(`**Name**: ${node.localizedName}`);
      expect(text).not.toContain('**Title**');
      expect(text).toContain('**Draft**: false');
      expect(text).toContain('**Description**: set');
    });

    it('renders an empty description as "empty" rather than dropping the line', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/${node.segment}/:id/translations`, () =>
          HttpResponse.json({ translations: [{ ...node.fixture, body: '' }] }),
        ),
      );
      expect(firstText(await call())).toContain('**Description**: empty');
    });

    it('surfaces the draft flag of an unpublished translation', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/${node.segment}/:id/translations`, () =>
          HttpResponse.json({
            translations: [{ ...node.fixture, locale: 'fr', draft: true }],
          }),
        ),
      );
      expect(firstText(await call())).toContain('**Draft**: true');
    });
  });

  describe.each(NODE_LEVELS)('$writeTool', (node) => {
    // Captures what actually reached Zendesk: the method, the path (locale
    // spelling included) and the `translation` payload.
    const captureWrites = () => {
      const writes: { method: string; path: string; payload: Record<string, unknown> }[] = [];
      const record = async (method: string, request: Request) => {
        const payload = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        writes.push({
          method,
          path: new URL(request.url).pathname,
          payload: (payload['translation'] as Record<string, unknown>) ?? {},
        });
      };
      mswServer.use(
        http.post(`${HC_BASE}/${node.segment}/:id/translations`, async ({ request }) => {
          await record('POST', request.clone());
          return HttpResponse.json({ translation: { ...node.fixture, locale: 'de' } });
        }),
        http.put(
          `${HC_BASE}/${node.segment}/:id/translations/:locale`,
          async ({ request, params }) => {
            await record('PUT', request.clone());
            return HttpResponse.json({
              translation: {
                ...node.fixture,
                locale: params['locale'] as string,
                draft: false,
              },
            });
          },
        ),
      );
      return writes;
    };

    const write = (extra: Record<string, unknown>) =>
      findTool(node.writeTool).handler({ [node.idParam]: node.nodeId, ...extra });

    it('creates the translation when the locale has none, mapping name/description', async () => {
      const writes = captureWrites();
      const result = await write({
        locale: 'de',
        name: 'Häufige Fragen',
        description: 'Oft gestellte Fragen',
      });
      expect(writes).toHaveLength(1);
      expect(writes[0]?.method).toBe('POST');
      expect(writes[0]?.path).toBe(
        `/api/v2/help_center/${node.segment}/${node.nodeId}/translations`,
      );
      expect(writes[0]?.payload).toEqual({
        locale: 'de',
        title: 'Häufige Fragen',
        body: 'Oft gestellte Fragen',
        // Creating publishes by default, so the node is actually reachable.
        draft: false,
      });
      expect(firstText(result)).toContain(
        `Translation created for ${node.level} #${node.nodeId} in "de"`,
      );
      expect(firstText(result)).toContain('(published)');
    });

    it('defaults the description to empty on creation rather than omitting it', async () => {
      const writes = captureWrites();
      await write({ locale: 'de', name: 'Häufige Fragen' });
      expect(writes[0]?.payload).toEqual({
        locale: 'de',
        title: 'Häufige Fragen',
        body: '',
        draft: false,
      });
    });

    it('honours draft: true on creation instead of publishing anyway', async () => {
      const writes = captureWrites();
      await write({ locale: 'de', name: 'Häufige Fragen', draft: true });
      expect(writes[0]?.payload).toMatchObject({ draft: true });
    });

    it('refuses to create without a name, naming the node and the locale', async () => {
      const writes = captureWrites();
      await expect(write({ locale: 'de' })).rejects.toThrow(
        new RegExp(
          `${node.level} #${node.nodeId} has no "de" translation yet.*"name" is required`,
          's',
        ),
      );
      expect(writes).toHaveLength(0);
    });

    it('updates an existing translation, sending only the fields passed', async () => {
      const writes = captureWrites();
      const result = await write({ locale: 'fr', draft: false });
      expect(writes).toHaveLength(1);
      expect(writes[0]?.method).toBe('PUT');
      // Publishing a draft must not blank the existing name or description.
      expect(writes[0]?.payload).toEqual({ draft: false });
      expect(firstText(result)).toContain(
        `Translation updated for ${node.level} #${node.nodeId} in "fr"`,
      );
      expect(firstText(result)).toContain('(published)');
    });

    it('clears the description when an empty string is passed explicitly', async () => {
      const writes = captureWrites();
      await write({ locale: 'fr', description: '' });
      expect(writes[0]?.payload).toEqual({ body: '' });
    });

    it("writes to Zendesk's spelling of the locale, not the caller's casing", async () => {
      const writes = captureWrites();
      await write({ locale: 'FR', name: 'Renamed' });
      expect(writes[0]?.method).toBe('PUT');
      expect(writes[0]?.path).toBe(
        `/api/v2/help_center/${node.segment}/${node.nodeId}/translations/fr`,
      );
    });

    it('refuses a no-op update rather than reporting a write that changed nothing', async () => {
      const writes = captureWrites();
      await expect(write({ locale: 'fr' })).rejects.toThrow(
        /Nothing to write.*already has a "fr" translation/s,
      );
      expect(writes).toHaveLength(0);
    });

    it('reports a translation left as a draft as not visible to end users', async () => {
      mswServer.use(
        http.put(`${HC_BASE}/${node.segment}/:id/translations/:locale`, () =>
          HttpResponse.json({ translation: { ...node.fixture, locale: 'fr', draft: true } }),
        ),
      );
      const result = await write({ locale: 'fr', draft: true });
      expect(firstText(result)).toContain('(draft, not visible to end users)');
    });
  });

  describe('find_translation_gaps', () => {
    it('does not call a scoped audit complete while its section listing spills over', async () => {
      // Scoped *and* incomplete: the handler fetches only the first page, so
      // "fix these and re-run" would hide the sections it never looked at.
      const many = Array.from({ length: 300 }, (_, i) => ({
        ...MOCK_SECTION,
        id: 9000 + i,
        name: `Section ${'x'.repeat(100)} ${i}`,
        translations: [],
      }));
      mswServer.use(
        http.get(`${HC_BASE}/categories/:id/sections`, () =>
          HttpResponse.json({
            sections: many,
            meta: { has_more: true, after_cursor: 'next-section-cursor' },
            count: many.length,
          }),
        ),
      );
      const tool = findTool('find_translation_gaps');
      const text = firstText(await tool.handler({ locale: 'fr', category_id: 800 }));
      expect(text).toContain('Response truncated');
      expect(text).toContain('section listing is incomplete');
      expect(text).toContain('list_sections');
      expect(text).not.toContain('then re-run it');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('does not advise category_id back at a caller who already passed it', async () => {
      const many = Array.from({ length: 300 }, (_, i) => ({
        ...MOCK_SECTION,
        id: 9000 + i,
        name: `Section ${'x'.repeat(100)} ${i}`,
        translations: [],
      }));
      mswServer.use(
        http.get(`${HC_BASE}/categories/:id/sections`, () =>
          HttpResponse.json({
            sections: many,
            meta: { has_more: false, after_cursor: '' },
            count: many.length,
          }),
        ),
      );
      const tool = findTool('find_translation_gaps');
      const text = firstText(await tool.handler({ locale: 'fr', category_id: 800 }));
      expect(text).toContain('Response truncated');
      expect(text).toContain('already scoped to one category');
      expect(text).not.toContain('narrow the audit to one branch');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('points at category_id rather than a pagination parameter when truncating', async () => {
      // Every listed section is a gap (its sideloaded translations are empty),
      // and long names push the report past the response character limit.
      const many = Array.from({ length: 300 }, (_, i) => ({
        ...MOCK_SECTION,
        id: 9000 + i,
        name: `Section ${'x'.repeat(100)} ${i}`,
        translations: [],
      }));
      mswServer.use(
        http.get(`${HC_BASE}/sections`, () =>
          HttpResponse.json({
            sections: many,
            meta: { has_more: false, after_cursor: '' },
            count: many.length,
          }),
        ),
      );
      const tool = findTool('find_translation_gaps');
      const text = firstText(await tool.handler({ locale: 'fr' }));
      expect(text).toContain('Response truncated');
      expect(text).toContain('category_id');
      expect(text).not.toContain('Use pagination or filters');
    });

    // The default fixtures give category 800 a published `fr` translation and
    // section 600 a draft one, i.e. one gap of each interesting kind once the
    // listing is widened.
    const seedTree = (sectionIds: number[], categoryIds: number[]) => {
      mswServer.use(
        http.get(`${HC_BASE}/sections`, ({ request }) =>
          HttpResponse.json({
            sections: withTranslationsSideload(
              request,
              'sections',
              sectionIds.map((id) => ({ ...MOCK_SECTION, id, name: `Section ${id}` })),
            ),
            meta: { has_more: false, after_cursor: '' },
            count: sectionIds.length,
          }),
        ),
        http.get(`${HC_BASE}/categories`, ({ request }) =>
          HttpResponse.json({
            categories: withTranslationsSideload(
              request,
              'categories',
              categoryIds.map((id) => ({ ...MOCK_CATEGORY, id, name: `Category ${id}` })),
            ),
            meta: { has_more: false, after_cursor: '' },
            count: categoryIds.length,
          }),
        ),
      );
    };

    // Every per-node translations call the audit makes, so a test can assert the
    // fan-out is gone rather than merely that the report still reads right.
    const countPerNodeCalls = (): { calls: string[] } => {
      const calls: string[] = [];
      mswServer.use(
        http.get(`${HC_BASE}/sections/:id/translations`, ({ params }) => {
          calls.push(`sections/${params['id']}`);
          return HttpResponse.json({ translations: [] });
        }),
        http.get(`${HC_BASE}/categories/:id/translations`, ({ params }) => {
          calls.push(`categories/${params['id']}`);
          return HttpResponse.json({ translations: [] });
        }),
      );
      return { calls };
    };

    it('tells a missing translation apart from an unpublished draft', async () => {
      seedTree([600, 601, 602], [800, 801]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(text).toContain('# Translation gaps — "fr"');
      expect(text).toContain('**Section 600** (600) — draft translation (not published)');
      expect(text).toContain('**Section 601** (601) — no translation');
      // 602 and 800 have a published `fr` translation, so they are not gaps.
      expect(text).not.toContain('(602)');
      expect(text).not.toContain('(800)');
      expect(text).toContain('**Category 801** (801) — no translation');
      expect(text).toContain('3 node(s) need a published "fr" translation');
      expect(text).toContain('set_section_translation');
    });

    it('reports the number of nodes actually scanned per level', async () => {
      seedTree([600, 601, 602], [800, 801]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      expect(firstText(result)).toContain('## Sections (3 scanned)');
      expect(firstText(result)).toContain('## Categories (2 scanned)');
    });

    it('says so positively when nothing is missing', async () => {
      seedTree([602], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(text).toContain(
        'No gaps: all 1 category/ies and 1 section(s) scanned have a published "fr" translation',
      );
      expect(text).not.toContain('node(s) need a published');
    });

    it('narrows the audit to one category, fetching that category directly', async () => {
      const paths: string[] = [];
      seedTree([600], [800, 801]);
      mswServer.use(
        http.get(`${HC_BASE}/categories/:id`, ({ request, params }) => {
          const url = new URL(request.url);
          paths.push(`${url.pathname}?include=${url.searchParams.get('include') ?? ''}`);
          return HttpResponse.json({
            category: withTranslationsSideload(request, 'categories', [
              { ...MOCK_CATEGORY, id: Number(params['id']), name: 'Legal' },
            ])[0],
          });
        }),
        http.get(`${HC_BASE}/categories/:cid/sections`, ({ request }) => {
          const url = new URL(request.url);
          paths.push(`${url.pathname}?include=${url.searchParams.get('include') ?? ''}`);
          return HttpResponse.json({
            sections: withTranslationsSideload(request, 'sections', [
              { ...MOCK_SECTION, id: 601, name: 'Section 601' },
            ]),
            meta: { has_more: false, after_cursor: '' },
            count: 1,
          });
        }),
      );
      const result = await findTool('find_translation_gaps').handler({
        locale: 'fr',
        category_id: 801,
      });
      const text = firstText(result) ?? '';
      // The scoped category is read on its own, not filtered out of a listing that
      // could omit it entirely — and both scoped paths carry the sideload too.
      expect(paths).toContain('/api/v2/help_center/categories/801?include=translations');
      expect(paths).toContain('/api/v2/help_center/categories/801/sections?include=translations');
      expect(text).toContain('## Categories (1 scanned)');
      expect(text).toContain('**Legal** (801) — no translation');
      expect(text).toContain('**Section 601** (601) — no translation');
      expect(text).not.toContain('(800)');
      expect(text).not.toContain('(600)');
    });

    it('does not sell an all-clear while part of the tree went unclassified', async () => {
      // Category 800 has a published `fr` translation, so the classified half is
      // clean — but the sections came back without the sideload. "No gaps" as the
      // bottom line would read as an audited, translated tree.
      seedTree([], [800]);
      mswServer.use(
        http.get(`${HC_BASE}/sections`, () =>
          HttpResponse.json({
            sections: [
              { ...MOCK_SECTION, id: 600, name: 'Section 600' },
              { ...MOCK_SECTION, id: 601, name: 'Section 601' },
            ],
            meta: { has_more: false, after_cursor: '' },
            count: 2,
          }),
        ),
      );
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(text).toContain('## Categories (1 scanned)');
      expect(text).toContain('## Sections (0 scanned)');
      expect(text).toContain('2 other node(s) could not be classified');
      expect(text).toContain('2 of 3 node(s) came back without the `translations` sideload');
    });

    it('does not claim an empty level is fully translated', async () => {
      seedTree([], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(text).toContain('## Sections (0 scanned)');
      expect(text).toContain('_(none to scan at this level)_');
      expect(text).not.toContain('every one scanned has a published translation\n\n_(none to');
    });

    it('warns when the audited locale is not active, instead of crying gap', async () => {
      seedTree([600], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'es' });
      const text = firstText(result) ?? '';
      // MOCK_LOCALES is en-us + fr.
      expect(text).toContain('"es" is not an active locale');
      expect(text).toContain('en-us, fr');
      expect(text).toContain('**Section 600** (600) — no translation');
    });

    it('does not warn for an active locale spelled with a different case', async () => {
      seedTree([600], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'FR' });
      expect(firstText(result)).not.toContain('is not an active locale');
    });

    it('audits a whole tree without a single per-node request', async () => {
      // The old scan read `draft` one node at a time and gave up past 60 nodes.
      // The sideload carries it on the listing itself, so size stops mattering.
      const { calls } = countPerNodeCalls();
      seedTree(
        Array.from({ length: 61 }, (_, i) => 1000 + i),
        [800, 801],
      );
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(calls).toEqual([]);
      expect(text).toContain('## Sections (61 scanned)');
      expect(text).toContain('## Categories (2 scanned)');
      expect(text).not.toContain('left unchecked');
      expect(text).not.toContain('ZENDESK_TRANSLATION_GAP_SCAN_MAX_NODES');
    });

    it('asks both listings for the translations sideload', async () => {
      const queries: Record<string, string> = {};
      mswServer.use(
        http.get(`${HC_BASE}/sections`, ({ request }) => {
          queries['sections'] = new URL(request.url).searchParams.get('include') ?? '';
          return HttpResponse.json({
            sections: withTranslationsSideload(request, 'sections', [MOCK_SECTION]),
            meta: { has_more: false, after_cursor: '' },
            count: 1,
          });
        }),
        http.get(`${HC_BASE}/categories`, ({ request }) => {
          queries['categories'] = new URL(request.url).searchParams.get('include') ?? '';
          return HttpResponse.json({
            categories: withTranslationsSideload(request, 'categories', [MOCK_CATEGORY]),
            meta: { has_more: false, after_cursor: '' },
            count: 1,
          });
        }),
      );
      await findTool('find_translation_gaps').handler({ locale: 'fr' });
      expect(queries).toEqual({ sections: 'translations', categories: 'translations' });
    });

    it('reads the draft flag off the sideload, not off a per-node call', async () => {
      // Section 600's `fr` translation is a draft in the fixtures. Serving the
      // per-node endpoint an empty list proves the verdict came from the listing:
      // had the tool called it, 600 would read "no translation" instead.
      const { calls } = countPerNodeCalls();
      seedTree([600], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      expect(calls).toEqual([]);
      expect(firstText(result)).toContain(
        '**Section 600** (600) — draft translation (not published)',
      );
    });

    it('refuses to call a node untranslated when the listing carried no sideload', async () => {
      // An `include` Zendesk doesn't honour is dropped silently, so the key would
      // simply be absent. Reading that as "no translation" would report the whole
      // Help Center as a gap; the audit must own up to what it could not classify.
      mswServer.use(
        http.get(`${HC_BASE}/sections`, () =>
          HttpResponse.json({
            sections: [
              { ...MOCK_SECTION, id: 600, name: 'Section 600' },
              { ...MOCK_SECTION, id: 601, name: 'Section 601' },
            ],
            meta: { has_more: false, after_cursor: '' },
            count: 2,
          }),
        ),
        http.get(`${HC_BASE}/categories`, () =>
          HttpResponse.json({
            categories: [{ ...MOCK_CATEGORY, id: 800 }],
            meta: { has_more: false, after_cursor: '' },
            count: 1,
          }),
        ),
      );
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      const text = firstText(result) ?? '';
      expect(text).not.toContain('no translation');
      expect(text).toContain('## Sections (0 scanned)');
      expect(text).toContain('came back without the `translations` sideload');
      expect(text).toContain('3 of 3');
    });

    it('flags a tree too large to enumerate from a single listing page', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/sections`, () =>
          HttpResponse.json({
            sections: [MOCK_SECTION],
            meta: { has_more: true, after_cursor: 'next' },
            count: 1,
          }),
        ),
      );
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      expect(firstText(result)).toContain('only the first page of each was considered');
    });

    it('matches the sideloaded locale whatever casing the caller passed', async () => {
      // Locales come back lower-cased from Zendesk, so a verbatim "FR" would match
      // nothing and report every node as untranslated while the active-locale check
      // (case-insensitive) stayed mute. Section 602 has a published `fr` one.
      seedTree([602], [800]);
      const result = await findTool('find_translation_gaps').handler({ locale: 'FR' });
      const text = firstText(result) ?? '';
      expect(text).not.toContain('(602)');
      expect(text).toContain('No gaps');
    });

    it('ignores the locales of nodes it was not asked about', async () => {
      // The sideload carries every locale, including ones `/locales` does not list
      // as active (a live tenant returned `en-150`). Only the audited one decides.
      seedTree([], [800]);
      mswServer.use(
        http.get(`${HC_BASE}/sections`, () =>
          HttpResponse.json({
            sections: [
              {
                ...MOCK_SECTION,
                id: 600,
                name: 'Section 600',
                translations: [
                  { ...MOCK_SECTION_TRANSLATION, locale: 'en-150', draft: true },
                  { ...MOCK_SECTION_TRANSLATION, locale: 'fr', draft: false },
                ],
              },
            ],
            meta: { has_more: false, after_cursor: '' },
            count: 1,
          }),
        ),
      );
      const result = await findTool('find_translation_gaps').handler({ locale: 'fr' });
      expect(firstText(result)).not.toContain('(600)');
    });
  });

  describe('list_permission_groups', () => {
    it('lists permission groups', async () => {
      const tool = findTool('list_permission_groups');
      const result = await tool.handler({});
      expect(firstText(result)).toContain('Editors');
      expect(firstText(result)).toContain('12001');
    });

    it('explains the Guide-admin requirement (and the fallback) on a 403', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/guide/permission_groups', () =>
          HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
        ),
      );
      const tool = findTool('list_permission_groups');
      const error = await tool.handler({}).then(
        () => {
          throw new Error('expected list_permission_groups to reject on 403');
        },
        (err: unknown) => err as Error,
      );
      expect(error.message).toMatch(/Guide.?admin|admin/i);
      expect(error.message).toMatch(/get_article/);
    });
  });

  describe('create_article', () => {
    it('creates an article with permission_group_id', async () => {
      const tool = findTool('create_article');
      const result = await tool.handler({
        section_id: 600,
        title: 'New article',
        body: '<p>Content</p>',
        permission_group_id: 12001,
        draft: true,
        promoted: false,
      });
      expect(firstText(result)).toContain('Article #5000 created');
    });
  });

  describe('update_article', () => {
    it('updates an article', async () => {
      const tool = findTool('update_article');
      const result = await tool.handler({ article_id: 5000, draft: false });
      expect(firstText(result)).toContain('Article #5000 updated');
    });

    it('forwards position to reposition the article within its section', async () => {
      const tool = findTool('update_article');
      const result = await tool.handler({ article_id: 5000, position: 7 });
      expect(firstText(result)).toContain('**Position**: 7');
    });

    it('documents how to move an article to the end of its section', () => {
      const tool = findTool('update_article');
      const field = tool.inputSchema.shape['position'] as { description?: string };
      expect(field.description).toContain('P + 1');
      expect(tool.inputSchema.parse({ article_id: 5000, position: 3 })).toMatchObject({
        position: 3,
      });
    });
  });

  describe('reorder_article', () => {
    // Stateful, so the tool's post-write verification sees the effect a real
    // manual section would produce. The options cover the other two cases
    // reorder_article has to handle: a section that ignores positions because it
    // is auto-sorted, and a reference article living in another section.
    const seedSection = (
      sectionId: number,
      articles: Array<{ id: number; position: number }>,
      opts: {
        fixedOrder?: number[];
        foreignSections?: Record<number, number>;
        missing?: number[];
        failPutOn?: number;
      } = {},
    ) => {
      const state = new Map(articles.map((a) => [a.id, a.position]));
      const writes: Array<{ id: number; position: number }> = [];
      const listPaths: string[] = [];
      const article = (id: number, secId: number) => ({
        ...MOCK_ARTICLE,
        id,
        section_id: secId,
        position: state.get(id) ?? 0,
      });
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id`, ({ params }) => {
          const id = Number(params['id']);
          if (opts.missing?.includes(id)) return new HttpResponse(null, { status: 404 });
          return HttpResponse.json({
            article: article(id, opts.foreignSections?.[id] ?? sectionId),
          });
        }),
        // Locale-scoped path: reorder_article lists the section under the
        // article's locale (Zendesk 400s the locale-less endpoint when the
        // section's default sort is locale-dependent).
        http.get(`${HC_BASE}/:locale/sections/${sectionId}/articles`, ({ request }) => {
          listPaths.push(new URL(request.url).pathname);
          const ids = opts.fixedOrder
            ? opts.fixedOrder
            : [...state.entries()].sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([id]) => id);
          const ordered = ids.map((id) => article(id, sectionId));
          return HttpResponse.json({
            articles: ordered,
            meta: { has_more: false, after_cursor: '' },
            count: ordered.length,
          });
        }),
        http.put(`${HC_BASE}/articles/:id`, async ({ request, params }) => {
          const id = Number(params['id']);
          if (opts.failPutOn === id) return new HttpResponse(null, { status: 500 });
          const body = (await request.json().catch(() => ({}))) as {
            article?: { position?: number };
          };
          const position = body.article?.position;
          if (typeof position === 'number') {
            state.set(id, position);
            writes.push({ id, position });
          }
          return HttpResponse.json({ article: { ...MOCK_ARTICLE, id, position } });
        }),
      );
      return { writes, listPaths };
    };

    const seq = (n: number, position: number) =>
      Array.from({ length: n }, (_, i) => ({ id: i + 1, position }));

    it('lists the section scoped to the article locale (avoids the locale-less 400)', async () => {
      const { listPaths } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 1 },
      ]);
      await findTool('reorder_article').handler({ article_id: 1, target: 'bottom' });
      // MOCK_ARTICLE.source_locale is "en-us"; every section listing must carry it.
      expect(listPaths.length).toBeGreaterThan(0);
      expect(listPaths.every((p) => p.includes('/en-us/sections/600/articles'))).toBe(true);
    });

    it('moves an article to the bottom in a single write', async () => {
      const { writes } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 1 },
        { id: 3, position: 2 },
      ]);
      const result = await findTool('reorder_article').handler({ article_id: 1, target: 'bottom' });
      expect(writes).toEqual([{ id: 1, position: 3 }]);
      expect(firstText(result)).toContain('moved to bottom');
      expect(firstText(result)).toContain('1 article repositioned');
    });

    it('moves an article before a reference using an existing gap (single write)', async () => {
      const { writes } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 10 },
        { id: 3, position: 20 },
      ]);
      const result = await findTool('reorder_article').handler({
        article_id: 3,
        target: 'before',
        reference_article_id: 2,
      });
      expect(writes).toEqual([{ id: 3, position: 1 }]);
      expect(firstText(result)).toContain('before article #2');
    });

    it('breaks ties to move a tied article to the top (the #134 case)', async () => {
      const { writes } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 0 },
        { id: 3, position: 0 },
        { id: 4, position: 0 },
      ]);
      const result = await findTool('reorder_article').handler({ article_id: 4, target: 'top' });
      // id 4 already at 0 is left alone; siblings bumped so it is uniquely first.
      expect(writes).toEqual([
        { id: 1, position: 1 },
        { id: 2, position: 2 },
        { id: 3, position: 3 },
      ]);
      expect(firstText(result)).toContain('moved to top');
    });

    it('renumbers the section contiguously when normalize is true', async () => {
      const { writes } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 5 },
        { id: 3, position: 9 },
      ]);
      await findTool('reorder_article').handler({
        article_id: 3,
        target: 'top',
        normalize: true,
      });
      expect(writes).toEqual([
        { id: 3, position: 0 },
        { id: 1, position: 1 },
        { id: 2, position: 2 },
      ]);
    });

    it('reports a no-op when the article is already in place', async () => {
      const { writes } = seedSection(600, [
        { id: 1, position: 0 },
        { id: 2, position: 1 },
      ]);
      const result = await findTool('reorder_article').handler({ article_id: 1, target: 'top' });
      expect(writes).toEqual([]);
      expect(firstText(result)).toContain('already positioned');
    });

    it('detects an auto-sorted section after writing and returns guidance', async () => {
      // GET always returns the same order regardless of written positions.
      const { writes } = seedSection(
        600,
        [
          { id: 1, position: 0 },
          { id: 2, position: 1 },
          { id: 3, position: 2 },
        ],
        { fixedOrder: [1, 2, 3] },
      );
      const result = await findTool('reorder_article').handler({ article_id: 3, target: 'top' });
      expect(writes.length).toBeGreaterThan(0); // writes were attempted
      expect(firstText(result)).toContain('sorted automatically');
      expect(firstText(result)).toContain('Order articles by');
    });

    it('refuses a large reorder without confirm, then proceeds with confirm', async () => {
      const seeded = seedSection(600, seq(25, 0)); // 25 articles tied at 0
      const tool = findTool('reorder_article');
      const refused = await tool.handler({ article_id: 25, target: 'top' });
      expect(seeded.writes).toEqual([]); // nothing written
      expect(firstText(refused)).toContain('above the safety threshold');

      const seeded2 = seedSection(600, seq(25, 0));
      const done = await findTool('reorder_article').handler({
        article_id: 25,
        target: 'top',
        confirm: true,
      });
      expect(seeded2.writes.length).toBe(24); // 24 siblings bumped, id 25 stays at 0
      expect(firstText(done)).toContain('moved to top');
    });

    it('short-circuits an auto-sorted section up front without writing, at any size', async () => {
      // A strict inversion in the effective order is proof the section ignores
      // position; the tool must refuse before writing regardless of the write count.
      const { writes } = seedSection(
        600,
        [
          { id: 1, position: 5 },
          { id: 2, position: 3 },
          { id: 3, position: 8 },
        ],
        { fixedOrder: [1, 2, 3] }, // positions 5,3,8 along the display order → inversion
      );
      const result = await findTool('reorder_article').handler({ article_id: 3, target: 'top' });
      expect(writes).toEqual([]); // refused before any write, even though it's a small reorder
      expect(firstText(result)).toContain('sorted automatically');
    });

    it('reports how far it got and that a re-run is safe when a write fails midway', async () => {
      const { writes } = seedSection(
        600,
        [
          { id: 1, position: 0 },
          { id: 2, position: 0 },
          { id: 3, position: 0 },
          { id: 4, position: 0 },
        ],
        { failPutOn: 2 },
      );
      // Moving id 4 to top writes 1->1, 2->2, 3->3; the write to id 2 fails.
      await expect(
        findTool('reorder_article').handler({ article_id: 4, target: 'top' }),
      ).rejects.toThrow(/failed after 1\/3 position write\(s\) \(on article #2\)[\s\S]*re-running/);
      expect(writes).toEqual([{ id: 1, position: 1 }]); // only the write before the failure applied
    });

    it('rejects target before/after without a reference', async () => {
      await expect(
        findTool('reorder_article').handler({ article_id: 1, target: 'before' }),
      ).rejects.toThrow(/requires reference_article_id/);
    });

    it('rejects a reference on top/bottom targets', async () => {
      await expect(
        findTool('reorder_article').handler({
          article_id: 1,
          target: 'top',
          reference_article_id: 2,
        }),
      ).rejects.toThrow(/must be omitted/);
    });

    it('rejects a reference equal to the moved article', async () => {
      await expect(
        findTool('reorder_article').handler({
          article_id: 1,
          target: 'before',
          reference_article_id: 1,
        }),
      ).rejects.toThrow(/must differ/);
    });

    it('reports when the reference is in a different section', async () => {
      seedSection(600, [{ id: 1, position: 0 }], { foreignSections: { 2: 700 } });
      await expect(
        findTool('reorder_article').handler({
          article_id: 1,
          target: 'after',
          reference_article_id: 2,
        }),
      ).rejects.toThrow(/section #700/);
    });

    it('reports when the reference article does not exist', async () => {
      seedSection(600, [{ id: 1, position: 0 }], { missing: [2] });
      await expect(
        findTool('reorder_article').handler({
          article_id: 1,
          target: 'before',
          reference_article_id: 2,
        }),
      ).rejects.toThrow(/#2 was not found/);
    });

    it('validates the target enum via the schema', () => {
      const tool = findTool('reorder_article');
      expect(() => tool.inputSchema.parse({ article_id: 1, target: 'sideways' })).toThrow();
      expect(tool.inputSchema.parse({ article_id: 1, target: 'top' })).toMatchObject({
        target: 'top',
        normalize: false,
        confirm: false,
      });
    });
  });

  describe('archive_article', () => {
    it('archives the article when confirm is true', async () => {
      const tool = findTool('archive_article');
      const result = await tool.handler({ article_id: 5000, confirm: true });
      expect(firstText(result)).toContain('Article #5000 archived');
    });

    it('refuses without archiving when confirm is false', async () => {
      // The default MSW handler returns 204, so a regressed guard would let the
      // call succeed and this assertion would fail — no extra override needed.
      const tool = findTool('archive_article');
      await expect(tool.handler({ article_id: 5000, confirm: false })).rejects.toThrow(/confirm/i);
    });

    it('requires confirm in the schema', () => {
      const tool = findTool('archive_article');
      expect(() => tool.inputSchema.parse({ article_id: 5000 })).toThrow();
      expect(tool.inputSchema.parse({ article_id: 5000, confirm: true })).toMatchObject({
        confirm: true,
      });
    });

    it('is annotated as a destructive write operation', () => {
      const tool = findTool('archive_article');
      expect(tool.readOnly).toBe(false);
      expect(tool.annotations.destructiveHint).toBe(true);
    });

    it('points callers to update_article draft for a plain unpublish', () => {
      const tool = findTool('archive_article');
      expect(tool.description).toContain('update_article');
    });
  });

  describe('list_content_tags', () => {
    it('lists content tags sorted by name ascending, spanning past the old cap', async () => {
      const tool = findTool('list_content_tags');
      const result = await tool.handler({ sort_by: 'name', sort_order: 'asc', page_size: 30 });
      const text = firstText(result) ?? '';
      expect(text).toContain('scanner');
      expect(text).toContain('ct_001');
      // The tags #132 could not confirm are now enumerable, and the listing
      // reaches past `debug mode` (the alphabetical point the old cap stopped at).
      expect(text.indexOf('ai')).toBeLessThan(text.indexOf('debug mode'));
      expect(text.indexOf('debug mode')).toBeLessThan(text.indexOf('mistral'));
    });

    it('reverses order for descending sort', async () => {
      const tool = findTool('list_content_tags');
      const result = await tool.handler({ sort_by: 'name', sort_order: 'desc', page_size: 30 });
      const text = firstText(result) ?? '';
      expect(text.indexOf('mistral')).toBeLessThan(text.indexOf('ai'));
    });

    it('filters by name prefix', async () => {
      const tool = findTool('list_content_tags');
      const result = await tool.handler({
        name_prefix: 'mi',
        sort_by: 'name',
        sort_order: 'asc',
        page_size: 30,
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('mistral');
      expect(text).not.toContain('scanner');
    });

    it('surfaces the pagination cursor when more results remain', async () => {
      mswServer.use(manyContentTagsHandler);
      const tool = findTool('list_content_tags');
      const result = await tool.handler({ sort_by: 'name', sort_order: 'asc', page_size: 1 });
      const text = firstText(result) ?? '';
      expect(text).toContain('More available');
      expect(text).toContain('next-page-cursor');
    });

    it('caps page_size at the content-tags endpoint limit of 30 (#162)', () => {
      const tool = findTool('list_content_tags');
      // The Guide content-tags endpoint 400s on page[size] > 30, so the schema
      // rejects out-of-range values instead of letting them hit the API.
      expect(() => tool.inputSchema.parse({ page_size: 31 })).toThrow();
      expect(tool.inputSchema.parse({ page_size: 30 })).toMatchObject({ page_size: 30 });
      // Default is the endpoint's max, not the shared 100 that used to leak in.
      expect(tool.inputSchema.parse({})['page_size']).toBe(30);
    });
  });

  describe('create_content_tag', () => {
    it('creates a content tag', async () => {
      const tool = findTool('create_content_tag');
      const result = await tool.handler({ name: 'accessibility' });
      expect(firstText(result)).toContain('Content tag created');
      expect(firstText(result)).toContain('accessibility');
    });
  });

  describe('list_labels', () => {
    it('lists article labels', async () => {
      const tool = findTool('list_labels');
      const result = await tool.handler({});
      expect(firstText(result)).toContain('getting-started');
    });

    it('states it takes no filter parameters rather than advising pagination when truncating', async () => {
      // A tool whose inputSchema is z.object({}) cannot be narrowed at all, so
      // the generic "use pagination or filters" notice is unactionable (#265).
      mswServer.use(
        http.get(`${HC_BASE}/articles/labels`, () =>
          HttpResponse.json({
            labels: Array.from({ length: 400 }, (_, i) => ({
              id: 7000 + i,
              name: 'x'.repeat(100),
            })),
            count: 400,
          }),
        ),
      );
      const tool = findTool('list_labels');
      const text = firstText(await tool.handler({})) ?? '';
      // "filter": in multi/all brand mode the tool does take brand_id.
      expect(text).toContain('list_labels takes no filter parameters');
      expect(text).not.toContain('Use pagination or filters');
    });
  });

  describe('list_user_segments', () => {
    it('lists user segments', async () => {
      const tool = findTool('list_user_segments');
      const result = await tool.handler({});
      expect(firstText(result)).toContain('Signed-in users');
      expect(firstText(result)).toContain('15001');
    });

    it('explains the Guide-admin requirement (and the fallback) on a 403', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/user_segments`, () =>
          HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
        ),
      );
      const tool = findTool('list_user_segments');
      const error = await tool.handler({}).then(
        () => {
          throw new Error('expected list_user_segments to reject on 403');
        },
        (err: unknown) => err as Error,
      );
      // update_article keeps an omitted field, so "omit it for everyone" holds on create only.
      expect(error.message).toMatchInlineSnapshot(
        `"list_user_segments reads Help Center user segments (GET /help_center/user_segments), which Zendesk restricts to Guide admins / Help Center managers. The current token lacks that role (HTTP 403). To set an article's visibility without it, reuse the user_segment_id of an existing article (get_article). On create_article, omitting user_segment_id makes the article visible to everyone; on update_article, omitting it keeps the current visibility."`,
      );
    });
  });

  describe('list_article_attachments', () => {
    it('lists attachments for an article', async () => {
      const tool = findTool('list_article_attachments');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toContain('screenshot.png');
      expect(firstText(result)).toContain('20001');
    });

    it('reports an explicit message when the article has no attachments', async () => {
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/attachments`, () =>
          HttpResponse.json({ article_attachments: [], count: 0 }),
        ),
      );
      const tool = findTool('list_article_attachments');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toBe('No attachments found on article #5000.');
    });
  });

  describe('create_article_attachment', () => {
    // #205: an unbounded base64 field lets one call build a JSON-RPC message past
    // the stdio ReadBuffer ceiling, which closes the transport instead of failing
    // the call.
    it('rejects a file past the base64 ceiling, naming limit and size', () => {
      const tool = findTool('create_article_attachment');
      const oversized = 'a'.repeat(MAX_BASE64_INPUT_CHARS + 4);
      const result = tool.inputSchema.safeParse({
        article_id: 5000,
        file_name: 'huge.bin',
        file_base64: oversized,
        content_type: 'application/octet-stream',
      });
      expect(result.success).toBe(false);
      if (result.success) return;
      const message = result.error.issues.map((i) => i.message).join(' ');
      expect(message).toContain(String(MAX_BASE64_INPUT_CHARS));
      expect(message).toContain(String(oversized.length));
    });

    it('creates an attachment', async () => {
      const tool = findTool('create_article_attachment');
      const result = await tool.handler({
        article_id: 5000,
        file_name: 'doc.pdf',
        file_base64: btoa('fake content'),
        content_type: 'application/pdf',
      });
      expect(firstText(result)).toContain('Attachment created');
      expect(firstText(result)).toContain('screenshot.png');
    });
  });

  describe('get_article_outline', () => {
    it('returns compact outline with sections and available translations', async () => {
      const tool = findTool('get_article_outline');
      const result = await tool.handler({ article_id: 5000 });
      const text = firstText(result) ?? '';
      expect(text).toContain('Outline — Article #5000');
      expect(text).toContain('Intro');
      expect(text).toContain('Setup');
      expect(text).toContain('Available translations');
      expect(text).toContain('fr');
      expect(text).toContain('en-us');
    });

    it('flags outdated translations', async () => {
      const tool = findTool('get_article_outline');
      const result = await tool.handler({ article_id: 5000 });
      expect(firstText(result)).toContain('(outdated)');
    });
  });

  describe('get_article_section', () => {
    // A single section has nothing narrower to page to, so the notice offers the
    // one lever that exists — the more compact Markdown rendering — and never
    // advises a parameter the tool does not accept (#265).
    const hugeArticle = () =>
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/translations/:locale`, () =>
          HttpResponse.json({
            translation: {
              ...MOCK_TRANSLATION,
              body: `<h2>Setup</h2><p>${'x'.repeat(CHARACTER_LIMIT)}</p>`,
            },
          }),
        ),
      );

    it('offers the markdown rendering when a truncated section was asked for as html', async () => {
      hugeArticle();
      const tool = findTool('get_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'en-us',
        section_index: 0,
        format: 'html',
      });
      const text = firstText(result);
      expect(text).toContain('format="markdown"');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('states plainly that nothing narrower exists when markdown still overflows', async () => {
      hugeArticle();
      const tool = findTool('get_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'en-us',
        section_index: 0,
        format: 'markdown',
      });
      const text = firstText(result);
      expect(text).toContain('this single section already exceeds the limit');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('returns a single section as markdown', async () => {
      const tool = findTool('get_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'en-us',
        section_index: 1,
        format: 'markdown',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('Setup');
      expect(text).toContain('one two three four');
      expect(text).toContain('Format: markdown');
    });

    it('returns html when format=html', async () => {
      const tool = findTool('get_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'en-us',
        section_index: 1,
        format: 'html',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('<p>');
      expect(text).toContain('Format: html');
    });

    it('throws when section_index is out of range', async () => {
      const tool = findTool('get_article_section');
      await expect(
        tool.handler({ article_id: 5000, locale: 'en-us', section_index: 99 }),
      ).rejects.toThrow();
    });

    it('defaults format to "html" for round-trip safety', () => {
      const tool = findTool('get_article_section');
      const parsed = tool.inputSchema.parse({
        article_id: 5000,
        locale: 'en-us',
        section_index: 0,
      });
      expect((parsed as { format: string }).format).toBe('html');
    });
  });

  describe('update_article_section', () => {
    it('updates a section and confirms the new word count', async () => {
      const tool = findTool('update_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'fr',
        section_index: 1,
        content: 'un deux trois',
        format: 'markdown',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('Section [1]');
      expect(text).toContain('updated for article #5000');
      expect(text).toContain('(fr)');
    });

    it('accepts raw HTML when format=html', async () => {
      const tool = findTool('update_article_section');
      const result = await tool.handler({
        article_id: 5000,
        locale: 'fr',
        section_index: 0,
        content: '<p>Nouveau contenu</p>',
        format: 'html',
      });
      expect(firstText(result)).toContain('updated for article #5000');
    });

    it('defaults format to "html" for round-trip safety', () => {
      const tool = findTool('update_article_section');
      const parsed = tool.inputSchema.parse({
        article_id: 5000,
        locale: 'fr',
        section_index: 0,
        content: '<p>x</p>',
      });
      expect((parsed as { format: string }).format).toBe('html');
    });

    const BODY = '<p>Intro</p><h2>Related articles</h2><ul><li>old</li></ul>';

    const stubBody = (body = BODY) => {
      const puts: string[] = [];
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/translations/:locale`, () =>
          HttpResponse.json({ translation: { ...MOCK_TRANSLATION, body } }),
        ),
        http.put(`${HC_BASE}/articles/:id/translations/:locale`, async ({ request }) => {
          const { translation } = (await request.json()) as { translation: { body: string } };
          puts.push(translation.body);
          return HttpResponse.json({ translation: { ...MOCK_TRANSLATION, ...translation } });
        }),
      );
      return puts;
    };

    const run = async (params: Record<string, unknown>) => {
      const result = await findTool('update_article_section').handler({
        article_id: 5000,
        locale: 'en-us',
        format: 'html',
        ...params,
      });
      return firstText(result) ?? '';
    };

    describe('heading in content (issue #328)', () => {
      it('does not duplicate the heading when content repeats it, and says so', async () => {
        const puts = stubBody();
        const text = await run({
          section_index: 1,
          content: '<h2>Related articles</h2>\n<ul><li>new</li></ul>',
        });
        expect(puts).toEqual(['<p>Intro</p><h2>Related articles</h2><ul><li>new</li></ul>']);
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "Related articles" updated for article #5000 (en-us).
          New word count: 1.
          Note: removed a leading <h2> "Related articles" from content; the section heading is kept automatically and is not part of content."
        `);
      });

      it('strips the repeated heading from Markdown content too', async () => {
        const puts = stubBody();
        const text = await run({
          section_index: 1,
          format: 'markdown',
          content: '## Related articles\n\n- new',
        });
        expect(puts).toEqual(['<p>Intro</p><h2>Related articles</h2><ul>\n<li>new</li>\n</ul>']);
        expect(text).toContain('Note: removed a leading <h2> "Related articles"');
      });

      it('warns, without blocking the write, when content adds headings', async () => {
        const puts = stubBody();
        const text = await run({
          section_index: 1,
          content: '<p>a</p><h3>Sub</h3><p>b</p>',
        });
        expect(puts).toEqual(['<p>Intro</p><h2>Related articles</h2><p>a</p><h3>Sub</h3><p>b</p>']);
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "Related articles" updated for article #5000 (en-us).
          New word count: 1.
          Warning: content contains 1 heading(s) (h1-h3), so the article now has 3 sections (was 2); indexes after [1] shifted. Call get_article_outline before the next edit."
        `);
      });

      it('reports the lost intro rather than a shift when the section count stays put', async () => {
        const puts = stubBody();
        const text = await run({ section_index: 0, content: '<h2>Top</h2><p>y</p>' });
        expect(puts).toEqual([
          '<h2>Top</h2><p>y</p><h2>Related articles</h2><ul><li>old</li></ul>',
        ]);
        expect(text).toMatchInlineSnapshot(`
          "Section [0] "Top" updated for article #5000 (en-us).
          New word count: 1.
          Warning: content starts with a heading, so the intro no longer exists and section [0] is now a heading section (article: 2 sections, was 2). Call get_article_outline before the next edit."
        `);
      });

      it('reports an emptied intro, whose removal moves every later index down', async () => {
        const puts = stubBody();
        const text = await run({ section_index: 0, content: '' });
        expect(puts).toEqual(['<h2>Related articles</h2><ul><li>old</li></ul>']);
        expect(text).toMatchInlineSnapshot(`
          "Section [0] "(intro)" updated for article #5000 (en-us).
          New word count: 0.
          Warning: content is empty, so the intro no longer exists and every later section index moved down by one (article: 1 sections, was 2). Call get_article_outline before the next edit."
        `);
      });

      it('says the body is now empty when the emptied intro was the only section', async () => {
        const puts = stubBody('<p>Just an intro</p>');
        const text = await run({ section_index: 0, content: '' });
        expect(puts).toEqual(['']);
        expect(text).toMatchInlineSnapshot(`
          "Section [0] "(intro)" updated for article #5000 (en-us).
          New word count: 0.
          Warning: content is empty and the intro was the only section, so the article body is now empty."
        `);
      });

      it('keeps a same-titled heading of another level and warns instead of deleting it', async () => {
        const puts = stubBody();
        const text = await run({
          section_index: 1,
          content: '<h3>Related articles</h3><ul><li>x</li></ul>',
        });
        expect(puts).toEqual([
          '<p>Intro</p><h2>Related articles</h2><h3>Related articles</h3><ul><li>x</li></ul>',
        ]);
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "Related articles" updated for article #5000 (en-us).
          New word count: 0.
          Warning: content contains 1 heading(s) (h1-h3), so the article now has 3 sections (was 2); indexes after [1] shifted. Call get_article_outline before the next edit."
        `);
      });

      it('adds nothing to the response when content carries no heading', async () => {
        stubBody();
        const text = await run({ section_index: 1, content: '<p>one two</p>' });
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "Related articles" updated for article #5000 (en-us).
          New word count: 2."
        `);
      });

      it('reports both the removed duplicate and the remaining headings', async () => {
        stubBody();
        const text = await run({
          section_index: 1,
          content: '<h2>Related articles</h2><p>a</p><h3>Sub</h3>',
        });
        expect(text).toContain('Note: removed a leading <h2> "Related articles"');
        expect(text).toContain('Warning: content contains 1 heading(s)');
      });
    });

    describe('heading markup (issue #331)', () => {
      const MARKED_BODY =
        '<p>Intro</p><h2 id="faq" class="x">Fish &amp; <em>Chips</em></h2><p>old</p><h3>Sub</h3><p>tail</p>';

      it('PUTs the other headings back with their attributes and inline markup', async () => {
        const puts = stubBody(MARKED_BODY);
        await run({ section_index: 2, content: '<p>new</p>' });
        expect(puts).toEqual([
          '<p>Intro</p><h2 id="faq" class="x">Fish &amp; <em>Chips</em></h2><p>old</p><h3>Sub</h3><p>new</p>',
        ]);
      });

      it('keeps the heading of the edited section, also when a repeated heading is stripped', async () => {
        const puts = stubBody(
          '<p>Intro</p><h2 id="faq">Related articles</h2><ul><li>old</li></ul>',
        );
        const text = await run({
          section_index: 1,
          content: '<h2>Related articles</h2><ul><li>new</li></ul>',
        });
        expect(puts).toEqual([
          '<p>Intro</p><h2 id="faq">Related articles</h2><ul><li>new</li></ul>',
        ]);
        expect(text).toContain('Note: removed a leading <h2> "Related articles"');
      });
    });

    describe('heading rename (issue #493)', () => {
      const RENAME_BODY =
        '<p>Intro</p><h2 id="adresse">Old title</h2><p>keep me</p><h2 id="next">Next</h2><p>n</p>';

      it('renames the heading without content, keeping its id and the section body', async () => {
        const puts = stubBody(RENAME_BODY);
        const text = await run({ section_index: 1, heading: 'New title' });
        expect(puts).toEqual([
          '<p>Intro</p><h2 id="adresse">New title</h2><p>keep me</p><h2 id="next">Next</h2><p>n</p>',
        ]);
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "New title" updated for article #5000 (en-us).
          New word count: 2.
          Heading renamed: <h2> "Old title" -> "New title" (level kept; anchor #adresse kept, so links to it still work)."
        `);
      });

      it('warns that a heading without id or named anchor has no stable link target', async () => {
        stubBody('<h2>Billing</h2><p>x</p>');
        const text = await run({ section_index: 0, heading: 'Payments' });
        expect(text).toMatchInlineSnapshot(`
          "Section [0] "Payments" updated for article #5000 (en-us).
          New word count: 1.
          Heading renamed: <h2> "Billing" -> "Payments" (level kept).
          Note: the heading has no id or named anchor, so a link that targeted it through an anchor built from its old text no longer matches."
        `);
      });

      it('names every anchor it kept', async () => {
        stubBody('<h2 id="a"><a name="legacy">Old</a></h2><p>x</p>');
        const text = await run({ section_index: 0, heading: 'New' });
        expect(text).toContain(
          '(level kept; anchors #a, #legacy kept, so links to them still work).',
        );
      });

      it('renames the heading and replaces the content in a single write', async () => {
        const puts = stubBody(RENAME_BODY);
        const text = await run({
          section_index: 1,
          heading: 'New title',
          content: '<h2>New title</h2><p>fresh</p>',
        });
        expect(puts).toEqual([
          '<p>Intro</p><h2 id="adresse">New title</h2><p>fresh</p><h2 id="next">Next</h2><p>n</p>',
        ]);
        expect(text).toMatchInlineSnapshot(`
          "Section [1] "New title" updated for article #5000 (en-us).
          New word count: 1.
          Heading renamed: <h2> "Old title" -> "New title" (level kept; anchor #adresse kept, so links to it still work).
          Note: removed a leading <h2> "New title" from content; the section heading is kept automatically and is not part of content."
        `);
      });

      it('says when the inline markup of the old heading was dropped', async () => {
        stubBody('<h2 id="f">Fish &amp; <em>Chips</em></h2><p>x</p>');
        const text = await run({ section_index: 0, heading: 'Fish' });
        expect(text).toMatchInlineSnapshot(`
          "Section [0] "Fish" updated for article #5000 (en-us).
          New word count: 1.
          Heading renamed: <h2> "Fish & Chips" -> "Fish" (level kept; anchor #f kept, so links to it still work).
          Note: the old heading's inline markup (emphasis, code, links) was dropped; the heading is now plain text."
        `);
      });

      it('writes nothing when the heading is unchanged and no content is given', async () => {
        const puts = stubBody(RENAME_BODY);
        const text = await run({ section_index: 1, heading: 'Old title' });
        expect(puts).toEqual([]);
        expect(text).toMatchInlineSnapshot(
          `"Nothing written to article #5000 (en-us): section [1] <h2> already reads "Old title"."`,
        );
      });

      it('still writes the content when only the heading is unchanged', async () => {
        const puts = stubBody(RENAME_BODY);
        const text = await run({ section_index: 1, heading: 'Old title', content: '<p>new</p>' });
        expect(puts).toHaveLength(1);
        expect(text).toContain('Heading unchanged: <h2> already reads "Old title".');
      });

      it('refuses to rename the intro, before any write', async () => {
        const puts = stubBody(RENAME_BODY);
        await expect(run({ section_index: 0, heading: 'Intro' })).rejects.toThrow(
          'Section [0] is the heading-less intro',
        );
        expect(puts).toEqual([]);
      });

      it('refuses a call with neither content nor heading, before reading the article', async () => {
        let reads = 0;
        mswServer.use(
          http.get(`${HC_BASE}/articles/:id/translations/:locale`, () => {
            reads += 1;
            return HttpResponse.json({ translation: MOCK_TRANSLATION });
          }),
        );
        await expect(run({ section_index: 1 })).rejects.toThrow(
          'Nothing to write: pass content to replace the section body, heading to rename its heading, or both.',
        );
        expect(reads).toBe(0);
      });

      it('makes content optional and validates heading as one non-blank line', () => {
        const schema = findTool('update_article_section').inputSchema;
        const base = { article_id: 5000, locale: 'fr', section_index: 1 };
        expect(schema.safeParse(base).success).toBe(true);
        expect(schema.parse({ ...base, heading: '  New  ' })).toMatchObject({ heading: 'New' });
        expect(schema.safeParse({ ...base, heading: '   ' }).success).toBe(false);
        expect(schema.safeParse({ ...base, heading: 'a\nb' }).success).toBe(false);
        expect(schema.safeParse({ ...base, heading: 'a\rb' }).success).toBe(false);
        const json = z.toJSONSchema(schema, { io: 'input' }) as {
          required: string[];
          properties: Record<string, { description?: string }>;
        };
        expect(json.required).toEqual(['article_id', 'locale', 'section_index']);
        expect(json.properties['heading']?.description).toContain('id');
        expect(json.properties['content']?.description).toContain('Omit');
      });

      it('says in the first sentence that the heading text can be replaced', () => {
        const tool = findTool('update_article_section');
        const firstSentence = tool.description.slice(0, tool.description.indexOf('. ') + 1);
        expect(firstSentence).toContain('heading text');
      });
    });

    it('states that the heading is excluded in the first sentence, all a namespace proxy shows', () => {
      const tool = findTool('update_article_section');
      const firstSentence = tool.description.slice(0, tool.description.indexOf('. ') + 1);
      expect(firstSentence).toContain('heading excluded');
    });

    it('documents the intro section and the heading rules in the schema', () => {
      const tool = findTool('update_article_section');
      const props = (
        z.toJSONSchema(tool.inputSchema, { io: 'input' }) as {
          properties: Record<string, { description?: string }>;
        }
      ).properties;
      expect(props['section_index']?.description).toContain('heading-less intro');
      expect(props['content']?.description).toContain('heading excluded');
    });
  });

  describe('compare_translations', () => {
    it('returns a section diff table', async () => {
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('Translation diff');
      expect(text).toContain('| Idx | Heading | Status');
      expect(text).toContain('Setup');
    });

    it('does not flag a longer-but-faithful section as divergent (issue #135)', async () => {
      // en-us "Setup" is 4 words, fr "Setup" is 2 — a benign length gap that the
      // old word-count heuristic mislabelled `different`. Both are present, so it
      // must now be `ok`, and the ambiguous `different` status must be gone.
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('| 1 | Setup | ok |');
      expect(text).not.toContain('different');
    });

    it('flags the target as likely behind when the source was edited later', async () => {
      // Primary freshness signal, derived from updated_at: source (en-us) edited
      // after the target (fr) → the translation is very likely behind.
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/translations/:locale`, ({ params }) => {
          const locale = params['locale'] as string;
          const updated_at = locale === 'en-us' ? '2026-05-01T00:00:00Z' : '2026-01-01T00:00:00Z';
          return HttpResponse.json({
            translation: {
              ...MOCK_TRANSLATION,
              locale,
              updated_at,
              body: '<h2>Intro</h2><p>x</p>',
            },
          });
        }),
      );
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('Freshness');
      expect(text.toLowerCase()).toContain('behind');
    });

    it('reports the target as up to date when the source is not newer', async () => {
      // Both translations share the fixture updated_at, so the source is not
      // newer than the target → up to date.
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toMatch(/Freshness[^\n]*up to date/i);
    });

    it('surfaces the target outdated flag in the header when set', async () => {
      // en-us is outdated:true in the translations list fixture.
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'fr',
        target_locale: 'en-us',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('outdated flag');
      expect(text.toLowerCase()).toContain('yes');
    });

    it('matches the outdated flag case-insensitively against the locale list', async () => {
      // Zendesk accepts a mixed-case locale in the request URL but reports it
      // canonically lowercased in the list, so "EN-US" must still resolve to
      // the outdated:true en-us entry rather than falling back to "unknown".
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'fr',
        target_locale: 'EN-US',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('outdated flag');
      expect(text.toLowerCase()).toContain('yes');
      expect(text).not.toContain('unknown');
    });

    it('reports outdated "unknown" when the list omits the flag for an existing target', async () => {
      // The target translation exists but its list entry carries no `outdated`
      // field (some tenants omit it): degrade to "unknown" rather than crash or
      // invent a value. Not reproducible against a live tenant, so covered only
      // here.
      mswServer.use(
        http.get(`${HC_BASE}/articles/:id/translations`, () =>
          HttpResponse.json({
            translations: [{ ...MOCK_TRANSLATION, locale: 'fr' }],
          }),
        ),
      );
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toMatch(/Outdated[^\n]*unknown/i);
    });

    it('reports the target as not outdated when the flag is false', async () => {
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'fr',
      });
      const text = firstText(result) ?? '';
      expect(text).toMatch(/Outdated[^\n]*\bno\b/i);
    });

    it('reports a section missing in the target and a structural mismatch', async () => {
      // de has only the Intro section; en-us has Intro + Setup.
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'en-us',
        target_locale: 'de',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('| 1 | Setup | missing |');
      expect(text.toLowerCase()).toContain('mismatch');
    });

    it('reports a section present only in the target as extra', async () => {
      const tool = findTool('compare_translations');
      const result = await tool.handler({
        article_id: 5000,
        source_locale: 'de',
        target_locale: 'en-us',
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('| 1 | Setup | extra |');
    });

    it('description surfaces freshness and the outdated flag, and treats word counts as informational', () => {
      const tool = findTool('compare_translations');
      const description = tool.description.toLowerCase();
      expect(description).toContain('freshness');
      expect(description).toContain('outdated');
      expect(description).toContain('informational');
      // The old contract keyed the status off a 25% word-count ratio; that is gone.
      expect(tool.description).not.toContain('25%');
    });
  });
});
