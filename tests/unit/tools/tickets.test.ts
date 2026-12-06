import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as z from 'zod/v4';
import { CHARACTER_LIMIT, MAX_BASE64_INPUT_CHARS } from '../../../src/constants';
import type { ToolContext } from '../../../src/tools/definitions';
import { createTicketTools } from '../../../src/tools/tickets';
import { DEFAULT_SLA_THRESHOLDS } from '../../../src/utils/sla-thresholds';
import {
  auditsMorePageHandler,
  commentsMorePageHandler,
  commentsWithUsersSideloadHandler,
  MOCK_COMMENT,
  MOCK_COMMENT_NOTE,
  MOCK_SLA_SIDELOAD,
  MOCK_TICKET,
  MOCK_TICKET_ATTACHMENT_PDF,
  MOCK_UPLOAD,
  MOCK_USER,
  MOCK_VIEW,
  ticketWithNoSubscribersHandler,
  ticketWithSubscribersHandler,
} from '../../msw-handlers';
import { mswServer } from '../../setup';
import { testSlaService } from '../../sla-service';
import { testToolContext, withCaller } from '../../tool-context';
import { allTextOf, firstText, textAt } from '../../tool-result';

const ctx: ToolContext = testToolContext({
  subdomain: 'testsubdomain',
  getToken: () => 'test-token',
});

const ticketTools = (context: ToolContext) => withCaller(createTicketTools(context), context);

const findTool = (name: string) => {
  const tools = ticketTools(ctx);
  const tool = tools.find((t) => t.name === name);
  if (!tool) throw new Error(`Tool ${name} not found`);
  return tool;
};

// Count the batched user look-ups a tool makes: the "resolve nothing, call
// nothing" guarantee is invisible in the rendered text, so it has to be asserted
// on the wire. Echoes the same `User <id>` shape as the default handler.
const captureShowMany = (): URLSearchParams[] => {
  const seen: URLSearchParams[] = [];
  mswServer.use(
    http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', ({ request }) => {
      const query = new URL(request.url).searchParams;
      seen.push(query);
      const ids = (query.get('ids') ?? '').split(',').filter(Boolean).map(Number);
      return HttpResponse.json({
        users: ids.map((id) => ({ ...MOCK_USER, id, name: `User ${id}` })),
      });
    }),
  );
  return seen;
};

describe('ticket tools', () => {
  it('creates 19 tools (search_tickets lives here; the unified search is elsewhere)', () => {
    const tools = ticketTools(ctx);
    expect(tools).toHaveLength(19);
  });

  describe('get_ticket', () => {
    it('returns ticket details', async () => {
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      expect(firstText(result)).toContain('Ticket #1');
      expect(firstText(result)).toContain('Test ticket');
    });

    it('lists the followers and email CCs of a ticket resolved to names', async () => {
      mswServer.use(ticketWithSubscribersHandler);
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(text).toContain('### Subscribers');
      expect(text).toContain('- **Followers**: User 501 (501), User 502 (502)');
      expect(text).toContain('- **Email CCs**: User 601 (601)');
    });

    it('says none when the ticket reports empty follower and CC lists', async () => {
      mswServer.use(ticketWithNoSubscribersHandler);
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(text).toContain('- **Followers**: none');
      expect(text).toContain('- **Email CCs**: none');
    });

    it('omits the block and makes no user look-up when the ticket reports no subscriber fields', async () => {
      const seen = captureShowMany();
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      expect(firstText(result) ?? '').not.toContain('### Subscribers');
      expect(seen).toHaveLength(0);
    });

    it('resolves subscribers in a single batched look-up', async () => {
      const seen = captureShowMany();
      mswServer.use(ticketWithSubscribersHandler);
      const tool = findTool('get_ticket');
      await tool.handler({ ticket_id: 1, include_comments: false });
      expect(seen).toHaveLength(1);
      expect(seen[0]?.get('ids')).toBe('501,502,601');
    });

    it('keeps the bare id when the user look-up returns nothing', async () => {
      mswServer.use(
        ticketWithSubscribersHandler,
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', () =>
          HttpResponse.json({ users: [] }),
        ),
      );
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      expect(firstText(result) ?? '').toContain('- **Followers**: 501, 502');
    });

    it('appends the subscribers block after the SLA block', async () => {
      mswServer.use(ticketWithSubscribersHandler);
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(text.indexOf('### SLA')).toBeGreaterThan(-1);
      expect(text.indexOf('### SLA')).toBeLessThan(text.indexOf('### Subscribers'));
    });

    it('surfaces live SLA state resolved via the scoped search fallback', async () => {
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(text).toContain('### SLA');
      expect(text).toContain('requester_wait_time');
      expect(text).toContain('remaining');
      // The achieved metric breaches *earlier* than the active one, so a stage-blind
      // header would report its date here (#260).
      expect(text).toContain('- **Next breach**: 2099-06-18T21:37:00Z');
    });

    it('omits the SLA block when the ticket is not in the fallback search window', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
          // A result for a *different* ticket id — correlation must not match.
          HttpResponse.json({ results: [{ ...MOCK_TICKET, id: 999, slas: MOCK_SLA_SIDELOAD }] }),
        ),
      );
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(text).toContain('Ticket #1');
      expect(text).not.toContain('### SLA');
    });

    it('still returns the ticket when the SLA fallback search errors', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
          HttpResponse.json({}, { status: 500 }),
        ),
      );
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: false });
      const text = firstText(result) ?? '';
      expect(result['isError']).toBeFalsy();
      expect(text).toContain('Ticket #1');
      expect(text).not.toContain('### SLA');
    });

    it('includes comments when requested', async () => {
      const tool = findTool('get_ticket');
      const result = await tool.handler({ ticket_id: 1, include_comments: true });
      expect(firstText(result)).toContain('Comments');
      expect(firstText(result)).toContain('This is a comment');
    });

    it('requests inline images when include_comments is set', async () => {
      let inlineParam: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', ({ request }) => {
          inlineParam = new URL(request.url).searchParams.get('include_inline_images');
          return HttpResponse.json({ comments: [] });
        }),
      );
      const tool = findTool('get_ticket');
      await tool.handler({ ticket_id: 1, include_comments: true });
      expect(inlineParam).toBe('true');
    });

    it('side-loads users instead of paying an extra look-up round trip', async () => {
      let showManyCalls = 0;
      mswServer.use(
        commentsWithUsersSideloadHandler,
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', () => {
          showManyCalls += 1;
          return HttpResponse.json({ users: [] });
        }),
      );
      const tool = findTool('get_ticket');
      const text = allTextOf(await tool.handler({ ticket_id: 1, include_comments: true }));
      expect(text).toContain('Sideloaded Agent (9999)');
      expect(showManyCalls).toBe(0);
    });

    it('resolves comment authors to names rather than raw ids', async () => {
      const tool = findTool('get_ticket');
      const text = allTextOf(await tool.handler({ ticket_id: 1, include_comments: true }));
      expect(text).toContain('### Public comment (id 3000) by User 9999 (9999)');
    });

    it('routes a truncated thread to list_ticket_comments instead of advising pagination', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [{ ...MOCK_COMMENT, body: 'x'.repeat(CHARACTER_LIMIT) }],
          }),
        ),
      );
      const tool = findTool('get_ticket');
      const text = allTextOf(await tool.handler({ ticket_id: 1, include_comments: true }));
      expect(text).toContain('Response truncated');
      expect(text).toContain('list_ticket_comments');
      expect(text).toContain('sort_order');
      // get_ticket accepts neither a page nor a filter — advising them sends
      // the caller in circles (#265).
      expect(text).not.toContain('Use pagination or filters');
    });

    it('does not advise pagination when the ticket alone overflows', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id', () =>
          HttpResponse.json({
            ticket: { ...MOCK_TICKET, id: 1, description: 'x'.repeat(CHARACTER_LIMIT) },
          }),
        ),
      );
      const tool = findTool('get_ticket');
      const text = allTextOf(await tool.handler({ ticket_id: 1, include_comments: false }));
      expect(text).toContain('Response truncated');
      expect(text).toContain('takes no pagination or filter parameters');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('has readOnly annotation', () => {
      const tool = findTool('get_ticket');
      expect(tool.annotations.readOnlyHint).toBe(true);
    });
  });

  describe('get_ticket_history', () => {
    it('renders a chronological timeline with resolved actor names', async () => {
      const tool = findTool('get_ticket_history');
      const result = await tool.handler({ ticket_id: 1, page_size: 100 });
      const text = allTextOf(result);
      expect(text).toContain('Change history for ticket #1');
      // Actors resolved to name (id) via the batched show_many look-up.
      expect(text).toContain('User 200 (200)');
      expect(text).toContain('**status**: new → open');
      expect(text).toContain('**assignee** (assignee_id): (none) → User 100 (100)');
      expect(text).toContain('**group** (group_id): (none) → Group 300 (300)');
      expect(text).toContain('**tags**: +urgent');
    });

    it('shows comment presence without leaking comment bodies', async () => {
      const tool = findTool('get_ticket_history');
      const text = allTextOf(await tool.handler({ ticket_id: 1, page_size: 100 }));
      expect(text).toContain('Public comment added');
      expect(text).toContain('Internal note added');
      expect(text).not.toContain('Initial request body');
      expect(text).not.toContain('internal note body');
    });

    it('filters out system-noise events and all-noise audits', async () => {
      const tool = findTool('get_ticket_history');
      const text = allTextOf(await tool.handler({ ticket_id: 1, page_size: 100 }));
      // The Notification/Push audit (author 999) produces no block.
      expect(text).not.toContain('email sent');
      expect(text).not.toContain('999');
    });

    it('surfaces the pagination cursor when more audits remain', async () => {
      mswServer.use(auditsMorePageHandler);
      const tool = findTool('get_ticket_history');
      const text = allTextOf(await tool.handler({ ticket_id: 1, page_size: 1 }));
      expect(text).toContain('More available');
      expect(text).toContain('next-audit-cursor');
    });

    it('still renders when name resolution fails, falling back to bare ids', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', () =>
          HttpResponse.json({}, { status: 500 }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/groups/show_many', () =>
          HttpResponse.json({}, { status: 500 }),
        ),
      );
      const tool = findTool('get_ticket_history');
      const result = await tool.handler({ ticket_id: 1, page_size: 100 });
      const text = allTextOf(result);
      expect(result['isError']).toBeFalsy();
      expect(text).toContain('**assignee** (assignee_id): (none) → 100');
      expect(text).toContain('**group** (group_id): (none) → 300');
    });

    it('rewrites a 403 into actionable OAuth-scope guidance', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/audits', () =>
          HttpResponse.json({}, { status: 403 }),
        ),
      );
      const tool = findTool('get_ticket_history');
      await expect(tool.handler({ ticket_id: 1, page_size: 100 })).rejects.toThrow(/global 'read'/);
    });

    it('returns a clear message when the ticket has no change history', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/audits', () =>
          HttpResponse.json({ audits: [], meta: { has_more: false, after_cursor: '' } }),
        ),
      );
      const tool = findTool('get_ticket_history');
      const text = allTextOf(await tool.handler({ ticket_id: 1, page_size: 100 }));
      expect(text).toContain('No change history to show for ticket #1');
    });

    it('has readOnly annotation', () => {
      const tool = findTool('get_ticket_history');
      expect(tool.annotations.readOnlyHint).toBe(true);
    });
  });

  describe('list_ticket_comments', () => {
    const COMMENTS_URL = 'https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments';

    // Capture the query the tool actually sends: the sort/cursor mapping is the
    // whole point of the tool, and it is invisible in the rendered output.
    const captureQuery = (): URLSearchParams[] => {
      const seen: URLSearchParams[] = [];
      mswServer.use(
        http.get(COMMENTS_URL, ({ request }) => {
          seen.push(new URL(request.url).searchParams);
          return HttpResponse.json({ comments: [], meta: { has_more: false, after_cursor: '' } });
        }),
      );
      return seen;
    };

    it('asks Zendesk for the newest comments first by default', async () => {
      const seen = captureQuery();
      const tool = findTool('list_ticket_comments');
      await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 });
      const query = seen[0];
      // sort_order is offset-only on this endpoint; with cursor paging Zendesk
      // takes `sort=-created_at`. That mapping is what this asserts.
      expect(query?.get('sort')).toBe('-created_at');
      expect(query?.get('page[size]')).toBe('20');
      expect(query?.get('include')).toBe('users');
      expect(query?.get('include_inline_images')).toBe('true');
      expect(query?.has('page[after]')).toBe(false);
    });

    it('maps sort_order "asc" to the oldest-first sort', async () => {
      const seen = captureQuery();
      const tool = findTool('list_ticket_comments');
      await tool.handler({ ticket_id: 1, sort_order: 'asc', page_size: 20 });
      expect(seen[0]?.get('sort')).toBe('created_at');
    });

    it('passes the cursor through as page[after]', async () => {
      const seen = captureQuery();
      const tool = findTool('list_ticket_comments');
      await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 5, cursor: 'cur-42' });
      expect(seen[0]?.get('page[after]')).toBe('cur-42');
      expect(seen[0]?.get('page[size]')).toBe('5');
    });

    it('renders bodies newest first, with comment ids and resolved authors', async () => {
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('# Comments on ticket #1 (newest first)');
      expect(text).toContain('### Internal note (id 3001) by User 9998 (9998)');
      expect(text).toContain('### Public comment (id 3000) by User 9999 (9999)');
      expect(text).toContain('Internal analysis');
      expect(text).toContain('This is a comment');
      // The API's order is preserved: truncation must cut the oldest end.
      expect(text.indexOf('id 3001')).toBeLessThan(text.indexOf('id 3000'));
    });

    it('labels an oldest-first page as such', async () => {
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'asc', page_size: 20 }),
      );
      expect(text).toContain('# Comments on ticket #1 (oldest first)');
      expect(text.indexOf('id 3000')).toBeLessThan(text.indexOf('id 3001'));
    });

    it('labels the page from the returned data, not from what was asked for', async () => {
      // If Zendesk ever ignored `sort`, a request for "desc" would come back
      // oldest-first — the header must not claim otherwise.
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [
              MOCK_COMMENT,
              { ...MOCK_COMMENT, id: 3001, created_at: '2026-02-01T00:00:00Z' },
            ],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('# Comments on ticket #1 (oldest first)');
    });

    it('falls back to the requested order when a page holds a single comment', async () => {
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const desc = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      const asc = allTextOf(await tool.handler({ ticket_id: 1, sort_order: 'asc', page_size: 20 }));
      expect(desc).toContain('(newest first)');
      expect(asc).toContain('(oldest first)');
    });

    it('surfaces the pagination cursor when more comments remain', async () => {
      mswServer.use(commentsMorePageHandler);
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 1 }),
      );
      expect(text).toContain('More available');
      expect(text).toContain('next-comment-cursor');
    });

    it('uses the users side-load and skips the extra look-up when it carries the authors', async () => {
      let showManyCalls = 0;
      mswServer.use(
        commentsWithUsersSideloadHandler,
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', () => {
          showManyCalls += 1;
          return HttpResponse.json({ users: [] });
        }),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('Sideloaded Author (9998)');
      expect(text).toContain('Sideloaded Agent (9999)');
      expect(showManyCalls).toBe(0);
    });

    it('falls back to one batched look-up for authors the side-load omits', async () => {
      let showManyCalls = 0;
      let requestedIds: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', ({ request }) => {
          showManyCalls += 1;
          requestedIds = new URL(request.url).searchParams.get('ids');
          return HttpResponse.json({ users: [{ id: 9998, name: 'Looked Up' }] });
        }),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(showManyCalls).toBe(1);
      expect(requestedIds).toBe('9998,9999');
      expect(text).toContain('Looked Up (9998)');
    });

    it('still renders when name resolution fails, falling back to bare ids', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/users/show_many', () =>
          HttpResponse.json({}, { status: 500 }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const result = await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 });
      expect(result['isError']).toBeFalsy();
      expect(allTextOf(result)).toContain('### Internal note (id 3001) by 9998');
    });

    it('returns a clear message when the ticket has no comments', async () => {
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({ comments: [], meta: { has_more: false, after_cursor: '' } }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('No comments to show for ticket #1');
    });

    it('mentions the cursor when an empty page is not the last one', async () => {
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [],
            meta: { has_more: true, after_cursor: 'next-comment-cursor' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('next-comment-cursor');
    });

    it('keeps the title inside the character budget and names the only recovery', async () => {
      // The title must be truncated *with* the body: prepending it afterwards
      // overshoots the limit and makes the notice misreport its own size.
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [
              { ...MOCK_COMMENT, body: 'x'.repeat(CHARACTER_LIMIT) },
              { ...MOCK_COMMENT, id: 3001, created_at: '2025-12-01T00:00:00Z', body: 'older' },
            ],
            meta: { has_more: true, after_cursor: 'next-comment-cursor' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text.startsWith('# Comments on ticket #1')).toBe(true);
      // The notice sits exactly at the limit: everything before it, title
      // included, is what the budget paid for.
      expect(text.indexOf('\n\n--- Response truncated')).toBe(CHARACTER_LIMIT);
      // The cursor points past the whole page, so it cannot recover what the
      // cut dropped — only a smaller page can.
      expect(text).toContain('re-issue with a page_size smaller than 20');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('names a reachable recovery when a single comment already fills the page', async () => {
      // page_size has a minimum of 1, so "smaller than 1" would recommend a
      // value the schema rejects — the very failure #265 is about.
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [{ ...MOCK_COMMENT, body: 'x'.repeat(CHARACTER_LIMIT) }],
            meta: { has_more: true, after_cursor: 'next-comment-cursor' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 1 }),
      );
      expect(text).toContain('Response truncated');
      expect(text).toContain('longer than the response character limit');
      expect(text).not.toContain('page_size smaller than 1');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('reports an offset-paginated answer in words, never as a cursor', async () => {
      // Silence would report a truncated thread as complete; a `More available
      // (cursor: null)` footer would offer a continuation the tool cannot take.
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT],
            next_page: 'https://testsubdomain.zendesk.com/api/v2/tickets/1/comments.json?page=2',
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('paginated this response by offset');
      expect(text).toContain('read the remaining comments in Zendesk directly');
      // page_size goes out as page[size], which an offset response has already
      // ignored, and get_ticket sends no paging at all — naming either would be
      // advice that cannot work (#265).
      expect(text).not.toContain('page_size');
      expect(text).not.toContain('get_ticket(include_comments=true)');
      expect(text).not.toContain('cursor: null');
      expect(text).not.toContain('More available');
    });

    it('says the same at page_size 100, where no larger page exists either', async () => {
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT],
            next_page: 'https://testsubdomain.zendesk.com/api/v2/tickets/1/comments.json?page=2',
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 100 }),
      );
      expect(text).toContain('read the remaining comments in Zendesk directly');
      expect(text).not.toContain('page_size');
    });

    it('reports the same on an empty offset-paginated page', async () => {
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [],
            next_page: 'https://testsubdomain.zendesk.com/api/v2/tickets/1/comments.json?page=2',
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).toContain('No comments to show for ticket #1');
      expect(text).toContain('paginated this response by offset');
      expect(text).not.toContain('cursor: null');
    });

    it('says nothing about offset pagination on a normal cursor page', async () => {
      const tool = findTool('list_ticket_comments');
      const text = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(text).not.toContain('paginated this response by offset');
    });

    it('falls back to the requested order when every comment shares a timestamp', async () => {
      // Zendesk timestamps are second-resolution, so a burst of comments can tie.
      mswServer.use(
        http.get(COMMENTS_URL, () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT, { ...MOCK_COMMENT, id: 3001 }],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
      );
      const tool = findTool('list_ticket_comments');
      const asc = allTextOf(await tool.handler({ ticket_id: 1, sort_order: 'asc', page_size: 20 }));
      const desc = allTextOf(
        await tool.handler({ ticket_id: 1, sort_order: 'desc', page_size: 20 }),
      );
      expect(asc).toContain('(oldest first)');
      expect(desc).toContain('(newest first)');
    });

    it('has readOnly annotation', () => {
      const tool = findTool('list_ticket_comments');
      expect(tool.annotations.readOnlyHint).toBe(true);
    });
  });

  describe('get_ticket_attachments', () => {
    it('requests inline images from the comments endpoint', async () => {
      let inlineParam: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', ({ request }) => {
          inlineParam = new URL(request.url).searchParams.get('include_inline_images');
          return HttpResponse.json({ comments: [] });
        }),
      );
      const tool = findTool('get_ticket_attachments');
      await tool.handler({ ticket_id: 1 });
      expect(inlineParam).toBe('true');
    });

    it('returns image content for image attachments', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const imageBlocks = result.content.filter((c) => c.type === 'image');
      expect(imageBlocks).toHaveLength(1);
      const image = imageBlocks[0] as { type: 'image'; data: string; mimeType: string };
      expect(image.mimeType).toBe('image/png');
      expect(image.data.length).toBeGreaterThan(0);
    });

    it('includes content_url in caption of embedded images', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const allText = allTextOf(result);
      expect(allText).toContain(
        'https://testsubdomain.zendesk.com/attachments/token/abc/?name=screenshot.png',
      );
    });

    it('returns text reference for non-image attachments', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const allText = allTextOf(result);
      expect(allText).toContain('report.pdf');
      expect(allText).toContain('application/pdf');
      expect(allText).toContain(
        'https://testsubdomain.zendesk.com/attachments/token/def/?name=report.pdf',
      );
    });

    it('respects MAX_ATTACHMENT_BYTES for oversize images', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const allText = allTextOf(result);
      expect(allText).toContain('huge.png');
      expect(allText).toContain('skipped: exceeds 5 MB per-image limit');
      const imageBlocks = result.content.filter((c) => c.type === 'image');
      expect(imageBlocks).toHaveLength(1);
    });

    it('caps embedded image count to MAX_EMBEDDED_IMAGE_COUNT', async () => {
      const manyImages = Array.from({ length: 12 }, (_, i) => ({
        id: 40000 + i,
        file_name: `img-${i}.png`,
        content_url: `https://testsubdomain.zendesk.com/attachments/token/abc/?name=img-${i}.png`,
        content_type: 'image/png',
        size: 1024,
        inline: false,
      }));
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
                attachments: manyImages,
              },
            ],
          }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const imageBlocks = result.content.filter((c) => c.type === 'image');
      expect(imageBlocks).toHaveLength(10);
      const allText = allTextOf(result);
      expect(allText).toContain('skipped: max 10 embedded images reached');
    });

    // The comment walk stops at MAX_COMMENT_PAGES; a silent stop would read as a
    // ticket with fewer attachments than it has.
    describe('when the comment walk reaches its page cap', () => {
      const endlessComments = (attachments: object[]) => {
        let calls = 0;
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () => {
            calls += 1;
            return HttpResponse.json({
              comments: [
                {
                  id: calls,
                  body: '',
                  author_id: 1,
                  public: true,
                  created_at: '2026-01-01T00:00:00Z',
                  attachments: calls === 1 ? attachments : [],
                },
              ],
              meta: { has_more: true, after_cursor: `CURSOR_${calls + 1}` },
            });
          }),
        );
        return () => calls;
      };
      const pdf = {
        id: 61001,
        file_name: 'early.pdf',
        content_url: 'https://testsubdomain.zendesk.com/attachments/token/e/?name=early.pdf',
        content_type: 'application/pdf',
        size: 1024,
        inline: false,
      };

      it('lists what it read and says later comments were not scanned', async () => {
        const calls = endlessComments([pdf]);
        const result = await findTool('get_ticket_attachments').handler({ ticket_id: 1 });
        expect(calls()).toBe(10);
        expect(result.content[1]).toMatchInlineSnapshot(`
          {
            "text": "Comment scan stopped at its page cap (10 pages, COMMENT_MAX_PAGES): attachments on any later comments are not listed. Pass attachment_ids taken from list_ticket_comments to fetch them.",
            "type": "text",
          }
        `);
        expect(allTextOf(result)).toContain('early.pdf');
      });

      it('does not report "no attachments" when the scan was cut short', async () => {
        endlessComments([]);
        const result = await findTool('get_ticket_attachments').handler({ ticket_id: 1 });
        expect(allTextOf(result)).toMatchInlineSnapshot(
          `"No attachments found on the first 10 pages of comments of ticket #1. Comment scan stopped at its page cap (10 pages, COMMENT_MAX_PAGES): attachments on any later comments are not listed. Pass attachment_ids taken from list_ticket_comments to fetch them."`,
        );
      });

      it('adds no notice when the walk ends on its own', async () => {
        const result = await findTool('get_ticket_attachments').handler({ ticket_id: 1 });
        expect(allTextOf(result)).not.toContain('page cap');
      });
    });

    it('paginates through all pages of comments', async () => {
      const page1Attachment = {
        id: 60001,
        file_name: 'page1.png',
        content_url: 'https://testsubdomain.zendesk.com/attachments/token/p1/?name=page1.png',
        content_type: 'image/png',
        size: 1024,
        inline: false,
      };
      const page2Attachment = {
        id: 60002,
        file_name: 'page2.png',
        content_url: 'https://testsubdomain.zendesk.com/attachments/token/p2/?name=page2.png',
        content_type: 'image/png',
        size: 1024,
        inline: false,
      };
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', ({ request }) => {
          const cursor = new URL(request.url).searchParams.get('page[after]');
          if (!cursor) {
            return HttpResponse.json({
              comments: [
                {
                  id: 1,
                  body: '',
                  author_id: 1,
                  public: true,
                  created_at: '2026-01-01T00:00:00Z',
                  attachments: [page1Attachment],
                },
              ],
              meta: { has_more: true, after_cursor: 'CURSOR_2' },
            });
          }
          return HttpResponse.json({
            comments: [
              {
                id: 2,
                body: '',
                author_id: 1,
                public: true,
                created_at: '2026-01-02T00:00:00Z',
                attachments: [page2Attachment],
              },
            ],
            meta: { has_more: false, after_cursor: null },
          });
        }),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const allText = allTextOf(result);
      expect(allText).toContain('page1.png');
      expect(allText).toContain('page2.png');
      expect(allText).toContain('# Attachments for ticket #1 (2 total)');
    });

    it('falls back to a text reference when binary download fails', async () => {
      const goodImage = {
        id: 80001,
        file_name: 'good.png',
        content_url: 'https://testsubdomain.zendesk.com/attachments/token/good/?name=good.png',
        content_type: 'image/png',
        size: 1024,
        inline: false,
      };
      const brokenImage = {
        id: 80002,
        file_name: 'broken.png',
        content_url: 'https://testsubdomain.zendesk.com/attachments/token/broken/?name=broken.png',
        content_type: 'image/png',
        size: 1024,
        inline: false,
      };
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
                attachments: [goodImage, brokenImage],
              },
            ],
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/attachments/token/good/', () =>
          HttpResponse.arrayBuffer(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer, {
            headers: { 'content-type': 'image/png' },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/attachments/token/broken/', () =>
          HttpResponse.text('Not Found', { status: 404, statusText: 'Not Found' }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      const imageBlocks = result.content.filter((c) => c.type === 'image');
      expect(imageBlocks).toHaveLength(1);
      const allText = allTextOf(result);
      expect(allText).toContain('good.png');
      expect(allText).toContain('broken.png');
      expect(allText).toContain('download failed: 404');
    });

    describe('HTML-embedded (inline) images, attachment_ids omitted', () => {
      const image = (id: number, size: number, inline: boolean) => ({
        id,
        file_name: `img-${id}.png`,
        content_url: `https://testsubdomain.zendesk.com/attachments/token/i${id}/?bytes=${size}`,
        content_type: 'image/png',
        size,
        inline,
      });
      // Shapes measured by the #423 spike: a pasted screenshot and a signature
      // icon in the first email, both re-sent under new names in the quoted reply.
      const screenshot = image(91001, 50_000, true);
      const icon = image(91002, 1_000, true);
      const quotedScreenshot = image(91003, 50_000, true);
      const quotedIcon = image(91004, 1_000, true);
      const realFile = image(91005, 20_000, false);

      const serveComments = () =>
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
            HttpResponse.json({
              comments: [
                { ...MOCK_COMMENT, id: 1, attachments: [icon, screenshot] },
                { ...MOCK_COMMENT, id: 2, attachments: [quotedScreenshot, quotedIcon, realFile] },
              ],
              meta: { has_more: false, after_cursor: '' },
            }),
          ),
        );

      it('lists real attachments first, skips repeated inline images and only references small ones', async () => {
        serveComments();
        const tool = findTool('get_ticket_attachments');
        const result = await tool.handler({ ticket_id: 1 });
        const shape = result.content.map((block) =>
          block.type === 'image'
            ? 'image'
            : (block as { text: string }).text.replace(/ — https\S+/, ''),
        );
        expect(shape).toMatchInlineSnapshot(`
          [
            "# Attachments for ticket #1 (3 total)",
            "2 repeated inline attachment(s) skipped (ids 91003, 91004): same type and size as one already listed, as when a reply quotes an earlier email.",
            "image",
            "**img-91005.png** (id 91005, image/png, 20000 bytes)",
            "**img-91002.png** (id 91002, image/png, 1000 bytes) — not embedded: inline image under 4 KB, as signature icons are",
            "image",
            "**img-91001.png** (id 91001, image/png, 50000 bytes)",
          ]
        `);
      });

      it('honours an explicit selection as asked: no reordering, no skipping, small images embedded', async () => {
        serveComments();
        const tool = findTool('get_ticket_attachments');
        // Inline before real and small before large: the whole-ticket rules
        // would reorder, skip the quoted copy and reference the icons.
        const result = await tool.handler({
          ticket_id: 1,
          attachment_ids: [91004, 91002, 91003, 91005],
        });
        const shape = result.content.map((block) =>
          block.type === 'image'
            ? 'image'
            : (block as { text: string }).text.replace(/ — https\S+/, ''),
        );
        expect(shape).toMatchInlineSnapshot(`
          [
            "# Attachments for ticket #1 (4 total)",
            "image",
            "**img-91004.png** (id 91004, image/png, 1000 bytes)",
            "image",
            "**img-91002.png** (id 91002, image/png, 1000 bytes)",
            "image",
            "**img-91003.png** (id 91003, image/png, 50000 bytes)",
            "image",
            "**img-91005.png** (id 91005, image/png, 20000 bytes)",
          ]
        `);
      });
    });

    it('resolves attachment_ids from the ticket comments, with no per-id fetch', async () => {
      let commentPages = 0;
      let attachmentCalls = 0;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () => {
          commentPages += 1;
          return HttpResponse.json({
            comments: [MOCK_COMMENT],
            meta: { has_more: true, after_cursor: 'next' },
          });
        }),
        http.get('https://testsubdomain.zendesk.com/api/v2/attachments/:id', () => {
          attachmentCalls += 1;
          return HttpResponse.json({}, { status: 404 });
        }),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30001, 30002] });
      // Both ids sit on the first page: the walk stops there despite has_more.
      expect([commentPages, attachmentCalls]).toEqual([1, 0]);
      const allText = allTextOf(result);
      expect(allText).toContain('# Attachments for ticket #1 (2 total)');
      expect(allText).toContain('screenshot.png');
      expect(allText).toContain('report.pdf');
      expect(allText).not.toContain('COMMENT_MAX_PAGES');
    });

    it('reads comments newest first and keeps reading until every id is seen', async () => {
      const sorts: Array<string | null> = [];
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', ({ request }) => {
          const url = new URL(request.url);
          sorts.push(url.searchParams.get('sort'));
          const second = url.searchParams.get('page[after]') === 'p2';
          return HttpResponse.json(
            second
              ? { comments: [MOCK_COMMENT], meta: { has_more: true, after_cursor: 'p3' } }
              : {
                  comments: [{ ...MOCK_COMMENT_NOTE, attachments: [MOCK_TICKET_ATTACHMENT_PDF] }],
                  meta: { has_more: true, after_cursor: 'p2' },
                },
          );
        }),
      );
      const tool = findTool('get_ticket_attachments');
      // 30002 is on page 1, 30001 only on page 2: one id seen is not enough to stop.
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30002, 30001] });
      expect(sorts).toEqual(['-created_at', '-created_at']);
      expect(firstText(result)).toBe('# Attachments for ticket #1 (2 total)');
    });

    it('keeps the requested order when some ids come from the page-cap fallback', async () => {
      const later = { ...MOCK_TICKET_ATTACHMENT_PDF, id: 88888, file_name: 'later.pdf' };
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [{ ...MOCK_COMMENT_NOTE, attachments: [MOCK_TICKET_ATTACHMENT_PDF] }],
            meta: { has_more: true, after_cursor: 'next' },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/attachments/:id', () =>
          HttpResponse.json({ attachment: later }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [88888, 30002] });
      const listed = result.content
        .slice(2)
        .map((block) => (block as { text: string }).text.match(/\(id (\d+)/)?.[1]);
      expect(listed).toEqual(['88888', '30002']);
    });

    it('does not call an id absent when Zendesk paged by offset and the walk could not go on', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT_NOTE],
            next_page: 'https://testsubdomain.zendesk.com/api/v2/tickets/1/comments?page=2',
          }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30002] });
      expect(result.content.slice(0, 2)).toMatchInlineSnapshot(`
        [
          {
            "text": "# Attachments for ticket #1 (1 total, 1 not checked against the ticket)",
            "type": "text",
          },
          {
            "text": "Not in the comments of ticket #1 that could be read (at most 10 pages), so listed without checking they belong to it: 30002.",
            "type": "text",
          },
        ]
      `);
    });

    it('lists each requested attachment once when ids repeat', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30002, 30002, 30002] });
      expect(firstText(result)).toBe('# Attachments for ticket #1 (1 total)');
      // Header plus a single reference block: no second fetch, no second listing.
      expect(result.content).toHaveLength(2);
    });

    it('caps attachment_ids at 25 with a message saying how to proceed', () => {
      const { inputSchema } = findTool('get_ticket_attachments');
      const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
      expect(inputSchema.safeParse({ ticket_id: 1, attachment_ids: ids(25) }).success).toBe(true);
      const tooMany = inputSchema.safeParse({ ticket_id: 1, attachment_ids: ids(26) });
      expect(
        tooMany.error?.issues.map(({ path, code, message }) => ({ path, code, message })),
      ).toMatchInlineSnapshot(`
        [
          {
            "code": "too_big",
            "message": "attachment_ids takes at most 25 ids: split a longer selection over several calls",
            "path": [
              "attachment_ids",
            ],
          },
        ]
      `);
    });

    it('never attributes to the ticket an id absent from all its comments', async () => {
      let attachmentCalls = 0;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/attachments/:id', () => {
          attachmentCalls += 1;
          return HttpResponse.json({ attachment: { ...MOCK_TICKET_ATTACHMENT_PDF, id: 77777 } });
        }),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30002, 77777] });
      expect(attachmentCalls).toBe(0);
      expect(result.content.slice(0, 2)).toMatchInlineSnapshot(`
        [
          {
            "text": "# Attachments for ticket #1 (1 total)",
            "type": "text",
          },
          {
            "text": "Not attachments of ticket #1 (absent from all its comments), so not listed: 77777.",
            "type": "text",
          },
        ]
      `);
    });

    it('falls back to a direct fetch past the page cap, flagged as unchecked', async () => {
      const otherFile = { ...MOCK_TICKET_ATTACHMENT_PDF, id: 88888, file_name: 'later.pdf' };
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [MOCK_COMMENT_NOTE],
            meta: { has_more: true, after_cursor: 'next' },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/attachments/:id', ({ params }) =>
          params['id'] === '88888'
            ? HttpResponse.json({ attachment: otherFile })
            : HttpResponse.json({}, { status: 404 }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [88888, 99999] });
      expect(result.content.slice(0, 2)).toMatchInlineSnapshot(`
        [
          {
            "text": "# Attachments for ticket #1 (1 total, 1 not checked against the ticket)",
            "type": "text",
          },
          {
            "text": "Not in the comments of ticket #1 that could be read (at most 10 pages), so listed without checking they belong to it: 88888. Unknown to Zendesk, so not listed: 99999.",
            "type": "text",
          },
        ]
      `);
      expect(allTextOf(result)).toContain('later.pdf');
    });

    it('rejects an empty attachment_ids instead of reading it as "scan every comment"', () => {
      const { inputSchema } = findTool('get_ticket_attachments');
      const empty = inputSchema.safeParse({ ticket_id: 1, attachment_ids: [] });
      expect(empty.success).toBe(false);
      expect(
        empty.error?.issues.map(({ path, code, message }) => ({ path, code, message })),
      ).toMatchInlineSnapshot(`
          [
            {
              "code": "too_small",
              "message": "attachment_ids cannot be empty: omit it to collect the attachments of the ticket's comments",
              "path": [
                "attachment_ids",
              ],
            },
          ]
        `);
      expect(inputSchema.safeParse({ ticket_id: 1, attachment_ids: [30001] }).success).toBe(true);
      expect(inputSchema.safeParse({ ticket_id: 1 }).success).toBe(true);
    });

    it('rejects a zero or negative attachment id', () => {
      const { inputSchema } = findTool('get_ticket_attachments');
      expect(inputSchema.safeParse({ ticket_id: 1, attachment_ids: [0] }).success).toBe(false);
      expect(inputSchema.safeParse({ ticket_id: 1, attachment_ids: [-1] }).success).toBe(false);
    });

    it('lists what it found and names the unknown attachment_ids', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [30001, 999999] });
      const allText = allTextOf(result);
      expect(allText).toContain('# Attachments for ticket #1 (1 total)');
      expect(allText).toContain('screenshot.png');
      expect(allText).toContain('999999');
    });

    it('says the requested ids were not found, not that the ticket has none, when all attachment_ids are unknown', async () => {
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1, attachment_ids: [999999] });
      expect(result.content).toHaveLength(1);
      expect(firstText(result)).toMatchInlineSnapshot(
        `"None of the requested attachment_ids was listed. Not attachments of ticket #1 (absent from all its comments), so not listed: 999999. Omit attachment_ids to collect the attachments of ticket #1's comments."`,
      );
    });

    it('preserves order and image/caption pairing across multiple images', async () => {
      const images = [
        {
          id: 90001,
          file_name: 'first.png',
          content_url: 'https://testsubdomain.zendesk.com/attachments/token/p1/?name=first.png',
          content_type: 'image/png',
          size: 100,
          inline: false,
        },
        {
          id: 90002,
          file_name: 'second.png',
          content_url: 'https://testsubdomain.zendesk.com/attachments/token/p2/?name=second.png',
          content_type: 'image/png',
          size: 200,
          inline: false,
        },
        {
          id: 90003,
          file_name: 'third.png',
          content_url: 'https://testsubdomain.zendesk.com/attachments/token/p3/?name=third.png',
          content_type: 'image/png',
          size: 300,
          inline: false,
        },
      ];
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
                attachments: images,
              },
            ],
          }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      expect(result.content).toHaveLength(7);
      expect(result.content[0]).toMatchObject({ type: 'text' });
      expect(firstText(result)).toContain('# Attachments for ticket #1 (3 total)');
      expect(result.content[1]).toMatchObject({ type: 'image' });
      expect(textAt(result, 2)).toContain('first.png');
      expect(result.content[3]).toMatchObject({ type: 'image' });
      expect(textAt(result, 4)).toContain('second.png');
      expect(result.content[5]).toMatchObject({ type: 'image' });
      expect(textAt(result, 6)).toContain('third.png');
    });

    it('handles comments where the attachments field is omitted', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [
              {
                id: 1,
                body: 'no attachments key',
                author_id: 1,
                public: true,
                created_at: '2026-01-01T00:00:00Z',
              },
            ],
          }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      expect(result.content).toHaveLength(1);
      expect(firstText(result)).toContain('No attachments found');
    });

    it('returns "no attachments" message when ticket has none', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/comments', () =>
          HttpResponse.json({
            comments: [
              { id: 99, body: '', author_id: 1, public: true, created_at: '2026-01-01T00:00:00Z' },
            ],
          }),
        ),
      );
      const tool = findTool('get_ticket_attachments');
      const result = await tool.handler({ ticket_id: 1 });
      expect(result.content).toHaveLength(1);
      expect(firstText(result)).toContain('No attachments found');
    });

    it('has readOnly annotation', () => {
      const tool = findTool('get_ticket_attachments');
      expect(tool.annotations.readOnlyHint).toBe(true);
    });

    describe('env-configurable guardrails', () => {
      // The caps are read from process.env at module load, so overrides must be
      // stubbed before a fresh import of the tool module.
      afterEach(() => {
        vi.unstubAllEnvs();
        vi.resetModules();
      });

      const loadAttachmentsTool = async () => {
        // Aliased on purpose: this is the freshly re-imported module (after
        // `vi.resetModules()`), not the `createTicketTools` imported at the top
        // of the file. Same name for both would hide which one is in play.
        const { createTicketTools: createTicketToolsFresh } = await import(
          '../../../src/tools/tickets'
        );
        const tool = withCaller(createTicketToolsFresh(ctx), ctx).find(
          (t) => t.name === 'get_ticket_attachments',
        );
        if (!tool) throw new Error('get_ticket_attachments not found');
        return tool;
      };

      const mockCommentAttachments = (attachments: Record<string, unknown>[]) => {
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
                  attachments,
                },
              ],
            }),
          ),
        );
      };

      // `size` drives both the declared metadata and the bytes the shared MSW
      // handler serves (via `?bytes=`), so a response weighs what it claims.
      const buildImages = (count: number, size = 1024) =>
        Array.from({ length: count }, (_, i) => ({
          id: 41000 + i,
          file_name: `img-${i}.png`,
          content_url: `https://testsubdomain.zendesk.com/attachments/token/abc/?name=img-${i}.png&bytes=${size}`,
          content_type: 'image/png',
          size,
          inline: false,
        }));

      it('honors EMBEDDED_IMAGES_MAX', async () => {
        vi.resetModules();
        vi.stubEnv('EMBEDDED_IMAGES_MAX', '2');
        mockCommentAttachments(buildImages(12));
        const tool = await loadAttachmentsTool();
        const result = await tool.handler({ ticket_id: 1 });
        const imageBlocks = result.content.filter((c) => c.type === 'image');
        expect(imageBlocks).toHaveLength(2);
        expect(allTextOf(result)).toContain('skipped: max 2 embedded images reached');
      });

      it('falls back to the default cap when the override is empty or non-numeric', async () => {
        vi.resetModules();
        // Empty string is not caught by `??`; a raw Number() would yield 0 and
        // skip every image. It must fall back to the 10-image default instead.
        vi.stubEnv('EMBEDDED_IMAGES_MAX', '');
        vi.stubEnv('ATTACHMENT_MAX_BYTES', 'not-a-number');
        mockCommentAttachments(buildImages(12));
        const tool = await loadAttachmentsTool();
        const result = await tool.handler({ ticket_id: 1 });
        const imageBlocks = result.content.filter((c) => c.type === 'image');
        expect(imageBlocks).toHaveLength(10);
        expect(allTextOf(result)).toContain('skipped: max 10 embedded images reached');
      });

      it('honors ATTACHMENT_MAX_BYTES (with a dynamic skip message)', async () => {
        vi.resetModules();
        vi.stubEnv('ATTACHMENT_MAX_BYTES', String(2 * 1024 * 1024));
        mockCommentAttachments([
          {
            id: 71000,
            file_name: 'mid.png',
            content_url: 'https://testsubdomain.zendesk.com/attachments/token/mid/?name=mid.png',
            content_type: 'image/png',
            size: 3 * 1024 * 1024,
            inline: false,
          },
        ]);
        const tool = await loadAttachmentsTool();
        const result = await tool.handler({ ticket_id: 1 });
        const imageBlocks = result.content.filter((c) => c.type === 'image');
        expect(imageBlocks).toHaveLength(0);
        expect(allTextOf(result)).toContain('exceeds 2 MB per-image limit');
      });

      // #205: the per-image cap and the image count bound each image and how many,
      // never the total. Two images that both pass built a message past the stdio
      // ReadBuffer ceiling, which closes the transport instead of failing the call.
      describe('response budget', () => {
        const BUDGET = 200 * 1024;

        const serializedBytes = (result: { content: unknown[] }) =>
          Buffer.byteLength(JSON.stringify(result.content), 'utf8');

        const runWithBudget = async (budget: number, attachments: Record<string, unknown>[]) => {
          vi.resetModules();
          vi.stubEnv('RESPONSE_MAX_BYTES', String(budget));
          mockCommentAttachments(attachments);
          const tool = await loadAttachmentsTool();
          return tool.handler({ ticket_id: 1 });
        };

        it('keeps the serialized response within the budget, embedding what fits', async () => {
          // Small budget, small images: same arithmetic as production, without
          // moving megabytes through the test.
          const result = await runWithBudget(BUDGET, buildImages(4, 60 * 1024));

          // The assertion that matters: what would actually go on the wire.
          expect(serializedBytes(result)).toBeLessThanOrEqual(BUDGET);
          // 60 KB of bytes is 80 KB of base64, so two fit in 200 KB and two do not.
          expect(result.content.filter((c) => c.type === 'image')).toHaveLength(2);

          const text = allTextOf(result);
          expect(text).toContain('img-2.png');
          expect(text).toMatch(/skipped: response budget of [\d.]+ MB reached/);
          // Neither existing guardrail fired: each image is far under the 5 MB
          // per-image cap and there are fewer than 10 of them, so the budget is
          // demonstrably what stopped it.
          expect(text).not.toContain('per-image limit');
          expect(text).not.toContain('embedded images reached');
        });

        // #205 review F1: the estimate reads `attachment.size` and the declared
        // content type, the built block carries what the download returned. When
        // the real weight overshoots, one image must degrade to a reference, not
        // take the rest of the listing with it.
        it('degrades an image heavier than its estimate, keeping the rest listed', async () => {
          const result = await runWithBudget(6000, [
            {
              id: 83000,
              file_name: 'lies.png',
              // Declares 3 KB, serves 40 KB: passes the estimate, overshoots on arrival.
              content_url: 'https://testsubdomain.zendesk.com/attachments/token/l1/?bytes=40000',
              content_type: 'image/png',
              size: 3072,
              inline: false,
            },
            {
              id: 83001,
              file_name: 'after.txt',
              content_url: 'https://testsubdomain.zendesk.com/attachments/token/l2/?name=after.txt',
              content_type: 'text/plain',
              size: 10,
              inline: false,
            },
          ]);

          const text = allTextOf(result);
          // The image is not embedded, but it IS listed, with the reason.
          expect(result.content.filter((c) => c.type === 'image')).toHaveLength(0);
          expect(text).toContain('lies.png');
          expect(text).toMatch(/lies\.png.*response budget/s);
          // The listing continued: the next attachment survives and nothing is
          // reported as omitted.
          expect(text).toContain('after.txt');
          expect(text).not.toMatch(/further attachments omitted/);
          expect(serializedBytes(result)).toBeLessThanOrEqual(6000);
        });

        // #205 review F2: the handler's header block is built at the call site, so
        // the budget must be told about it or it bounds only part of the message.
        it('counts the handler header, including on the truncation path', async () => {
          const tool = findTool('get_ticket_attachments');
          for (const budget of [1013, 1100, 1200, 1337]) {
            vi.resetModules();
            vi.stubEnv('RESPONSE_MAX_BYTES', String(budget));
            mockCommentAttachments(
              Array.from({ length: 40 }, (_, i) => ({
                id: 84000 + i,
                file_name: `ref-${i}.pdf`,
                content_url: `https://testsubdomain.zendesk.com/attachments/token/r${i}/?name=ref-${i}.pdf`,
                content_type: 'application/pdf',
                size: 1024,
                inline: false,
              })),
            );
            const fresh = await loadAttachmentsTool();
            const result = await fresh.handler({ ticket_id: 1 });
            // The whole response, header included, is what the transport sees.
            expect(serializedBytes(result)).toBeLessThanOrEqual(budget);
          }
          expect(tool.name).toBe('get_ticket_attachments');
        });

        // The image count never bounded text references, and comment paging walks
        // up to MAX_COMMENT_PAGES x MAX_PAGE_SIZE comments, so references alone can
        // fill a message. Truncation is what covers that.
        it('truncates and says so when even text references stop fitting', async () => {
          const result = await runWithBudget(
            4 * 1024,
            Array.from({ length: 200 }, (_, i) => ({
              id: 82000 + i,
              file_name: `doc-${i}.pdf`,
              content_url: `https://testsubdomain.zendesk.com/attachments/token/d${i}/?name=doc-${i}.pdf`,
              content_type: 'application/pdf',
              size: 1024,
              inline: false,
            })),
          );

          expect(serializedBytes(result)).toBeLessThanOrEqual(4 * 1024);
          expect(result.content.length).toBeLessThan(200);
          expect(allTextOf(result)).toMatch(/\d+ further attachments omitted/);
        });
      });
    });
  });

  describe('search_tickets', () => {
    it('searches with query prefix', async () => {
      const tool = findTool('search_tickets');
      const result = await tool.handler({ query: 'status:open', per_page: 100, page: 1 });
      expect(firstText(result)).toContain('Test ticket');
    });

    it('surfaces per-result SLA state for queue triage', async () => {
      const tool = findTool('search_tickets');
      const result = await tool.handler({ query: 'status:open', per_page: 100, page: 1 });
      const text = firstText(result) ?? '';
      expect(text).toContain('### SLA');
      expect(text).toContain('requester_wait_time');
      expect(text).toContain('- **Next breach**: 2099-06-18T21:37:00Z');
    });

    describe('with group:me (#389)', () => {
      const captureSearches = (): string[] => {
        const queries: string[] = [];
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/search', ({ request }) => {
            queries.push(new URL(request.url).searchParams.get('query') ?? '');
            return HttpResponse.json({ results: [MOCK_TICKET], count: 1 });
          }),
        );
        return queries;
      };

      it('searches the only group of the caller and says so', async () => {
        const queries = captureSearches();
        const memberOf: string[] = [];
        mswServer.use(
          http.get(
            'https://testsubdomain.zendesk.com/api/v2/users/:id/group_memberships',
            ({ params }) => {
              memberOf.push(String(params['id']));
              return HttpResponse.json({
                group_memberships: [{ group_id: MOCK_TICKET.group_id }],
                meta: { has_more: false },
              });
            },
          ),
        );
        const text = firstText(
          await findTool('search_tickets').handler({
            query: 'status<solved group:me',
            per_page: 25,
            page: 1,
          }),
        );
        // No SLA service in this context: the caller comes from /users/me.
        expect(memberOf).toEqual([String(MOCK_USER.id)]);
        expect(queries).toEqual([`type:ticket status<solved group:${MOCK_TICKET.group_id}`]);
        expect(text?.split('\n').slice(0, 2)).toMatchInlineSnapshot(`
          [
            "Note: group:me was read as group:300, your only group.",
            "Results: 1",
          ]
        `);
        expect(text).toContain('Test ticket');
      });

      it('fails before searching when the caller is in several groups', async () => {
        const queries = captureSearches();
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/users/:id/group_memberships', () =>
            HttpResponse.json({
              group_memberships: [{ group_id: 10 }, { group_id: 20 }],
              meta: { has_more: false },
            }),
          ),
        );
        await expect(
          findTool('search_tickets').handler({ query: 'group:me', per_page: 25, page: 1 }),
        ).rejects.toThrow('You belong to groups 10, 20');
        expect(queries).toEqual([]);
      });

      it('reads the caller from the SLA service when one is wired', async () => {
        const queries = captureSearches();
        const memberOf: string[] = [];
        mswServer.use(
          http.get(
            'https://testsubdomain.zendesk.com/api/v2/users/:id/group_memberships',
            ({ params }) => {
              memberOf.push(String(params['id']));
              return HttpResponse.json({
                group_memberships: [{ group_id: 7 }],
                meta: { has_more: false },
              });
            },
          ),
        );
        const withSla = { ...ctx, sla: testSlaService({ userId: () => Promise.resolve(77) }) };
        const tool = ticketTools(withSla).find((t) => t.name === 'search_tickets');
        await tool?.handler({ query: 'group:me', per_page: 25, page: 1 });
        expect(memberOf).toEqual(['77']);
        expect(queries).toEqual(['type:ticket group:7']);
      });
    });

    it('defaults to a page of 25, the size that fits the response limit (#388)', () => {
      const parsed = findTool('search_tickets').inputSchema.parse({ query: 'status:open' });
      expect(parsed).toMatchObject({ per_page: 25, page: 1 });
    });

    it('renders a long description as an excerpt that points at get_ticket', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
          HttpResponse.json({
            results: [{ ...MOCK_TICKET, description: 'y'.repeat(5000) }],
            count: 1,
          }),
        ),
      );
      const text = firstText(
        await findTool('search_tickets').handler({ query: 'status:open', per_page: 25, page: 1 }),
      );
      expect(text).toContain(`\n\n${'y'.repeat(200)}… (excerpt; full text: get_ticket)`);
      expect(text).not.toContain('y'.repeat(201));
    });

    it('names the next offset page as a page, not a cursor', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
          HttpResponse.json({ results: [MOCK_TICKET], count: 44 }),
        ),
      );
      const text = firstText(
        await findTool('search_tickets').handler({ query: 'status:open', per_page: 10, page: 1 }),
      );
      expect(text?.startsWith('Results: 44 | Next page: 2 (pass as page)\n')).toBe(true);
    });

    describe('when a page overflows the response limit', () => {
      // 100 tickets whose subjects alone overflow the limit: each renders whole or not at all.
      const bigPage = () =>
        mswServer.use(
          http.get('https://testsubdomain.zendesk.com/api/v2/search', () =>
            HttpResponse.json({
              results: Array.from({ length: 100 }, (_, i) => ({
                ...MOCK_TICKET,
                id: i + 1,
                subject: 's'.repeat(CHARACTER_LIMIT / 40),
              })),
              count: 300,
            }),
          ),
        );
      const shownIds = (text: string) =>
        [...text.matchAll(/^## Ticket #(\d+):/gm)].map((m) => Number(m[1]));

      it('stops at the last whole ticket and resumes right after it from page 1', async () => {
        bigPage();
        const text =
          firstText(
            await findTool('search_tickets').handler({
              query: 'status:open',
              per_page: 100,
              page: 1,
            }),
          ) ?? '';
        const ids = shownIds(text);
        const shown = ids.length;
        expect(shown).toBeGreaterThan(1);
        expect(ids).toEqual(Array.from({ length: shown }, (_, i) => i + 1));
        expect(text.length).toBeLessThanOrEqual(CHARACTER_LIMIT);
        expect(text.startsWith('Results: 300\n\n')).toBe(true);
        expect(text).not.toContain('Response truncated');
        expect(
          text.endsWith(
            `--- Showing ${shown} of the 100 results on this page: the next one would pass the ${CHARACTER_LIMIT}-character response limit. To continue, call again with per_page: ${shown} and page: 2. ---`,
          ),
        ).toBe(true);
      });

      it('names the results a later page would repeat when the offset is not aligned', async () => {
        bigPage();
        // A prime page size keeps the offset unaligned whatever number of tickets
        // fits: with 100, a rendering change that fits 20 or 25 aligns it.
        const perPage = 97;
        const text =
          firstText(
            await findTool('search_tickets').handler({
              query: 'status:open',
              per_page: perPage,
              page: 2,
            }),
          ) ?? '';
        const shown = shownIds(text).length;
        const offset = perPage + shown;
        const repeated = offset % shown;
        expect(repeated).toBeGreaterThan(0);
        expect(text).toContain(
          `To continue, call again with per_page: ${shown} and page: ${Math.floor(offset / shown) + 1}; its first ${repeated} results were already shown. ---`,
        );
      });
    });
  });

  describe('pushed SLA urgency', () => {
    // MOCK_SLA_SIDELOAD's running metric breaches at 2099-06-18T21:37:00Z; pinning
    // the clock 97 minutes earlier puts it inside the default 8h critical window.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2099-06-18T20:00:00Z'));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const slaTools = (push: boolean) =>
      ticketTools(
        testToolContext({
          sla: testSlaService({ push }),
        }),
      );
    const run = (push: boolean, name: string, params: Record<string, unknown>) => {
      const tool = slaTools(push).find((t) => t.name === name);
      if (!tool) throw new Error(name);
      return tool.handler(params).then((r) => firstText(r) ?? '');
    };
    const URGENCY = '- **Urgency**: CRITICAL — requester_wait_time due in 1h37m';

    it('flags the most urgent metric in get_ticket when push is on', async () => {
      const text = await run(true, 'get_ticket', { ticket_id: 1, include_comments: false });
      expect(text).toContain(`- **Next breach**: 2099-06-18T21:37:00Z\n${URGENCY}\n`);
    });

    it('flags it on each search_tickets result when push is on', async () => {
      const text = await run(true, 'search_tickets', {
        query: 'status:open',
        per_page: 100,
        page: 1,
      });
      expect(text).toContain(URGENCY);
    });

    it('pushes nothing when push is off', async () => {
      expect(
        await run(false, 'get_ticket', { ticket_id: 1, include_comments: false }),
      ).not.toContain('Urgency');
      expect(
        await run(false, 'search_tickets', { query: 'status:open', per_page: 100, page: 1 }),
      ).not.toContain('Urgency');
    });

    it('uses the thresholds the service hands over', async () => {
      const tools = ticketTools(
        testToolContext({
          sla: testSlaService({
            thresholds: () =>
              Promise.resolve({ ...DEFAULT_SLA_THRESHOLDS, wait: { warning: 60, critical: 30 } }),
          }),
        }),
      );
      const result = await tools
        .find((t) => t.name === 'search_tickets')
        ?.handler({ query: 'status:open', per_page: 100, page: 1 });
      expect(firstText(result ?? { content: [] })).not.toContain('Urgency');
    });

    it("falls back to the server thresholds when the caller's cannot be read", async () => {
      // A failed /users/me (or store) must not fail the ticket read: the urgency
      // line is pushed with the admin thresholds instead.
      const tools = ticketTools(
        testToolContext({
          sla: testSlaService({ thresholds: () => Promise.reject(new Error('users/me 500')) }),
        }),
      );
      for (const [name, params] of [
        ['get_ticket', { ticket_id: 1, include_comments: false }],
        ['search_tickets', { query: 'status:open', per_page: 100, page: 1 }],
      ] as const) {
        const result = await tools.find((t) => t.name === name)?.handler(params);
        expect(result?.['isError']).toBeFalsy();
        expect(firstText(result ?? { content: [] })).toContain(URGENCY);
      }
    });

    it('reads the clock when it renders, after the Zendesk answer', async () => {
      // The answer lands 37 minutes later than the call started.
      const jump = () => vi.setSystemTime(new Date('2099-06-18T21:00:00Z'));
      mswServer.events.on('response:mocked', jump);
      try {
        const text = await run(true, 'search_tickets', {
          query: 'status:open',
          per_page: 100,
          page: 1,
        });
        expect(text).toContain('- **Urgency**: CRITICAL — requester_wait_time due in 37m');
      } finally {
        mswServer.events.removeListener('response:mocked', jump);
      }
    });

    it('pushes nothing when no SLA service is wired', async () => {
      const result = await findTool('search_tickets').handler({
        query: 'status:open',
        per_page: 100,
        page: 1,
      });
      expect(firstText(result)).not.toContain('Urgency');
    });
  });

  describe('list_sla_policies', () => {
    it('returns the policy matrix with conditions and targets', async () => {
      const tool = findTool('list_sla_policies');
      const result = await tool.handler({ per_page: 100, page: 1 });
      const text = firstText(result) ?? '';
      expect(text).toContain('SLA contractuels fruggr - Bugs/Incidents');
      expect(text).toContain('first_reply_time');
      expect(text).toContain('420 min');
      expect(text).toContain('type is incident');
    });

    it('has readOnly annotation', () => {
      const tool = findTool('list_sla_policies');
      expect(tool.readOnly).toBe(true);
      expect(tool.annotations.readOnlyHint).toBe(true);
    });

    it('explains the admin-only requirement (and the alternative) on a 403', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/slas/policies', () =>
          HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
        ),
      );
      const tool = findTool('list_sla_policies');
      const error = await tool.handler({ per_page: 100, page: 1 }).then(
        () => {
          throw new Error('expected list_sla_policies to reject on 403');
        },
        (err: unknown) => err as Error,
      );
      expect(error.message).toMatch(/admin/i);
      expect(error.message).toMatch(/get_ticket|search_tickets/);
    });
  });

  describe('get_ticket_metrics', () => {
    const captureShowManyTickets = (): URLSearchParams[] => {
      const seen: URLSearchParams[] = [];
      mswServer.events.on('request:start', ({ request }) => {
        const url = new URL(request.url);
        if (url.pathname.endsWith('/tickets/show_many')) seen.push(url.searchParams);
      });
      return seen;
    };

    afterEach(() => {
      mswServer.events.removeAllListeners();
    });

    it('reads every ticket and its metric set in one show_many call', async () => {
      const seen = captureShowManyTickets();
      const result = await findTool('get_ticket_metrics').handler({ ticket_ids: [7, 3, 7] });
      expect(seen).toHaveLength(1);
      expect(seen[0]?.get('ids')).toBe('7,3');
      expect(seen[0]?.get('include')).toBe('metric_sets');
      const text = firstText(result) ?? '';
      expect(text.indexOf('## Ticket #7:')).toBeLessThan(text.indexOf('## Ticket #3:'));
      expect(text).toContain('- **Requester wait**: calendar 1d2h7m, business 7h');
    });

    it('reports a ticket show_many did not return instead of failing', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/show_many', () =>
          HttpResponse.json({ tickets: [{ ...MOCK_TICKET, id: 5 }], metric_sets: [] }),
        ),
      );
      const result = await findTool('get_ticket_metrics').handler({ ticket_ids: [5, 6] });
      expect(firstText(result)).toBe(
        '## Ticket #5: Test ticket\n- No metrics recorded for this ticket.\n\n## Ticket #6\n- Not found, or not visible to you.',
      );
    });

    it('accepts 1 to 100 positive ids', () => {
      const schema = findTool('get_ticket_metrics').inputSchema;
      expect(schema.safeParse({ ticket_ids: [] }).success).toBe(false);
      expect(schema.safeParse({ ticket_ids: [0] }).success).toBe(false);
      expect(
        schema.safeParse({ ticket_ids: Array.from({ length: 101 }, (_, i) => i + 1) }).success,
      ).toBe(false);
      expect(
        schema.safeParse({ ticket_ids: Array.from({ length: 100 }, (_, i) => i + 1) }).success,
      ).toBe(true);
    });
  });

  describe('list_ticket_fields', () => {
    it('lists field definitions with ids, types, and option values', async () => {
      const tool = findTool('list_ticket_fields');
      const result = await tool.handler({ page_size: 100 });
      const text = firstText(result) ?? '';
      // System field: title, id, and its system_field_options.
      expect(text).toContain('Priority (id 10)');
      expect(text).toContain('High → high');
      // Custom dropdown: id and its custom_field_options tags.
      expect(text).toContain('Severity (id 360000000001)');
      expect(text).toContain('Sev-2 → severity_2');
      expect(text).toContain('required');
    });

    it('is read-only and passes the cursor through to Zendesk', async () => {
      let sawCursor: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/ticket_fields', ({ request }) => {
          sawCursor = new URL(request.url).searchParams.get('page[after]');
          return HttpResponse.json({
            ticket_fields: [],
            meta: { has_more: false, after_cursor: '' },
          });
        }),
      );
      const tool = findTool('list_ticket_fields');
      expect(tool.readOnly).toBe(true);
      expect(tool.annotations.readOnlyHint).toBe(true);
      await tool.handler({ page_size: 50, cursor: 'CURSOR123' });
      expect(sawCursor).toBe('CURSOR123');
    });
  });

  describe('create_ticket', () => {
    it('creates a ticket and returns its id', async () => {
      const tool = findTool('create_ticket');
      const result = await tool.handler({ subject: 'New bug', description: 'Details' });
      expect(firstText(result)).toContain('Ticket #42 created');
    });

    it('is not readOnly', () => {
      const tool = findTool('create_ticket');
      expect(tool.readOnly).toBe(false);
    });

    const capturePost = (returned: Record<string, unknown> = {}) => {
      const seen: Record<string, unknown>[] = [];
      mswServer.use(
        http.post('https://testsubdomain.zendesk.com/api/v2/tickets', async ({ request }) => {
          const body = (await request.json()) as { ticket: Record<string, unknown> };
          seen.push(body.ticket);
          return HttpResponse.json({ ticket: { ...MOCK_TICKET, id: 42, ...returned } });
        }),
      );
      return seen;
    };

    it('sends the requester and the organization to Zendesk', async () => {
      const seen = capturePost();
      await findTool('create_ticket').handler({
        subject: 'S',
        description: 'D',
        requester_id: 200,
        organization_id: 400,
      });
      expect(seen[0]).toEqual({
        subject: 'S',
        comment: { body: 'D' },
        requester_id: 200,
        organization_id: 400,
      });
    });

    it('says nothing extra when Zendesk kept the requested requester and organization', async () => {
      capturePost();
      const result = await findTool('create_ticket').handler({
        subject: 'S',
        description: 'D',
        requester_id: 200,
        organization_id: 400,
      });
      expect(firstText(result)).not.toContain('Not applied');
    });

    it('reports a requested organization Zendesk did not keep', async () => {
      capturePost({ organization_id: null });
      const result = await findTool('create_ticket').handler({
        subject: 'S',
        description: 'D',
        requester_id: 200,
        organization_id: 999,
      });
      expect(firstText(result)).toContain(
        'Not applied: organization_id 999 requested, Zendesk kept none.',
      );
      expect(firstText(result)).not.toContain('requester_id 200 requested');
    });

    it('creates an incident linked to a problem', async () => {
      const seen = capturePost({ problem_id: 77, type: 'incident' });
      const result = await findTool('create_ticket').handler({
        subject: 'S',
        description: 'D',
        problem_id: 77,
      });
      expect(seen[0]).toEqual({
        subject: 'S',
        comment: { body: 'D' },
        problem_id: 77,
        type: 'incident',
      });
      expect(firstText(result)).toContain('**Problem** (problem_id): 77');
      expect(firstText(result)).not.toContain('Not applied');
    });

    it('refuses another type with a problem, before calling Zendesk', async () => {
      const seen = capturePost();
      await expect(
        findTool('create_ticket').handler({
          subject: 'S',
          description: 'D',
          problem_id: 77,
          type: 'task',
        }),
      ).rejects.toThrow('problem_id links the ticket as an incident');
      expect(seen).toHaveLength(0);
    });

    it('reports a link Zendesk did not keep on the new ticket', async () => {
      capturePost({ problem_id: null, type: 'incident' });
      const result = await findTool('create_ticket').handler({
        subject: 'S',
        description: 'D',
        problem_id: 77,
      });
      expect(firstText(result)).toContain(
        'Not applied: problem_id 77 requested, Zendesk kept none.',
      );
    });

    it('takes no "none": there is nothing to detach on a new ticket', () => {
      const schema = findTool('create_ticket').inputSchema;
      expect(schema.safeParse({ subject: 'S', description: 'D', problem_id: 'none' }).success).toBe(
        false,
      );
    });
  });

  describe('update_ticket', () => {
    const PUT_URL = 'https://testsubdomain.zendesk.com/api/v2/tickets/:id';

    // The mapping from the tool's add/remove wrapper to Zendesk's action objects
    // is invisible in the rendered output, so it is asserted on the wire.
    const capturePut = (): Record<string, unknown>[] => {
      const seen: Record<string, unknown>[] = [];
      mswServer.use(
        http.put(PUT_URL, async ({ request, params }) => {
          const body = (await request.json()) as { ticket: Record<string, unknown> };
          seen.push(body.ticket);
          const id = Number(params['id']);
          // Zendesk answers an update with its audit (#444 spike); this mock
          // changes nothing, so the audit lists no change.
          return HttpResponse.json({
            ticket: { ...MOCK_TICKET, id },
            audit: { id: 1, ticket_id: id, events: [] },
          });
        }),
      );
      return seen;
    };

    const parseParams = (params: unknown) =>
      findTool('update_ticket').inputSchema.safeParse(params);

    it('updates and returns ticket', async () => {
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, status: 'solved' });
      expect(firstText(result)).toContain('updated');
    });

    it('maps followers add and remove to Zendesk action objects', async () => {
      const seen = capturePut();
      const tool = findTool('update_ticket');
      await tool.handler({ ticket_id: 1, followers: { add: [501], remove: [502] } });
      expect(seen[0]?.['followers']).toEqual([
        { user_id: 501, action: 'put' },
        { user_id: 502, action: 'delete' },
      ]);
      // The wrapper itself must never reach Zendesk: the handler spreads every
      // other schema key verbatim, so forgetting to map would send `{add: [...]}`
      // and Zendesk would ignore it without complaining.
      expect(JSON.stringify(seen[0])).not.toContain('"add"');
    });

    it('maps email_ccs the same way', async () => {
      const seen = capturePut();
      const tool = findTool('update_ticket');
      await tool.handler({ ticket_id: 1, email_ccs: { add: [601], remove: [602] } });
      expect(seen[0]?.['email_ccs']).toEqual([
        { user_id: 601, action: 'put' },
        { user_id: 602, action: 'delete' },
      ]);
    });

    it('lets remove win when the same user is in add and remove', async () => {
      const seen = capturePut();
      const tool = findTool('update_ticket');
      await tool.handler({ ticket_id: 1, followers: { add: [501], remove: [501] } });
      expect(seen[0]?.['followers']).toEqual([{ user_id: 501, action: 'delete' }]);
    });

    it('collapses a duplicate id listed twice in add', async () => {
      const seen = capturePut();
      const tool = findTool('update_ticket');
      await tool.handler({ ticket_id: 1, followers: { add: [501, 501] } });
      expect(seen[0]?.['followers']).toEqual([{ user_id: 501, action: 'put' }]);
    });

    it('sends no key and resolves no name when the edit is empty', async () => {
      const lookups = captureShowMany();
      const seen = capturePut();
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, status: 'open', followers: {} });
      expect(seen[0]).not.toHaveProperty('followers');
      expect(seen[0]?.['status']).toBe('open');
      expect(lookups).toHaveLength(0);
      expect(firstText(result) ?? '').not.toContain('### Subscribers');
    });

    it('leaves the payload untouched when neither followers nor email_ccs is given', async () => {
      const seen = capturePut();
      const tool = findTool('update_ticket');
      await tool.handler({ ticket_id: 1, status: 'pending' });
      expect(seen[0]).toEqual({ status: 'pending' });
    });

    it('reports who is subscribed after a subscriber change, in one look-up', async () => {
      const lookups = captureShowMany();
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, followers: { add: [501] } });
      const text = firstText(result) ?? '';
      expect(text).toContain('### Subscribers');
      expect(text).toContain('- **Followers**: User 501 (501)');
      expect(lookups).toHaveLength(1);
    });

    it('names a requested follower Zendesk did not apply', async () => {
      mswServer.use(
        http.put(PUT_URL, ({ params }) =>
          HttpResponse.json({
            ticket: {
              ...MOCK_TICKET,
              id: Number(params['id']),
              follower_ids: [],
              email_cc_ids: [],
            },
          }),
        ),
      );
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, followers: { add: [777] } });
      const text = firstText(result) ?? '';
      expect(text).toContain('Unconfirmed: followers add 777');
      expect(text).toContain('CCs and followers');
    });

    it('treats a removal as applied only when the id is gone from the response', async () => {
      mswServer.use(
        http.put(PUT_URL, ({ params }) =>
          HttpResponse.json({
            ticket: { ...MOCK_TICKET, id: Number(params['id']), follower_ids: [777] },
          }),
        ),
      );
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, followers: { remove: [777] } });
      expect(firstText(result) ?? '').toContain('Unconfirmed: followers remove 777');
    });

    it('reports every requested change as unconfirmed when the response carries no subscriber fields', async () => {
      mswServer.use(
        http.put(PUT_URL, ({ params }) =>
          HttpResponse.json({ ticket: { ...MOCK_TICKET, id: Number(params['id']) } }),
        ),
      );
      const tool = findTool('update_ticket');
      const result = await tool.handler({
        ticket_id: 1,
        followers: { add: [501] },
        email_ccs: { remove: [601] },
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('followers add 501');
      expect(text).toContain('email_ccs remove 601');
    });

    it('sends requester_id and organization_id verbatim', async () => {
      const seen = capturePut();
      await findTool('update_ticket').handler({
        ticket_id: 1,
        requester_id: 201,
        organization_id: 401,
      });
      expect(seen[0]).toEqual({ requester_id: 201, organization_id: 401 });
    });

    it('reports a requester change Zendesk did not apply, with the likely causes', async () => {
      capturePut();
      const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
      expect(firstText(result)).toMatchInlineSnapshot(`
        "Ticket #1 updated.

        ## Ticket #1: Test ticket
        - **Status**: open | **Priority**: normal | **Type**: incident | **Problem** (problem_id): none
        - **Requester** (requester_id): 200 | **Organization** (organization_id): 400 | **Assignee** (assignee_id): 100
        - **Tags**: test, mock
        - **Created**: 2026-01-01T00:00:00Z | **Updated**: 2026-01-02T00:00:00Z

        A test ticket

        Not applied: requester_id 201 requested, Zendesk kept 200. Zendesk can leave the requester or the organization unchanged without an error: check that your role may edit them, and that the requester is a member of the organization."
      `);
    });

    it('accepts requester_id and organization_id under strict parsing', () => {
      const parties = { requester_id: 201, organization_id: 401 };
      expect(
        findTool('create_ticket')
          .inputSchema.strict()
          .safeParse({ subject: 'S', description: 'D', ...parties }).success,
      ).toBe(true);
      expect(
        findTool('update_ticket')
          .inputSchema.strict()
          .safeParse({ ticket_id: 1, ...parties }).success,
      ).toBe(true);
    });

    it('reports an unapplied requester after the subscribers block, not inside the ticket card', async () => {
      const result = await findTool('update_ticket').handler({
        ticket_id: 1,
        requester_id: 201,
        followers: { add: [501] },
      });
      const text = firstText(result) ?? '';
      expect(text).toContain('### Subscribers');
      expect(text.indexOf('Not applied')).toBeGreaterThan(text.indexOf('### Subscribers'));
    });

    // The move is read from the audit Zendesk returns with the update: the #445
    // spike measured that this audit is the stored one, with each changed field
    // as a `Change` event, and the #432 spike that a requester change and the
    // organization move it causes land in one audit.
    describe('organization moved along with the requester', () => {
      const countTicketReads = () => {
        const reads: number[] = [];
        mswServer.use(
          http.get(PUT_URL, ({ params }) => {
            reads.push(Number(params['id']));
            return HttpResponse.json({ ticket: { ...MOCK_TICKET, id: Number(params['id']) } });
          }),
        );
        return reads;
      };
      const change = (field_name: string, previous_value: unknown, value: unknown) => ({
        id: 9,
        type: 'Change',
        field_name,
        previous_value,
        value,
      });
      const putReturning = (fields: Record<string, unknown>, audit?: Record<string, unknown>) => {
        const seen: Record<string, unknown>[] = [];
        mswServer.use(
          http.put(PUT_URL, async ({ request, params }) => {
            seen.push(((await request.json()) as { ticket: Record<string, unknown> }).ticket);
            const ticket = { ...MOCK_TICKET, id: Number(params['id']), ...fields };
            return HttpResponse.json(audit ? { ticket, audit } : { ticket });
          }),
        );
        return seen;
      };
      const auditWith = (...events: unknown[]) => ({ id: 7, ticket_id: 1, events });

      it('tells the agent when a requester change also moved the organization', async () => {
        putReturning(
          { requester_id: 201, organization_id: 401 },
          auditWith(change('requester_id', 200, 201), change('organization_id', 400, 401)),
        );
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(firstText(result)).toContain(
          'Organization changed with the requester: organization_id 400 -> 401. Pass organization_id to keep the ticket under another organization the new requester belongs to.',
        );
      });

      // Measured on a live tenant (#432 spike): a ticket with no organization
      // takes the new requester's default one in the same audit.
      it('names the organization a ticket without one gained with the new requester', async () => {
        putReturning(
          { requester_id: 201, organization_id: 401 },
          auditWith(change('requester_id', 200, 201), change('organization_id', null, 401)),
        );
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(firstText(result)).toContain(
          'Organization changed with the requester: organization_id none -> 401.',
        );
      });

      it('names a ticket that lost its organization with the requester change', async () => {
        putReturning(
          { requester_id: 201, organization_id: null },
          auditWith(change('organization_id', 400, null)),
        );
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(firstText(result)).toContain('organization_id 400 -> none.');
      });

      it('renders ids the audit carries as strings the same way', async () => {
        putReturning(
          { requester_id: 201, organization_id: 401 },
          auditWith(change('organization_id', '400', '401')),
        );
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(firstText(result)).toContain('organization_id 400 -> 401.');
      });

      it('says nothing, and reads nothing first, when the audit has no organization change', async () => {
        const reads = countTicketReads();
        const seen = putReturning(
          { requester_id: 201 },
          auditWith(change('requester_id', 200, 201)),
        );
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(reads).toEqual([]);
        expect(seen).toEqual([{ requester_id: 201 }]);
        expect(firstText(result)).not.toContain('Organization changed');
        expect(firstText(result)).not.toContain('Could not confirm');
      });

      it('says it could not check when the update returns no audit', async () => {
        const reads = countTicketReads();
        putReturning({ requester_id: 201 });
        const result = await findTool('update_ticket').handler({ ticket_id: 1, requester_id: 201 });
        expect(reads).toEqual([]);
        expect(firstText(result)).toContain(
          'Could not confirm whether the organization moved with the requester: check that the organization shown above is the one you expect.',
        );
      });

      it('leaves an explicit organization_id to the not-applied check', async () => {
        putReturning(
          { requester_id: 201, organization_id: 401 },
          auditWith(change('organization_id', 400, 401)),
        );
        const result = await findTool('update_ticket').handler({
          ticket_id: 1,
          requester_id: 201,
          organization_id: 401,
        });
        expect(firstText(result)).not.toContain('Organization changed');
      });

      it('ignores the audit when the requester is not changed', async () => {
        putReturning({ status: 'open' });
        const result = await findTool('update_ticket').handler({ ticket_id: 1, status: 'open' });
        expect(firstText(result)).not.toContain('Could not confirm');
      });
    });

    it('lists both fields on one line when neither was applied', async () => {
      capturePut();
      const result = await findTool('update_ticket').handler({
        ticket_id: 1,
        requester_id: 201,
        organization_id: 401,
      });
      expect(firstText(result)).toContain(
        'Not applied: requester_id 201 requested, Zendesk kept 200; organization_id 401 requested, Zendesk kept 400.',
      );
    });

    it('does not flag a field the caller did not ask to change', async () => {
      capturePut();
      const result = await findTool('update_ticket').handler({ ticket_id: 1, status: 'open' });
      expect(firstText(result)).not.toContain('Not applied');
    });

    it('says nothing extra when every requested change is reflected', async () => {
      const tool = findTool('update_ticket');
      const result = await tool.handler({ ticket_id: 1, followers: { add: [501] } });
      expect(firstText(result) ?? '').not.toContain('Unconfirmed');
    });

    it('rejects more than 48 email CC additions, naming the cap', async () => {
      const result = parseParams({
        ticket_id: 1,
        email_ccs: { add: Array.from({ length: 49 }, (_, i) => i + 1) },
      });
      expect(result.success).toBe(false);
      expect(JSON.stringify(result.error?.issues)).toContain('48');
    });

    // `createStrictParamsParser` only applies `.strict()` at the root, so without
    // it on the nested object a mistyped key would be silently dropped and the
    // call would look like a no-op success. That is the #100 failure mode.
    it('rejects a mistyped nested key instead of dropping it', async () => {
      expect(parseParams({ ticket_id: 1, followers: { added: [501] } }).success).toBe(false);
    });

    it('rejects a non-numeric subscriber id', async () => {
      expect(parseParams({ ticket_id: 1, followers: { add: ['bob@example.com'] } }).success).toBe(
        false,
      );
    });

    // The four id lists share one `z.number().int().positive()` through
    // `subscriberIdList`, so a single edit there disarms all four at once, and
    // nothing else would notice: `src/tools/**` sits outside the Stryker scope,
    // and the string case above fails on `z.number()` alone. One case per
    // constraint, on two different lists.
    it('rejects the system actor id, which is negative', async () => {
      expect(parseParams({ ticket_id: 1, followers: { add: [-1] } }).success).toBe(false);
    });

    it('rejects zero, which positive() excludes and a negative case does not reach', async () => {
      expect(parseParams({ ticket_id: 1, followers: { remove: [0] } }).success).toBe(false);
    });

    it('rejects a fractional id', async () => {
      expect(parseParams({ ticket_id: 1, email_ccs: { add: [1.5] } }).success).toBe(false);
    });

    describe('problem_id (#486)', () => {
      // Echoes what the update asked for, then lets a test override what Zendesk
      // kept, so the read-back check sees both sides.
      const captureLink = (kept: Record<string, unknown> = {}) => {
        const seen: Record<string, unknown>[] = [];
        mswServer.use(
          http.put(PUT_URL, async ({ request, params }) => {
            const body = (await request.json()) as { ticket: Record<string, unknown> };
            seen.push(body.ticket);
            return HttpResponse.json({
              ticket: { ...MOCK_TICKET, id: Number(params['id']), ...body.ticket, ...kept },
              audit: { id: 1, ticket_id: Number(params['id']), events: [] },
            });
          }),
        );
        return seen;
      };

      it('links the ticket and makes it an incident when no type is given', async () => {
        const seen = captureLink();
        await findTool('update_ticket').handler({ ticket_id: 1, problem_id: 77 });
        expect(seen[0]).toEqual({ problem_id: 77, type: 'incident' });
      });

      it('keeps an explicit incident type as it is', async () => {
        const seen = captureLink();
        await findTool('update_ticket').handler({ ticket_id: 1, problem_id: 77, type: 'incident' });
        expect(seen[0]).toEqual({ problem_id: 77, type: 'incident' });
      });

      it('refuses another type with a problem, before calling Zendesk', async () => {
        const seen = captureLink();
        await expect(
          findTool('update_ticket').handler({ ticket_id: 1, problem_id: 77, type: 'question' }),
        ).rejects.toThrowErrorMatchingInlineSnapshot(
          `[Error: problem_id links the ticket as an incident: pass type "incident" or leave type out (got "question").]`,
        );
        expect(seen).toHaveLength(0);
      });

      it('detaches with "none", sending null and leaving the type alone', async () => {
        const seen = captureLink();
        const result = await findTool('update_ticket').handler({
          ticket_id: 1,
          problem_id: 'none',
        });
        expect(seen[0]).toEqual({ problem_id: null });
        expect(firstText(result)).toContain('**Problem** (problem_id): none');
        expect(firstText(result)).not.toContain('Not applied');
      });

      it('shows the link and says nothing extra when Zendesk kept it', async () => {
        captureLink();
        const result = await findTool('update_ticket').handler({ ticket_id: 1, problem_id: 77 });
        expect(firstText(result)).toContain('**Problem** (problem_id): 77');
        expect(firstText(result)).not.toContain('Not applied');
      });

      it('reports a link Zendesk did not keep', async () => {
        captureLink({ problem_id: null });
        const result = await findTool('update_ticket').handler({ ticket_id: 1, problem_id: 77 });
        expect(firstText(result)?.split('\n\n').at(-1)).toMatchInlineSnapshot(
          `"Not applied: problem_id 77 requested, Zendesk kept none. Check that ticket 77 is a problem ticket that is not closed: search_tickets with ticket_type:problem lists them."`,
        );
      });

      it('reports a detach Zendesk did not apply', async () => {
        captureLink({ problem_id: 55 });
        const result = await findTool('update_ticket').handler({
          ticket_id: 1,
          problem_id: 'none',
        });
        expect(firstText(result)?.split('\n\n').at(-1)).toMatchInlineSnapshot(
          `"Not applied: problem_id none requested, Zendesk kept 55."`,
        );
      });

      it('refuses to link a ticket to itself, before calling Zendesk', async () => {
        const seen = captureLink();
        await expect(
          findTool('update_ticket').handler({ ticket_id: 77, problem_id: 77 }),
        ).rejects.toThrowErrorMatchingInlineSnapshot(
          `[Error: problem_id must name another ticket: ticket 77 cannot be its own problem.]`,
        );
        expect(seen).toHaveLength(0);
      });

      // The link forces the incident type; the audit the update returns says
      // what the ticket was before, with no extra request.
      const linkFrom = (previousType: string) =>
        mswServer.use(
          http.put(PUT_URL, async ({ params }) =>
            HttpResponse.json({
              ticket: { ...MOCK_TICKET, id: Number(params['id']), problem_id: 77 },
              audit: {
                id: 1,
                ticket_id: Number(params['id']),
                events: [
                  {
                    id: 1,
                    type: 'Change',
                    field_name: 'type',
                    value: 'incident',
                    previous_value: previousType,
                  },
                ],
              },
            }),
          ),
        );

      it('names a problem or task the link turned into an incident', async () => {
        linkFrom('problem');
        const result = await findTool('update_ticket').handler({ ticket_id: 50, problem_id: 77 });
        expect(firstText(result)?.split('\n\n').at(-1)).toMatchInlineSnapshot(
          `"Type changed with the link: problem -> incident. If that was not intended, pass problem_id "none" and the type to restore."`,
        );
        linkFrom('task');
        const task = await findTool('update_ticket').handler({ ticket_id: 50, problem_id: 77 });
        expect(firstText(task)).toContain('Type changed with the link: task -> incident.');
      });

      it('says nothing when a question or untyped ticket becomes an incident', async () => {
        linkFrom('question');
        const result = await findTool('update_ticket').handler({ ticket_id: 50, problem_id: 77 });
        expect(firstText(result)).not.toContain('Type changed');
        linkFrom('');
        const untyped = await findTool('update_ticket').handler({ ticket_id: 50, problem_id: 77 });
        expect(firstText(untyped)).not.toContain('Type changed');
      });

      it('names no type change on a call that sets no problem', async () => {
        linkFrom('problem');
        const result = await findTool('update_ticket').handler({ ticket_id: 50, type: 'incident' });
        expect(firstText(result)).not.toContain('Type changed');
      });

      it('accepts a positive id or "none", nothing else', () => {
        expect(parseParams({ ticket_id: 1, problem_id: 77 }).success).toBe(true);
        expect(parseParams({ ticket_id: 1, problem_id: 'none' }).success).toBe(true);
        expect(parseParams({ ticket_id: 1, problem_id: 0 }).success).toBe(false);
        expect(parseParams({ ticket_id: 1, problem_id: 1.5 }).success).toBe(false);
        expect(parseParams({ ticket_id: 1, problem_id: null }).success).toBe(false);
        expect(parseParams({ ticket_id: 1, problem_id: 'null' }).success).toBe(false);
      });
    });
  });

  // #205 inbound: `attachments` takes a list, so several files add up inside one
  // message. A cap cannot stop the overflow (the read buffer bursts before
  // parsing), but it is published as `maxLength` for an agent to read, and turns
  // an overshoot into a validation error, not a lost session.
  describe('attachment input caps', () => {
    const b64 = (chars: number) => 'a'.repeat(chars);

    const parse = (name: string, params: unknown) => {
      const tool = findTool(name);
      return tool.inputSchema.safeParse(params);
    };

    it('rejects a single attachment past the base64 ceiling, naming limit and size', () => {
      const result = parse('add_private_note', {
        ticket_id: 1,
        body: 'note',
        attachments: [
          {
            file_name: 'huge.bin',
            file_base64: b64(MAX_BASE64_INPUT_CHARS + 4),
            content_type: 'application/octet-stream',
          },
        ],
      });
      expect(result.success).toBe(false);
      if (result.success) return;
      const message = result.error.issues.map((i) => i.message).join(' ');
      expect(message).toContain(String(MAX_BASE64_INPUT_CHARS));
      expect(message).toContain(String(MAX_BASE64_INPUT_CHARS + 4));
    });

    it('rejects attachments that only overflow once summed', () => {
      const half = Math.ceil((MAX_BASE64_INPUT_CHARS + 8) / 2 / 4) * 4;
      const result = parse('add_public_comment', {
        ticket_id: 1,
        body: 'reply',
        attachments: [
          { file_name: 'a.bin', file_base64: b64(half), content_type: 'application/octet-stream' },
          { file_name: 'b.bin', file_base64: b64(half), content_type: 'application/octet-stream' },
        ],
      });
      expect(result.success).toBe(false);
      if (result.success) return;
      const message = result.error.issues.map((i) => i.message).join(' ');
      // Each file passes on its own; only the total is over.
      expect(half).toBeLessThanOrEqual(MAX_BASE64_INPUT_CHARS);
      expect(message).toContain(String(half * 2));
      expect(message).toContain(String(MAX_BASE64_INPUT_CHARS));
    });

    it('still accepts an ordinary attachment', () => {
      const result = parse('add_private_note', {
        ticket_id: 1,
        body: 'note',
        attachments: [{ file_name: 'a.txt', file_base64: 'aGVsbG8=', content_type: 'text/plain' }],
      });
      expect(result.success).toBe(true);
    });

    // The inbound ceiling shares its budget with MAX_RESPONSE_BYTES, which IS
    // env-overridable. What the contract owes is that the maxLength an agent reads
    // on tools/list does not move with the environment.
    it('publishes a maxLength that no environment override can move', async () => {
      const readMaxLength = async () => {
        const { createTicketTools: fresh } = await import('../../../src/tools/tickets');
        const tool = fresh(ctx).find((t) => t.name === 'add_private_note');
        if (!tool) throw new Error('add_private_note not found');
        const schema = z.toJSONSchema(tool.inputSchema, { io: 'input' }) as unknown as {
          properties: {
            attachments: { items: { properties: { file_base64: { maxLength?: number } } } };
          };
        };
        return schema.properties.attachments.items.properties.file_base64.maxLength;
      };

      vi.resetModules();
      const baseline = await readMaxLength();

      vi.resetModules();
      vi.stubEnv('RESPONSE_MAX_BYTES', '4096');
      expect(await readMaxLength()).toBe(baseline);
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    it('publishes the ceiling as maxLength so an agent sees it before calling', () => {
      const schema = z.toJSONSchema(findTool('add_private_note').inputSchema, {
        io: 'input',
      }) as unknown as {
        properties: {
          attachments: { items: { properties: { file_base64: { maxLength?: number } } } };
        };
      };
      expect(schema.properties.attachments.items.properties.file_base64.maxLength).toBe(
        MAX_BASE64_INPUT_CHARS,
      );
    });
  });

  describe('add_private_note', () => {
    it('adds a note', async () => {
      const tool = findTool('add_private_note');
      const result = await tool.handler({ ticket_id: 1, body: 'Internal note' });
      expect(firstText(result)).toContain('Private note added');
    });

    it('uploads and attaches a file to the note (kept private)', async () => {
      let putBody: Record<string, unknown> | undefined;
      mswServer.use(
        http.put(
          'https://testsubdomain.zendesk.com/api/v2/tickets/:id',
          async ({ request, params }) => {
            putBody = (await request.json()) as Record<string, unknown>;
            return HttpResponse.json({ ticket: { ...MOCK_TICKET, id: Number(params['id']) } });
          },
        ),
      );
      const tool = findTool('add_private_note');
      const result = await tool.handler({
        ticket_id: 1,
        body: 'Internal note',
        attachments: [
          {
            file_name: 'trace.log',
            file_base64: Buffer.from('boom').toString('base64'),
            content_type: 'text/plain',
          },
        ],
      });
      expect(firstText(result)).toContain('with 1 attachment(s)');
      const comment = ((putBody as Record<string, unknown>)['ticket'] as Record<string, unknown>)[
        'comment'
      ] as Record<string, unknown>;
      expect(comment['uploads']).toEqual(['mock-upload-token']);
      expect(comment['public']).toBe(false);
    });
  });

  describe('add_public_comment', () => {
    it('is announced as destructive: it emails the requester and cannot be unsent', () => {
      const tool = findTool('add_public_comment');
      expect(tool.annotations).toEqual({
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      });
    });

    it('adds a comment', async () => {
      const tool = findTool('add_public_comment');
      const result = await tool.handler({ ticket_id: 1, body: 'Public reply' });
      expect(firstText(result)).toContain('Public comment added');
    });

    it('uploads and attaches a file to the comment', async () => {
      let putBody: Record<string, unknown> | undefined;
      mswServer.use(
        http.put(
          'https://testsubdomain.zendesk.com/api/v2/tickets/:id',
          async ({ request, params }) => {
            putBody = (await request.json()) as Record<string, unknown>;
            return HttpResponse.json({ ticket: { ...MOCK_TICKET, id: Number(params['id']) } });
          },
        ),
      );
      const tool = findTool('add_public_comment');
      const result = await tool.handler({
        ticket_id: 1,
        body: 'See attached',
        attachments: [
          {
            file_name: 'a.log',
            file_base64: Buffer.from('hello').toString('base64'),
            content_type: 'text/plain',
          },
        ],
      });
      expect(firstText(result)).toContain('with 1 attachment(s)');
      const comment = ((putBody as Record<string, unknown>)['ticket'] as Record<string, unknown>)[
        'comment'
      ] as Record<string, unknown>;
      expect(comment['uploads']).toEqual(['mock-upload-token']);
      expect(comment['public']).toBe(true);
    });

    it('rejects an attachment with an empty content_type', () => {
      const tool = findTool('add_public_comment');
      const result = tool.inputSchema.safeParse({
        ticket_id: 1,
        body: 'x',
        attachments: [{ file_name: 'a.txt', file_base64: 'aGk=', content_type: '' }],
      });
      expect(result.success).toBe(false);
    });

    it('rejects an attachment whose file_base64 is not valid base64', () => {
      const tool = findTool('add_public_comment');
      const result = tool.inputSchema.safeParse({
        ticket_id: 1,
        body: 'x',
        attachments: [
          { file_name: 'a.txt', file_base64: 'not base64!!', content_type: 'text/plain' },
        ],
      });
      expect(result.success).toBe(false);
    });

    it('defaults content_type when omitted on an attachment', () => {
      const tool = findTool('add_public_comment');
      const parsed = tool.inputSchema.parse({
        ticket_id: 1,
        body: 'x',
        attachments: [{ file_name: 'a.txt', file_base64: 'aGk=' }],
      }) as { attachments: Array<{ content_type: string }> };
      expect(parsed.attachments[0]?.content_type).toBe('application/octet-stream');
    });

    it('aggregates multiple files under a single upload token', async () => {
      const uploadReqs: { filename: string | null; token: string | null }[] = [];
      let putBody: Record<string, unknown> | undefined;
      mswServer.use(
        http.post('https://testsubdomain.zendesk.com/api/v2/uploads', ({ request }) => {
          const url = new URL(request.url);
          uploadReqs.push({
            filename: url.searchParams.get('filename'),
            token: url.searchParams.get('token'),
          });
          return HttpResponse.json({ upload: MOCK_UPLOAD });
        }),
        http.put(
          'https://testsubdomain.zendesk.com/api/v2/tickets/:id',
          async ({ request, params }) => {
            putBody = (await request.json()) as Record<string, unknown>;
            return HttpResponse.json({ ticket: { ...MOCK_TICKET, id: Number(params['id']) } });
          },
        ),
      );
      const tool = findTool('add_public_comment');
      const b64 = Buffer.from('x').toString('base64');
      await tool.handler({
        ticket_id: 1,
        body: 'multi',
        attachments: [
          { file_name: 'a.txt', file_base64: b64, content_type: 'text/plain' },
          { file_name: 'b.txt', file_base64: b64, content_type: 'text/plain' },
        ],
      });
      expect(uploadReqs).toHaveLength(2);
      expect(uploadReqs[0]?.token).toBeNull();
      expect(uploadReqs[1]?.token).toBe('mock-upload-token');
      const comment = ((putBody as Record<string, unknown>)['ticket'] as Record<string, unknown>)[
        'comment'
      ] as Record<string, unknown>;
      expect(comment['uploads']).toEqual(['mock-upload-token']);
    });
  });

  describe('list_tickets', () => {
    it('lists tickets', async () => {
      const tool = findTool('list_tickets');
      const result = await tool.handler({ page_size: 25 });
      expect(firstText(result)).toContain('Test ticket');
    });

    it('reports the page item count when the cursor endpoint omits count (#100)', async () => {
      // The real /tickets endpoint returns no `count` wrapper; ensure the footer
      // reflects the number of tickets returned rather than a misleading "Results: 0".
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets', () =>
          HttpResponse.json({
            tickets: [MOCK_TICKET, { ...MOCK_TICKET, id: 2 }],
            meta: { has_more: true, after_cursor: 'NEXT' },
          }),
        ),
      );
      const tool = findTool('list_tickets');
      const result = await tool.handler({ page_size: 25 });
      const text = firstText(result) ?? '';
      expect(text).toContain('Results: 2');
      expect(text).not.toContain('Results: 0');
      expect(text).toContain('cursor: NEXT');
    });

    it('defaults to a page of 25 (#388)', () => {
      expect(findTool('list_tickets').inputSchema.parse({})).toMatchObject({ page_size: 25 });
    });

    it('stops at the last whole ticket and says how to read the rest of the page', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets', () =>
          HttpResponse.json({
            tickets: Array.from({ length: 100 }, (_, i) => ({
              ...MOCK_TICKET,
              id: i + 1,
              description: 'd'.repeat(10_000),
              subject: 's'.repeat(CHARACTER_LIMIT / 40),
            })),
            meta: { has_more: true, after_cursor: 'NEXT' },
          }),
        ),
      );
      const text = firstText(await findTool('list_tickets').handler({ page_size: 100 })) ?? '';
      const shown = [...text.matchAll(/^## Ticket #/gm)].length;
      expect(text).toContain('(excerpt; full text: get_ticket)');
      expect(text.startsWith('Results: 100\n\n')).toBe(true);
      expect(text).not.toContain('NEXT');
      expect(
        text.endsWith(
          `To read the ${100 - shown} not shown, call again with page_size: ${shown} and the cursor this page was read with (none for the first page): it returns these ${shown} again, with a cursor that resumes right after them. ---`,
        ),
      ).toBe(true);
    });
  });

  describe('get_linked_incidents', () => {
    it('returns linked incidents', async () => {
      const tool = findTool('get_linked_incidents');
      const result = await tool.handler({ problem_id: 1 });
      expect(firstText(result)).toContain('Incidents linked to problem #1');
    });

    it('does not advise pagination it cannot accept when truncating', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/incidents', () =>
          HttpResponse.json({
            // Descriptions render as excerpts, so the overflow comes from many subjects.
            tickets: Array.from({ length: 100 }, (_, i) => ({
              ...MOCK_TICKET,
              id: i + 1,
              subject: 'x'.repeat(CHARACTER_LIMIT / 50),
            })),
          }),
        ),
      );
      const tool = findTool('get_linked_incidents');
      const text = allTextOf(await tool.handler({ problem_id: 1 }));
      expect(text).toContain('takes no pagination or filter parameters');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('renders a long description as an excerpt', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/incidents', () =>
          HttpResponse.json({ tickets: [{ ...MOCK_TICKET, description: 'i'.repeat(500) }] }),
        ),
      );
      const text = firstText(await findTool('get_linked_incidents').handler({ problem_id: 1 }));
      expect(text).toContain(`${'i'.repeat(200)}… (excerpt; full text: get_ticket)`);
    });
  });

  describe('manage_tags', () => {
    it('adds and removes tags', async () => {
      const tool = findTool('manage_tags');
      const result = await tool.handler({ ticket_id: 1, add: ['urgent'], remove: ['test'] });
      expect(firstText(result)).toContain('Tags updated');
    });

    it('steers callers toward update_ticket and states idempotent behavior', () => {
      const tool = findTool('manage_tags');
      expect(tool.description).toContain('update_ticket');
      expect(tool.description).toContain('idempotent');
    });
  });

  describe('list_views', () => {
    it('lists active views with their ticket counts', async () => {
      const tool = findTool('list_views');
      const result = await tool.handler({ page_size: 100 });
      const text = firstText(result) ?? '';
      expect(text).toContain(MOCK_VIEW.title);
      expect(text).toContain(`(id ${MOCK_VIEW.id})`);
      expect(text).toContain('298 ticket(s)');
    });

    it('marks a non-fresh count as updating instead of implying it is exact', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/count_many', () =>
          HttpResponse.json({
            view_counts: [{ view_id: MOCK_VIEW.id, value: null, pretty: '...', fresh: false }],
          }),
        ),
      );
      const tool = findTool('list_views');
      const result = await tool.handler({ page_size: 100 });
      expect(firstText(result)).toContain('(count updating)');
    });

    it('still lists views when the counts endpoint errors (best-effort counts)', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/count_many', () =>
          HttpResponse.json({}, { status: 500 }),
        ),
      );
      const tool = findTool('list_views');
      const result = await tool.handler({ page_size: 100 });
      const text = firstText(result) ?? '';
      expect(text).toContain(MOCK_VIEW.title);
      expect(text).not.toContain('ticket(s)');
    });

    it('is read-only and passes the cursor through to Zendesk', async () => {
      let sawCursor: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views', ({ request }) => {
          sawCursor = new URL(request.url).searchParams.get('page[after]');
          return HttpResponse.json({ views: [], meta: { has_more: false, after_cursor: '' } });
        }),
      );
      const tool = findTool('list_views');
      expect(tool.readOnly).toBe(true);
      expect(tool.annotations.readOnlyHint).toBe(true);
      await tool.handler({ page_size: 50, cursor: 'CURSOR123' });
      expect(sawCursor).toBe('CURSOR123');
    });
  });

  describe('get_view_tickets', () => {
    it('resolves a view by title and returns its tickets', async () => {
      const tool = findTool('get_view_tickets');
      const result = await tool.handler({ view: MOCK_VIEW.title, page_size: 100 });
      const text = firstText(result) ?? '';
      expect(text).toContain('Ticket #1');
      expect(text).toContain('Test ticket');
    });

    it("shows each ticket's next SLA breach from the execute row, with no extra call", async () => {
      const paths: string[] = [];
      mswServer.events.on('request:start', ({ request }) => {
        paths.push(new URL(request.url).pathname.replace('/api/v2', ''));
      });
      try {
        const result = await findTool('get_view_tickets').handler({
          view: MOCK_VIEW.id,
          page_size: 100,
        });
        const text = firstText(result) ?? '';
        expect(text).toContain(
          '### SLA (next breach only)\n- **Next breach**: 2099-12-15T17:00:00Z\n- **requester_wait_time** — active; due 2099-12-15T17:00:00Z',
        );
        expect(paths).toEqual([`/views/${MOCK_VIEW.id}/execute`, '/tickets/show_many']);
      } finally {
        mswServer.events.removeAllListeners();
      }
    });

    it('shows no SLA block for a row that carries no SLA metric', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', () =>
          HttpResponse.json({
            rows: [{ ticket: { id: 1, sla_policy_metric: null } }],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
      );
      const result = await findTool('get_view_tickets').handler({
        view: MOCK_VIEW.id,
        page_size: 100,
      });
      expect(firstText(result)).not.toContain('### SLA');
    });

    it('defaults to a page of 25 and renders description excerpts (#388)', async () => {
      const tool = findTool('get_view_tickets');
      expect(tool.inputSchema.parse({ view: 1 })).toMatchObject({ page_size: 25 });
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/show_many', () =>
          HttpResponse.json({ tickets: [{ ...MOCK_TICKET, description: 'v'.repeat(500) }] }),
        ),
      );
      const text = firstText(await tool.handler({ view: MOCK_VIEW.id, page_size: 25 }));
      expect(text).toContain(`${'v'.repeat(200)}… (excerpt; full text: get_ticket)`);
    });

    it('stops at the last whole ticket on an overflowing page', async () => {
      const ids = Array.from({ length: 100 }, (_, i) => i + 1);
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', () =>
          HttpResponse.json({
            rows: ids.map((id) => ({ ticket: { id, sla_policy_metric: null } })),
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/show_many', () =>
          HttpResponse.json({
            tickets: ids.map((id) => ({
              ...MOCK_TICKET,
              id,
              subject: 's'.repeat(CHARACTER_LIMIT / 40),
            })),
          }),
        ),
      );
      const text =
        firstText(
          await findTool('get_view_tickets').handler({ view: MOCK_VIEW.id, page_size: 100 }),
        ) ?? '';
      const shown = [...text.matchAll(/^## Ticket #/gm)].length;
      expect(text).toContain(`Showing ${shown} of the 100 results on this page`);
      expect(text).toContain(`call again with page_size: ${shown} and`);
    });

    it('counts the rows a dropped ticket used in the page_size to resume with', async () => {
      const ids = Array.from({ length: 100 }, (_, i) => i + 1);
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', () =>
          HttpResponse.json({
            rows: ids.map((id) => ({ ticket: { id, sla_policy_metric: null } })),
            meta: { has_more: true, after_cursor: 'NEXT' },
          }),
        ),
        // show_many cannot resolve ticket 2: its row still counts toward page_size.
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/show_many', () =>
          HttpResponse.json({
            tickets: ids
              .filter((id) => id !== 2)
              .map((id) => ({ ...MOCK_TICKET, id, subject: 's'.repeat(CHARACTER_LIMIT / 40) })),
          }),
        ),
      );
      const text =
        firstText(
          await findTool('get_view_tickets').handler({ view: MOCK_VIEW.id, page_size: 100 }),
        ) ?? '';
      const shown = [...text.matchAll(/^## Ticket #/gm)].length;
      expect(text).toContain(
        `To read the ${99 - shown} not shown, call again with page_size: ${shown + 1} and`,
      );
      expect(text).toContain(`it returns these ${shown} again`);
    });

    it('accepts a numeric view id directly', async () => {
      const tool = findTool('get_view_tickets');
      const result = await tool.handler({ view: MOCK_VIEW.id, page_size: 100 });
      expect(firstText(result)).toContain('Ticket #1');
    });

    it('paginates the active-views lookup to resolve a title on a later page', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views', ({ request }) => {
          const cursor = new URL(request.url).searchParams.get('page[after]');
          if (!cursor) {
            return HttpResponse.json({
              views: [{ ...MOCK_VIEW, id: 11, title: 'Some other queue' }],
              meta: { has_more: true, after_cursor: 'PAGE2' },
            });
          }
          return HttpResponse.json({
            views: [{ ...MOCK_VIEW, id: 77, title: 'Breaching today' }],
            meta: { has_more: false, after_cursor: '' },
          });
        }),
      );
      const tool = findTool('get_view_tickets');
      const result = await tool.handler({ view: 'Breaching today', page_size: 100 });
      // Resolved to id 77 on page 2, then executed + hydrated to a ticket.
      expect(firstText(result)).toContain('Ticket #1');
    });

    it('treats a digit-only string as a title, not an id', async () => {
      let executedViewId: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views', () =>
          HttpResponse.json({
            views: [{ ...MOCK_VIEW, id: 55, title: '2024' }],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', ({ params }) => {
          executedViewId = params['id'] as string;
          return HttpResponse.json({ rows: [], meta: { has_more: false, after_cursor: '' } });
        }),
      );
      const tool = findTool('get_view_tickets');
      await tool.handler({ view: '2024', page_size: 100 });
      // "2024" is matched as a title (view id 55), not used directly as id 2024.
      expect(executedViewId).toBe('55');
    });

    it("preserves the view's order after hydrating full tickets", async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', () =>
          HttpResponse.json({
            rows: [{ ticket: { id: 3 } }, { ticket: { id: 1 } }, { ticket: { id: 2 } }],
            meta: { has_more: false, after_cursor: '' },
          }),
        ),
        // show_many returns tickets in ascending id order, NOT the requested order.
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/show_many', ({ request }) => {
          const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').map(Number);
          const tickets = [...ids].sort((a, b) => a - b).map((id) => ({ ...MOCK_TICKET, id }));
          return HttpResponse.json({ tickets });
        }),
      );
      const tool = findTool('get_view_tickets');
      const result = await tool.handler({ view: MOCK_VIEW.id, page_size: 100 });
      const text = firstText(result) ?? '';
      const i3 = text.indexOf('Ticket #3');
      const i1 = text.indexOf('Ticket #1');
      const i2 = text.indexOf('Ticket #2');
      expect(i3).toBeGreaterThanOrEqual(0);
      expect(i3).toBeLessThan(i1);
      expect(i1).toBeLessThan(i2);
    });

    it('passes sort_by/sort_order and the cursor through to the execute endpoint', async () => {
      let sawSortBy: string | null = null;
      let sawSortOrder: string | null = null;
      let sawCursor: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', ({ request }) => {
          const url = new URL(request.url);
          sawSortBy = url.searchParams.get('sort_by');
          sawSortOrder = url.searchParams.get('sort_order');
          sawCursor = url.searchParams.get('page[after]');
          return HttpResponse.json({ rows: [], meta: { has_more: false, after_cursor: '' } });
        }),
      );
      const tool = findTool('get_view_tickets');
      await tool.handler({
        view: MOCK_VIEW.id,
        sort_by: 'priority',
        sort_order: 'desc',
        page_size: 50,
        cursor: 'CUR',
      });
      expect(sawSortBy).toBe('priority');
      expect(sawSortOrder).toBe('desc');
      expect(sawCursor).toBe('CUR');
    });

    it('returns the available view titles when the title does not match', async () => {
      const tool = findTool('get_view_tickets');
      const result = await tool.handler({ view: 'Nonexistent queue', page_size: 100 });
      const text = firstText(result) ?? '';
      expect(text).toContain('Available views');
      expect(text).toContain(MOCK_VIEW.title);
      expect(text).not.toContain('Ticket #');
    });

    it('rewrites a 403 on a restricted view into actionable guidance', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/views/:id/execute', () =>
          HttpResponse.json({ error: 'Forbidden' }, { status: 403 }),
        ),
      );
      const tool = findTool('get_view_tickets');
      const error = await tool.handler({ view: MOCK_VIEW.id, page_size: 100 }).then(
        () => {
          throw new Error('expected get_view_tickets to reject on 403');
        },
        (err: unknown) => err as Error,
      );
      expect(error.message).toMatch(/list_views/);
      expect(error.message).toMatch(/403|restricted|denied/i);
    });

    it('has readOnly annotation', () => {
      const tool = findTool('get_view_tickets');
      expect(tool.readOnly).toBe(true);
      expect(tool.annotations.readOnlyHint).toBe(true);
    });
  });

  describe('list_macros', () => {
    it('lists active macros with their actions', async () => {
      const tool = findTool('list_macros');
      const result = await tool.handler({ per_page: 100, page: 1 });
      const text = firstText(result) ?? '';
      expect(text).toContain('Close and thank the customer');
      expect(text).toContain('(id 700)');
      expect(text).toContain('status → solved');
      expect(text).toContain('set_tags → resolved, macro_applied');
    });

    it('hits the active-macros endpoint (scoped to the current user)', async () => {
      let requestedPath: string | null = null;
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/macros/active', ({ request }) => {
          requestedPath = new URL(request.url).pathname;
          return HttpResponse.json({ macros: [], count: 0 });
        }),
      );
      const tool = findTool('list_macros');
      await tool.handler({ per_page: 100, page: 1 });
      expect(requestedPath).toBe('/api/v2/macros/active');
    });

    it('is read-only (survives --read-only)', () => {
      const tool = findTool('list_macros');
      expect(tool.readOnly).toBe(true);
      expect(tool.annotations.readOnlyHint).toBe(true);
    });
  });

  describe('preview_macro_diff', () => {
    it('does not advise pagination it cannot accept when truncating', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply', () =>
          HttpResponse.json({
            result: {
              ticket: { ...MOCK_TICKET, subject: 'x'.repeat(CHARACTER_LIMIT) },
              comment: { body: 'A reply', public: true },
            },
          }),
        ),
      );
      const tool = findTool('preview_macro_diff');
      const text = allTextOf(await tool.handler({ ticket_id: 1, macro_id: 700 }));
      expect(text).toContain('takes no pagination or filter parameters');
      expect(text).not.toContain('Use pagination or filters');
    });

    it('diffs the ticket before/after the macro, showing only what changes', async () => {
      const tool = findTool('preview_macro_diff');
      const result = await tool.handler({ ticket_id: 1, macro_id: 700 });
      const text = firstText(result) ?? '';
      expect(text).toContain('diff — nothing saved yet');
      // Changed fields render as before → after; tags as added/removed tokens.
      expect(text).toContain('**status**: open → solved');
      expect(text).toContain('**tags**: +resolved, +macro_applied');
      expect(text).toContain('custom field 360000000001');
      expect(text).toContain('(empty) → severity_2');
      expect(text).toContain('Thanks for your business!');
      // Steers the caller to the commit tools (the deliberate two-step).
      expect(text).toContain('update_ticket');
      expect(text).toContain('add_public_comment');
      // Unchanged and identity fields are omitted (the bug this fixes): the
      // ticket's untouched fields and its url/id/created_at must not appear.
      expect(text).not.toContain('**priority**');
      expect(text).not.toContain('**assignee_id**');
      expect(text).not.toContain('**url**');
      expect(text).not.toContain('**id**');
      expect(text).not.toContain('**created_at**');
    });

    it('omits identity/volatile fields and unchanged custom fields from the diff', async () => {
      // The apply endpoint returns the WHOLE ticket; only the macro's real
      // change (status) must surface — not url/via (identity), not a bumped
      // generated_timestamp (volatile), not an unchanged custom field.
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id', () =>
          HttpResponse.json({
            ticket: {
              id: 42,
              url: 'https://testsubdomain.zendesk.com/api/v2/tickets/42.json',
              status: 'open',
              via: { channel: 'web' },
              generated_timestamp: 111,
              tags: ['keep'],
              custom_fields: [{ id: 9, value: 'unchanged' }],
            },
          }),
        ),
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply', () =>
          HttpResponse.json({
            result: {
              ticket: {
                id: 42,
                url: 'https://testsubdomain.zendesk.com/api/v2/tickets/42.json',
                status: 'pending',
                // `via` DIFFERS from the before-read: a nested object is never a
                // macro change, so the object-guard must drop it regardless.
                via: { channel: 'api' },
                generated_timestamp: 222,
                tags: ['keep'],
                // Present as `null` here but absent from the before-read: a no-op
                // that used to leak as "(empty) → (empty)" — must be dropped.
                deleted_ticket_form_id: null,
                fields: [{ id: 9, value: 'unchanged' }],
              },
            },
          }),
        ),
      );
      const tool = findTool('preview_macro_diff');
      const result = await tool.handler({ ticket_id: 42, macro_id: 700 });
      const text = firstText(result) ?? '';
      expect(text).toContain('**status**: open → pending');
      expect(text).not.toContain('**url**');
      expect(text).not.toContain('**via**');
      expect(text).not.toContain('generated_timestamp');
      expect(text).not.toContain('custom field 9');
      expect(text).not.toContain('**tags**');
      // The no-op null-vs-absent field must not render at all.
      expect(text).not.toContain('deleted_ticket_form_id');
      expect(text).not.toContain('(empty) → (empty)');
    });

    it('marks a macro comment with public=false as an internal note', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply', () =>
          HttpResponse.json({
            result: { ticket: { comment: { body: 'Internal only', public: false } } },
          }),
        ),
      );
      const tool = findTool('preview_macro_diff');
      const result = await tool.handler({ ticket_id: 1, macro_id: 700 });
      const text = firstText(result) ?? '';
      expect(text).toContain('internal note');
      expect(text).toContain('Internal only');
    });

    it('renders a single custom field returned as a bare object (not an array)', async () => {
      // The Zendesk docs show one changed custom field as `fields: {id, value}`
      // rather than a one-element array; the diff must not choke on it.
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply', () =>
          HttpResponse.json({
            result: { ticket: { fields: { id: 27642, value: '745' } } },
          }),
        ),
      );
      const tool = findTool('preview_macro_diff');
      const result = await tool.handler({ ticket_id: 1, macro_id: 700 });
      expect(result['isError']).toBeFalsy();
      const text = firstText(result) ?? '';
      expect(text).toContain('custom field 27642');
      expect(text).toContain('745');
    });

    it('degrades to "no changes" when the apply response has no result body', async () => {
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply', () =>
          HttpResponse.json({}),
        ),
      );
      const tool = findTool('preview_macro_diff');
      const result = await tool.handler({ ticket_id: 1, macro_id: 700 });
      expect(result['isError']).toBeFalsy();
      const text = firstText(result) ?? '';
      expect(text).toContain('## Field changes');
      expect(text).toContain('- none');
    });

    it('reads the ticket state as well as the apply preview (two GETs)', async () => {
      const paths: string[] = [];
      mswServer.use(
        http.get('https://testsubdomain.zendesk.com/api/v2/tickets/:id', ({ request }) => {
          paths.push(new URL(request.url).pathname);
          return HttpResponse.json({ ticket: { id: 1, status: 'open' } });
        }),
        http.get(
          'https://testsubdomain.zendesk.com/api/v2/tickets/:id/macros/:mid/apply',
          ({ request }) => {
            paths.push(new URL(request.url).pathname);
            return HttpResponse.json({ result: { ticket: { status: 'solved' } } });
          },
        ),
      );
      const tool = findTool('preview_macro_diff');
      await tool.handler({ ticket_id: 1, macro_id: 700 });
      expect(paths).toContain('/api/v2/tickets/1');
      expect(paths).toContain('/api/v2/tickets/1/macros/700/apply');
    });

    it('is a write tool so it is filtered out under --read-only', () => {
      const tool = findTool('preview_macro_diff');
      expect(tool.readOnly).toBe(false);
      expect(tool.annotations.readOnlyHint).toBe(false);
      expect(tool.annotations.destructiveHint).toBe(false);
    });
  });
});
