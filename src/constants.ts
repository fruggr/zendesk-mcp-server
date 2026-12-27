import { readEnv } from './utils/env';

// Unchecked Number() coercion is unsafe here: '' yields 0 and a typo NaN, either
// silently breaking the guardrail that reads the value. These constants are all
// counts and sizes, so a fraction or an unsafe integer is a typo — fall back.
const positiveIntEnv = (name: string, fallback: number): number => {
  const raw = readEnv(name).value;
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

// Ceiling on one tool response; past it the text is cut and a notice explains
// what to do (truncateIfNeeded). The default protects the client's context
// budget, so raising it is rarely right; it is overridable mainly to exercise
// truncation on a small tenant.
export const CHARACTER_LIMIT = positiveIntEnv('RESPONSE_CHARACTER_LIMIT', 25_000);
export const DEFAULT_PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 100;

// The Guide content-tags endpoint (/guide/content_tags) caps page[size] at 30
// and 400s on anything larger, unlike the other Help Center list endpoints that
// allow up to 100. Reusing the shared MAX_PAGE_SIZE (100) here always failed
// (issue #162), so list_content_tags gets its own limit.
export const CONTENT_TAGS_MAX_PAGE_SIZE = 30;

// Not an API cap (the endpoint allows 100): the binding constraint is
// CHARACTER_LIMIT, because comment bodies are long. A default of 100 would
// truncate almost every first page — the failure this tool exists to fix (#265).
// Callers who want more follow the cursor.
export const DEFAULT_TICKET_COMMENT_PAGE_SIZE = 20;

// Same constraint for ticket lists (#388): measured on a live tenant, a list item
// is ~750 characters at p90 even with its description cut to an excerpt, so 100
// never fits CHARACTER_LIMIT and 25 leaves room for long subjects and tags. The
// unified search, whose results are mostly tickets, shares it.
export const DEFAULT_TICKET_LIST_PAGE_SIZE = 25;
export const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;

// TTL for the per-session Help Center topology cache (zendesk-hc://topology).
// The tenant's structure (locales, category/section tree, segments) changes
// rarely, so a short TTL keeps a session's repeated reads cheap without going
// stale for long after a reorg.
export const TOPOLOGY_TTL_MS = 5 * 60 * 1000;

// TTL for the per-session promoted-articles cache backing the article resources'
// list callback (zendesk-hc://article/{id}). Promoted/featured status changes
// rarely, so a short TTL keeps a session's repeated resources/list calls cheap
// without going stale for long.
export const ARTICLE_RESOURCES_TTL_MS = 5 * 60 * 1000;

// TTL for the fulfilled brand list memoised by the brand resolver: brands
// change rarely, but a brand ADDED after startup must still resolve without a
// restart, so the cache expires instead of living for the process. The
// per-consumers coalescing (one /brands walk per server, not per caller) is
// unaffected — everything within the TTL still shares the one walk.
export const BRAND_LIST_TTL_MS = 5 * 60 * 1000;

// TTL for each Help Center's default locale, which list_articles needs to sort by
// title. It almost never changes; expiring it only spares a restart when it does.
export const DEFAULT_LOCALE_TTL_MS = 60 * 60 * 1000;

// Bounds the promoted-article scan on a large Help Center: the API has no
// server-side promoted filter, so the list callback pages through /articles and
// filters client-side. Promoted articles beyond the cap are omitted, and the
// truncation logged.
export const ARTICLE_RESOURCES_SCAN_MAX_PAGES = positiveIntEnv(
  'ARTICLE_RESOURCES_SCAN_MAX_PAGES',
  20,
);

// Must match the redirect URL registered in the Zendesk OAuth client. Picked
// outside the usual dev range (3000/5000/8080…) and below the OS ephemeral ranges
// (Linux ≥ 32768, Windows ≥ 49152), so it is neither commonly taken nor grabbed
// by a transient socket.
export const DEFAULT_CALLBACK_PORT = 27439;

// Per-attachment cap for inline image content. Images larger than this are
// returned as text references instead of base64 image content blocks. The
// default, in bytes, is aligned with the Anthropic vision API per-image limit.
export const MAX_ATTACHMENT_BYTES = positiveIntEnv('ATTACHMENT_MAX_BYTES', 5 * 1024 * 1024);

// Maximum number of images embedded as base64 in a single tool call. Remaining
// images are returned as text references.
export const MAX_EMBEDDED_IMAGE_COUNT = positiveIntEnv('EMBEDDED_IMAGES_MAX', 10);

// Largest JSON-RPC message the stdio transport accepts, and the ceiling the
// payload guards derive from. Ours rather than the SDK's default: the caps
// derived from it are published as `maxLength`, and a contract that moves when a
// dependency bumps its own is one nobody decided (docs/mcp-metadata.md). Not
// overridable.
export const STDIO_MAX_MESSAGE_BYTES = 10 * 1024 * 1024;

// Room for what wraps our content: the JSON-RPC envelope, plus a request id the
// client picks and the spec does not bound. Measured at 53 bytes for a plain
// response — oversized on purpose, which buys the guards independence from an
// envelope we do not control.
const ENVELOPE_RESERVE_BYTES = 64 * 1024;

// One budget for the content of a message, applied deliberately in both
// directions: what we may emit, and what we accept. Named so the two cannot
// drift apart by editing one expression.
const MESSAGE_CONTENT_BUDGET_BYTES = STDIO_MAX_MESSAGE_BYTES - ENVELOPE_RESERVE_BYTES;

// Outbound: total weight of one tool response. The two caps above bound each
// image and how many, never the sum (#205). The override can only lower it; a
// larger value is clamped, because emitting past what the transport carries
// fails on the client's side.
export const MAX_RESPONSE_BYTES = Math.min(
  positiveIntEnv('RESPONSE_MAX_BYTES', MESSAGE_CONTENT_BUDGET_BYTES),
  MESSAGE_CONTENT_BUDGET_BYTES,
);

// Inbound: longest base64 string accepted on an attachment input, and the summed
// ceiling for the array parameters. Published as `maxLength` for an agent to read
// before calling; it cannot prevent the overflow itself, as the read buffer bursts
// before anything is parsed. Not overridable, so the schema is environment-independent.
export const MAX_BASE64_INPUT_CHARS = MESSAGE_CONTENT_BUDGET_BYTES;

// The inbound ceiling as file megabytes, for the tool descriptions. Base64 carries
// 3 bytes per 4 characters. Exported rather than derived per module so the two
// tool files cannot advertise different figures for one ceiling.
export const MAX_BASE64_INPUT_MB = Number.parseFloat(
  (((MAX_BASE64_INPUT_CHARS / 4) * 3) / (1024 * 1024)).toFixed(2),
);

// Hard cap on comment pages fetched when collecting ticket attachments; raise it
// for tickets with many comments.
export const MAX_COMMENT_PAGES = positiveIntEnv('COMMENT_MAX_PAGES', 10);

// Max /ticket_fields pages scanned when resolving a form's fields. That endpoint
// cannot say when it is done: `count` is the UNFILTERED total (measured 27 while
// returning 8 rows with `next_page: null`). We follow `next_page` alone, bounded
// here.
export const TICKET_FIELD_SCAN_MAX_PAGES = positiveIntEnv('TICKET_FIELD_SCAN_MAX_PAGES', 10);

// Blast-radius guard: moving one article can rewrite the `position` of several
// neighbours, so past this many the tool refuses without confirm:true — a single
// "move to top" must not silently rewrite hundreds of articles.
export const REORDER_CONFIRM_THRESHOLD = positiveIntEnv('REORDER_CONFIRM_THRESHOLD', 20);

// Body size from which get_article nudges callers toward section-scoped article tools
// (get_article_outline / get_article_section / update_article_section)
// instead of fetching/rewriting the full body.
export const LARGE_ARTICLE_BODY_CHARS = 3_000;

export const getBaseUrl = (subdomain: string): string => `https://${subdomain}.zendesk.com/api/v2`;

// Zendesk addresses multi-brand Help Centers by HOST, not by a path segment:
// the brand's zendesk.com subdomain serves the standard /api/v2/help_center
// path, and only that brand's content (verified live: a host-mapped brand
// answers identically on its zendesk subdomain). A brand is only ever
// <subdomain>.zendesk.com, so the EFFECTIVE subdomain — the account's, or the
// resolved brand's — is the single argument; there is no separate host form.
export const getHelpCenterBaseUrl = (subdomain: string): string =>
  `https://${subdomain}.zendesk.com/api/v2/help_center`;

export const getOAuthUrls = (subdomain: string) => ({
  authorizeUrl: `https://${subdomain}.zendesk.com/oauth/authorizations/new`,
  tokenUrl: `https://${subdomain}.zendesk.com/oauth/tokens`,
});
