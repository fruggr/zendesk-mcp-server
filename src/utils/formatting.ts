import { CHARACTER_LIMIT } from '../constants.js';
import type {
  PaginationMeta,
  ZendeskArticle,
  ZendeskArticleAttachment,
  ZendeskAudit,
  ZendeskAuditEvent,
  ZendeskBrand,
  ZendeskCategory,
  ZendeskComment,
  ZendeskContentTag,
  ZendeskLabel,
  ZendeskMacro,
  ZendeskMacroAction,
  ZendeskOrganization,
  ZendeskPermissionGroup,
  ZendeskRequest,
  ZendeskRequestCommentAuthor,
  ZendeskSection,
  ZendeskSlaLiveMetric,
  ZendeskSlaPolicy,
  ZendeskSlaSideloadEntry,
  ZendeskTicket,
  ZendeskTicketField,
  ZendeskTranslation,
  ZendeskUser,
  ZendeskUserSegment,
  ZendeskView,
  ZendeskViewCount,
  ZendeskViewExecuteRow,
} from '../types.js';

// The advice closing the truncation notice is the caller's: only the call site
// knows what can be done about it, and telling an agent to paginate a tool
// without pagination sends it in circles (#265). The default serves the
// paginated list renderers.
export const truncateIfNeeded = (
  text: string,
  advice = 'Use pagination or filters to reduce results.',
): string => {
  if (text.length <= CHARACTER_LIMIT) return text;
  return `${text.slice(0, CHARACTER_LIMIT)}\n\n--- Response truncated (${text.length} chars, limit ${CHARACTER_LIMIT}). ${advice} ---`;
};

// Display label → the write-tool input that sets the field, where the two
// names differ. Rendered as `**Label** (input)` so an agent writing back what it
// just read uses the input's name, not a guess from the label (#339).
export const INPUT_NAME_OF = {
  Labels: 'label_names',
  Section: 'section_id',
  'Permission group': 'permission_group_id',
  'User segment': 'user_segment_id',
  Assignee: 'assignee_id',
  Requester: 'requester_id',
  Organization: 'organization_id',
  Problem: 'problem_id',
  Form: 'form_id',
  // Ticket history labels, read before undoing a change with update_ticket.
  assignee: 'assignee_id',
  requester: 'requester_id',
  group: 'group_id',
} as const;

const writable = (label: keyof typeof INPUT_NAME_OF): string =>
  `**${label}** (${INPUT_NAME_OF[label]})`;

// Exported so a caller that prefixes its own title can assemble header + body
// itself and truncate the whole thing once, instead of truncating through
// formatList and then prepending a title the character budget never saw.
export const formatPagination = (meta: PaginationMeta): string => {
  const parts = [`Results: ${meta.count}`];
  if (meta.has_more) {
    // An offset page number is not a cursor: naming it one sent agents looking
    // for a `cursor` parameter the offset tools do not have (#388).
    parts.push(
      meta.next_page === undefined
        ? `More available (cursor: ${meta.after_cursor})`
        : `Next page: ${meta.next_page} (pass as page)`,
    );
  }
  return parts.join(' | ');
};

// Shown on every incident, linked or not, so an agent triaging one sees at once
// whether it still needs a problem; any other ticket shows it only if linked.
const problemPart = (ticket: ZendeskTicket): string =>
  ticket.type === 'incident' || ticket.problem_id != null
    ? ` | ${writable('Problem')}: ${ticket.problem_id ?? 'none'}`
    : '';

const ticketLines = (ticket: ZendeskTicket, body: string): string =>
  [
    `## Ticket #${ticket.id}: ${ticket.subject}`,
    `- **Status**: ${ticket.status} | **Priority**: ${ticket.priority ?? 'none'} | **Type**: ${ticket.type ?? 'none'}${problemPart(ticket)}`,
    `- ${writable('Requester')}: ${ticket.requester_id} | ${writable('Organization')}: ${ticket.organization_id ?? 'none'} | ${writable('Assignee')}: ${ticket.assignee_id ?? 'unassigned'}`,
    `- **Tags**: ${ticket.tags.length > 0 ? ticket.tags.join(', ') : 'none'}`,
    `- **Created**: ${ticket.created_at} | **Updated**: ${ticket.updated_at}`,
    body ? `\n${body}` : '',
  ]
    .filter(Boolean)
    .join('\n');

export const formatTicket = (ticket: ZendeskTicket): string =>
  ticketLines(ticket, ticket.description);

export const DESCRIPTION_EXCERPT_CHARS = 200;

// A cut between the halves of a surrogate pair (an emoji) leaves a lone
// surrogate, which is not valid UTF-8 on the wire.
const TRAILING_HIGH_SURROGATE = /[\uD800-\uDBFF]$/;

/** A ticket description on one line, cut to DESCRIPTION_EXCERPT_CHARS with a pointer to get_ticket. */
export const descriptionExcerpt = (description: string | null | undefined): string => {
  const text = (description ?? '').replace(/\s+/g, ' ').trim();
  if (text.length <= DESCRIPTION_EXCERPT_CHARS) return text;
  const cut = text.slice(0, DESCRIPTION_EXCERPT_CHARS).replace(TRAILING_HIGH_SURROGATE, '');
  return `${cut.trimEnd()}… (excerpt; full text: get_ticket)`;
};

// The list rendering of a ticket. Descriptions were two thirds of a search page
// and one alone can fill the response limit, so a list carries an excerpt and
// get_ticket the full text (#388).
export const formatTicketSummary = (ticket: ZendeskTicket): string =>
  ticketLines(ticket, descriptionExcerpt(ticket.description));

const formatConditionValue = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

export const formatSlaPolicy = (policy: ZendeskSlaPolicy): string => {
  const conditions = [
    ...policy.filter.all.map((c) =>
      `all: ${c.field} ${c.operator} ${formatConditionValue(c.value)}`.trim(),
    ),
    ...policy.filter.any.map((c) =>
      `any: ${c.field} ${c.operator} ${formatConditionValue(c.value)}`.trim(),
    ),
  ];
  const targets = policy.policy_metrics.map(
    (m) =>
      `  - ${m.priority} / ${m.metric}: ${m.target} min${m.business_hours ? ' (business)' : ''}`,
  );
  return [
    `## SLA policy: ${policy.title} (${policy.id})`,
    policy.description ? `- **Description**: ${policy.description}` : '',
    `- **Position**: ${policy.position}`,
    conditions.length > 0 ? `- **Conditions**: ${conditions.join('; ')}` : '',
    targets.length > 0 ? '- **Targets**:' : '',
    ...targets,
  ]
    .filter(Boolean)
    .join('\n');
};

// Render a ticket field definition. Surfaces the id (what custom_fields writes
// need), the type, and — for dropdown/multiselect (custom_field_options) or
// system fields (system_field_options) — the exact value tags accepted, so the
// caller can map a natural-language intent to a valid write without guessing.
export const formatTicketField = (field: ZendeskTicketField): string => {
  const flags = [
    field.active ? 'active' : 'inactive',
    field.required ? 'required' : 'optional',
  ].join(', ');
  const options = field.custom_field_options ?? field.system_field_options ?? [];
  return [
    `## ${field.title} (id ${field.id})`,
    `- **Type**: ${field.type} | **${flags}**`,
    field.description ? `- **Description**: ${field.description}` : '',
    field.tag ? `- **Tag**: ${field.tag}` : '',
    options.length > 0 ? '- **Options** (name → value):' : '',
    ...options.map((o) => `  - ${o.name} → ${o.value}`),
  ]
    .filter(Boolean)
    .join('\n');
};

// Render an arbitrary Zendesk field value as a compact string: arrays as
// comma-joined tokens, scalars and objects through the shared
// `formatConditionValue` ladder. Shared by the macro formatters so list_macros
// and preview_macro_diff cannot drift apart.
export const formatFieldValue = (value: unknown): string =>
  // Recurse per element so an array of objects renders as JSON tokens rather than
  // the useless "[object Object]" a bare join produces; scalars/objects reuse the
  // existing condition-value stringifier (which encodes arrays as JSON, hence the
  // array case stays here rather than delegating).
  Array.isArray(value) ? value.map(formatFieldValue).join(', ') : formatConditionValue(value);

// One macro action rendered as `field → value`. Long values (a canned reply in
// `comment_value`) are previewed rather than dumped whole, keeping a macro list
// scannable; the full reply text is materialized by preview_macro_diff against a
// ticket, not here.
const MACRO_VALUE_PREVIEW = 120;
const formatMacroActionValue = (value: unknown): string => {
  const oneLine = formatFieldValue(value).replace(/\s+/g, ' ').trim();
  return oneLine.length > MACRO_VALUE_PREVIEW
    ? `${oneLine.slice(0, MACRO_VALUE_PREVIEW)}…`
    : oneLine;
};

const formatMacroAction = (action: ZendeskMacroAction): string =>
  `  - ${action.field} → ${formatMacroActionValue(action.value)}`;

// Render a macro definition for list_macros: its id (what preview_macro_diff needs),
// title, availability scope, and the ordered bundle of actions it applies so a
// caller can judge a macro's effect before previewing it against a ticket.
export const formatMacro = (macro: ZendeskMacro): string => {
  // A shared macro comes back with `restriction: null` — but the API also
  // renders an unrestricted macro as an empty object `{}`, so key off a real
  // `type` rather than mere truthiness to avoid mislabeling it "restricted".
  const scope = macro.restriction?.type ? 'restricted' : 'shared';
  const actions = macro.actions ?? [];
  return [
    `## ${macro.title} (id ${macro.id})`,
    `- **${macro.active ? 'active' : 'inactive'}** | **Scope**: ${scope}`,
    macro.description ? `- **Description**: ${macro.description}` : '',
    actions.length > 0 ? '- **Actions**:' : '- **Actions**: none',
    ...actions.map(formatMacroAction),
  ]
    .filter(Boolean)
    .join('\n');
};

export const minutesUntil = (iso: string, now: number): number | null => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.round((t - now) / 60_000);
};

// Stages carrying no live obligation: the metric is parked (`paused`) or already
// settled (`achieved`, `fulfilled`), so its `breach_at` is a record, not a deadline
// anyone is running against. One list, read by both the per-metric countdown and
// the `Next breach` header (#260).
const STAGES_WITHOUT_LIVE_DEADLINE: ReadonlySet<string | undefined> = new Set([
  'paused',
  'achieved',
  'fulfilled',
]);

const hasRunningStage = (m: ZendeskSlaLiveMetric): boolean =>
  !STAGES_WITHOUT_LIVE_DEADLINE.has(m.stage);

export const hasPendingDeadline = (
  m: ZendeskSlaLiveMetric,
): m is ZendeskSlaLiveMetric & { breach_at: string } =>
  hasRunningStage(m) &&
  // Stryker disable next-line ConditionalExpression: this half narrows the type for
  // the compiler, nothing more. At runtime a missing `breach_at` parses to NaN and is
  // dropped by the guard below either way, so forcing it true changes no output.
  typeof m.breach_at === 'string';

interface SlaDeadline {
  due: string;
  at: number;
}

const formatSlaMetric = (m: ZendeskSlaLiveMetric, now: number): string => {
  const stage = m.stage ?? 'unknown';
  const due = m.breach_at ?? null;
  const parts = [`- **${m.metric}** — ${stage}`];
  if (due) {
    const remaining = minutesUntil(due, now);
    if (!hasRunningStage(m) || remaining == null) {
      parts.push(`due ${due}`);
    } else if (remaining < 0) {
      parts.push(`due ${due} — breached (${Math.abs(remaining)} min overdue)`);
    } else {
      parts.push(`due ${due} — ${remaining} min remaining`);
    }
  }
  return parts.join('; ');
};

// Live SLA block appended after a formatted ticket. Renders only what the Search
// `slas` sideload carries (per-metric stage + breach countdown) — targets and
// policy identity are not on the wire (see `list_sla_policies`). Returns '' when
// no policy applies, so concatenating is always safe. `Next breach` speaks only for
// metrics that are running (#260). `urgency` is the pushed `**Urgency**` line, ''
// when push is off or nothing is urgent.
export const formatSlaBlock = (
  entry: ZendeskSlaSideloadEntry | undefined,
  urgency = '',
  heading = '### SLA',
): string => {
  if (!entry?.policy_metrics || entry.policy_metrics.length === 0) return '';
  const now = Date.now();
  const lines = [heading];
  const pending = entry.policy_metrics
    .filter(hasPendingDeadline)
    .map((m) => ({ due: m.breach_at, at: Date.parse(m.breach_at) }))
    .filter((d) => !Number.isNaN(d.at) && d.at > now);
  // Quote the winning metric's own `breach_at` instead of re-serializing the instant:
  // Zendesk sends no milliseconds, so a normalized header never string-matched the
  // line it points at, and a caller could not tell which metric was breaching (#296).
  const soonest = pending.reduce<SlaDeadline | undefined>(
    (best, d) => (best && best.at <= d.at ? best : d),
    undefined,
  );
  if (soonest) lines.push(`- **Next breach**: ${soonest.due}`);
  if (urgency) lines.push(urgency);
  for (const m of entry.policy_metrics) lines.push(formatSlaMetric(m, now));
  return `\n\n${lines.join('\n')}`;
};

// A view row carries one metric only, the next to breach, so the block says so
// rather than pass for the ticket's whole SLA state.
export const formatNextBreachBlock = (metric: ZendeskSlaLiveMetric | null | undefined): string =>
  metric ? formatSlaBlock({ policy_metrics: [metric] }, '', '### SLA (next breach only)') : '';

/** The next-breaching metric each `/views/{id}/execute` row carries, by ticket id. */
export const nextBreachByTicket = (
  rows: ZendeskViewExecuteRow[],
): Map<number, ZendeskSlaLiveMetric> => {
  const byId = new Map<number, ZendeskSlaLiveMetric>();
  for (const row of rows) {
    const id = row.ticket?.id;
    const metric = row.ticket?.sla_policy_metric;
    if (typeof id === 'number' && metric) byId.set(id, metric);
  }
  return byId;
};

const withName = (id: unknown, names: Map<number, string>): string => {
  const n = Number(id);
  // Zendesk attributes automation/trigger-driven updates to the system actor
  // (author_id -1), which has no user record to resolve — label it plainly.
  if (n === -1) return 'System (-1)';
  const name = names.get(n);
  return name ? `${name} (${id})` : String(id);
};

// Same contract as `formatSlaBlock`: '' when Zendesk reported nothing, so the
// caller concatenates unconditionally. The two lines are not interchangeable:
// followers are notified of internal notes, email CCs only of public
// correspondence. A key present but empty renders `none`, because "nobody is
// subscribed" has to be stated, not inferred from a missing block.
export const formatSubscribersBlock = (
  ticket: Pick<ZendeskTicket, 'follower_ids' | 'email_cc_ids'>,
  names: Map<number, string>,
): string => {
  const line = (label: string, ids: number[]): string =>
    `- **${label}**: ${ids.length > 0 ? ids.map((id) => withName(id, names)).join(', ') : 'none'}`;
  const rows = [
    Array.isArray(ticket.follower_ids) ? line('Followers', ticket.follower_ids) : '',
    Array.isArray(ticket.email_cc_ids) ? line('Email CCs', ticket.email_cc_ids) : '',
  ].filter(Boolean);
  if (rows.length === 0) return '';
  return `\n\n${['### Subscribers', ...rows].join('\n')}`;
};

// `authors` is the id -> name map the caller resolved (side-load or batched
// look-up); an id it does not carry renders as the bare id rather than failing
// the whole thread. The comment id is rendered because it is the only read path
// that exposes it (#265).
export const formatComment = (comment: ZendeskComment, authors?: Map<number, string>): string => {
  const lines = [
    `### ${comment.public ? 'Public comment' : 'Internal note'} (id ${comment.id}) by ${withName(comment.author_id, authors ?? new Map())}`,
    `*${comment.created_at}*`,
  ];
  if (comment.attachments?.length) {
    const summary = comment.attachments.map((a) => `#${a.id} (${a.content_type})`).join(', ');
    lines.push(`Attachments: ${summary}`);
  }
  lines.push('', comment.body);
  return lines.join('\n');
};

// A request as its requester sees it. Deliberately NOT formatTicket: that one
// dereferences `ticket.tags.length` unguarded and a Request has no `tags`, so
// reusing it would throw. It also renders `assignee_id`, which end users are not
// shown, and omits `can_be_solved_by_me`.
export const formatRequest = (request: ZendeskRequest): string =>
  [
    `## Request #${request.id}: ${request.subject}`,
    `- **Status**: ${request.status}${request.type ? ` | **Type**: ${request.type}` : ''}${
      request.priority ? ` | **Priority**: ${request.priority}` : ''
    }`,
    request.ticket_form_id ? `- ${writable('Form')}: ${request.ticket_form_id}` : '',
    // Stated in both directions on purpose: "no" is the answer to "can I close
    // this?", and leaving it implicit invites a pointless attempt that Zendesk
    // would accept with a 200 and silently ignore.
    `- **Can you mark it solved**: ${request.can_be_solved_by_me ? 'yes' : 'no'}`,
    request.via?.channel ? `- **Submitted via**: ${request.via.channel}` : '',
    `- **Created**: ${request.created_at} | **Updated**: ${request.updated_at}`,
    request.description ? `\n${request.description}` : '',
  ]
    .filter(Boolean)
    .join('\n');

// A comment on one's own request. formatComment is wrong here twice: it labels
// a non-public comment "Internal note", which cannot reach this path, and it
// prints a bare `author_id` where the endpoint gives a `users` sideload with the
// `agent` flag that tells a reply from the customer's own comment.
export const formatRequestComment = (
  comment: ZendeskComment,
  authors: Map<number, ZendeskRequestCommentAuthor>,
): string => {
  const author = authors.get(comment.author_id);
  const who = author
    ? `${author.name}${author.agent ? ' (support agent)' : ''}`
    : `user ${comment.author_id}`;
  const lines = [`### Comment by ${who}`, `*${comment.created_at}*`];
  // The URL is load-bearing: the end-user surface has no attachment-fetching
  // operation, and get_ticket_attachments is out of the requests proxy's reach,
  // so without it a customer can see a file was attached and not open it.
  // `content_url` carries its own access token.
  if (comment.attachments?.length) {
    const summary = comment.attachments
      .map((a) => `${a.file_name} (#${a.id}, ${a.content_type}) — ${a.content_url}`)
      .join(', ');
    lines.push(`Attachments: ${summary}`);
  }
  lines.push('', comment.body);
  return lines.join('\n');
};

// Tags rendered as added/removed tokens (`+new`, `-gone`) rather than a full
// before/after list — that is what tag changes actually express. Returns null
// when the set is unchanged. Shared by the macro preview diff and the audit
// history timeline.
export const formatTagDiff = (before: unknown, after: unknown): string | null => {
  const b = new Set(Array.isArray(before) ? before.map(String) : []);
  const a = new Set(Array.isArray(after) ? after.map(String) : []);
  const added = [...a].filter((t) => !b.has(t)).map((t) => `+${t}`);
  const removed = [...b].filter((t) => !a.has(t)).map((t) => `-${t}`);
  return added.length + removed.length === 0
    ? null
    : `- **tags**: ${[...added, ...removed].join(', ')}`;
};

// Audit Change/Create fields whose value is an entity id, and which entity kind
// it resolves to. The single source of truth for both id collection (what to
// look up) and rendering (which name map to use), so the two never drift.
export const AUDIT_ENTITY_FIELDS: Record<string, 'user' | 'group'> = {
  assignee_id: 'user',
  requester_id: 'user',
  submitter_id: 'user',
  group_id: 'group',
};

// On a Create audit, render only these founding facts instead of every column
// Zendesk sets at creation (which would bury the timeline). Post-creation Changes
// are never filtered this way — every field change is shown.
const AUDIT_CREATE_FIELDS = new Set([
  'status',
  'priority',
  'type',
  'assignee_id',
  'group_id',
  'subject',
  'tags',
]);

const AUDIT_FIELD_LABELS: Record<string, string> = {
  assignee_id: 'assignee',
  requester_id: 'requester',
  submitter_id: 'submitter',
  group_id: 'group',
};

const auditLabel = (field: string): string => {
  const label = AUDIT_FIELD_LABELS[field] ?? field;
  return label in INPUT_NAME_OF ? writable(label as keyof typeof INPUT_NAME_OF) : `**${label}**`;
};

// id -> display name maps resolved by the caller (batched user/group look-ups).
export interface AuditNames {
  users: Map<number, string>;
  groups: Map<number, string>;
}

// A Change/Create field value rendered for the timeline: user/group ids resolved
// to "Name (id)", SLA-metric objects reduced to their minutes, everything else via
// formatFieldValue. Returns '' for an empty/absent side.
const renderAuditValue = (field: string, value: unknown, names: AuditNames): string => {
  // The empty-value guard is the contract, not an optimisation: without it an
  // entity field would resolve `''` through `withName`, where `Number('')` is 0 —
  // rendering a name whenever the caller's map carries that key. The production
  // caller filters 0 out, but `AuditNames` does not.
  if (value === null || value === undefined || value === '') return '';
  const entity = AUDIT_ENTITY_FIELDS[field];
  if (entity === 'user') return withName(value, names.users);
  if (entity === 'group') return withName(value, names.groups);
  // `!Array.isArray` is likewise load-bearing rather than defensive padding: an
  // array reaching the SLA-metric branch would be destructured for `minutes` and
  // reported as a duration. Asserted in "never reads an array as an SLA metric".
  if (typeof value === 'object' && !Array.isArray(value) && 'minutes' in value) {
    const { minutes } = value as { minutes?: unknown };
    if (typeof minutes === 'number') return `${minutes} min`;
  }
  return formatFieldValue(value);
};

// A Create event's founding fact: only whitelisted fields, rendered single-sided
// (there is no "before"). Returns null for a non-whitelisted or empty field.
const renderCreateEvent = (event: ZendeskAuditEvent, names: AuditNames): string | null => {
  const field = event.field_name;
  if (!field || !AUDIT_CREATE_FIELDS.has(field)) return null;
  if (field === 'tags') {
    const tags = Array.isArray(event.value) ? event.value.map(String) : [];
    return tags.length > 0 ? `- **tags**: ${tags.join(', ')}` : null;
  }
  const value = renderAuditValue(field, event.value, names);
  return value === '' ? null : `- ${auditLabel(field)}: ${value}`;
};

// A post-creation Change: any field, rendered as before → after. Returns null
// when the value did not actually change after rendering.
const renderChangeEvent = (event: ZendeskAuditEvent, names: AuditNames): string | null => {
  const field = event.field_name;
  if (!field) return null;
  if (field === 'tags') return formatTagDiff(event.previous_value, event.value);
  const after = renderAuditValue(field, event.value, names);
  const before = renderAuditValue(field, event.previous_value, names);
  if (before === after) return null;
  return `- ${auditLabel(field)}: ${before || '(none)'} → ${after || '(none)'}`;
};

const renderAuditEvent = (event: ZendeskAuditEvent, names: AuditNames): string | null => {
  switch (event.type) {
    case 'Create':
      return renderCreateEvent(event, names);
    case 'Change':
      return renderChangeEvent(event, names);
    case 'Comment':
    case 'VoiceComment':
      // Presence only — the body lives on list_ticket_comments, so the
      // timeline attributes the reply without duplicating (or bloating with) it.
      return `- ${event.public === false ? 'Internal note' : 'Public comment'} added`;
    case 'CommentPrivacyChange':
      return '- Comment visibility changed';
    case 'FollowersChange':
      return '- Followers changed';
    case 'EmailCcChange':
      return '- Email CCs changed';
    case 'SatisfactionRating':
      return '- Satisfaction rating recorded';
    default:
      return null;
  }
};

// One audit rendered as a timeline block: a heading (when — who — channel) plus a
// line per meaningful change. Returns null when the audit carries only filtered
// system-noise events, so an all-noise update (e.g. a trigger that just sent a
// notification) produces no block rather than an empty one.
export const formatAudit = (audit: ZendeskAudit, names: AuditNames): string | null => {
  const lines = audit.events
    .map((e) => renderAuditEvent(e, names))
    .filter((l): l is string => l !== null);
  if (lines.length === 0) return null;
  const channel = audit.via?.channel ? ` via ${audit.via.channel}` : '';
  const heading = `### ${audit.created_at} — ${withName(audit.author_id, names.users)}${channel}`;
  return [heading, ...lines].join('\n');
};

export const formatUser = (user: ZendeskUser): string =>
  [
    `## ${user.name} (${user.id})`,
    `- **Email**: ${user.email}`,
    `- **Role**: ${user.role}`,
    user.role_type != null ? `- **Role type**: ${user.role_type}` : '',
    `- **Active**: ${user.active}`,
    user.organization_id ? `- **Organization**: ${user.organization_id}` : '',
  ]
    .filter(Boolean)
    .join('\n');

export const formatOrganization = (org: ZendeskOrganization): string =>
  [
    `## ${org.name} (${org.id})`,
    org.details ? `- **Details**: ${org.details}` : '',
    org.domain_names.length > 0 ? `- **Domains**: ${org.domain_names.join(', ')}` : '',
    org.tags.length > 0 ? `- **Tags**: ${org.tags.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

export const formatArticleSummary = (article: ZendeskArticle): string =>
  [
    `## ${article.title} (${article.id})`,
    `- **Locale**: ${article.locale} | **Source locale**: ${article.source_locale}`,
    `- ${writable('Section')}: ${article.section_id} | **Draft**: ${article.draft}`,
    // Surface promoted status only when the article IS promoted, with the caveat
    // that changing it is admin-gated — so an editor doesn't try (and fail) to
    // toggle it. Non-promoted articles omit the line entirely (via filter(Boolean)).
    article.promoted
      ? '- **Promoted**: featured in its section — changing this requires Help Center admin (Guide admin) rights; set via update_article `promoted`.'
      : '',
    // Surface the visibility/edit IDs so an editor without Guide-admin rights can
    // reuse them (list_permission_groups / list_user_segments are admin-gated, #161).
    `- ${writable('Permission group')}: ${article.permission_group_id} | ${writable('User segment')}: ${
      article.user_segment_id ?? 'everyone (no segment)'
    }`,
    typeof article.position === 'number' ? `- **Position**: ${article.position}` : '',
    article.label_names.length > 0
      ? `- ${writable('Labels')}: ${article.label_names.join(', ')}`
      : '',
    `- **Created**: ${article.created_at} | **Updated**: ${article.updated_at}`,
  ]
    .filter(Boolean)
    .join('\n');

export const formatArticle = (article: ZendeskArticle): string =>
  [formatArticleSummary(article), '', article.body].join('\n');

export const formatTranslationSummary = (translation: ZendeskTranslation): string =>
  [
    `## Translation: ${translation.locale} (${translation.id})`,
    `- **Title**: ${translation.title}`,
    `- **Draft**: ${translation.draft}`,
    `- **Updated**: ${translation.updated_at}`,
  ].join('\n');

export const formatTranslation = (translation: ZendeskTranslation): string =>
  [formatTranslationSummary(translation), '', translation.body].join('\n');

// Section and category translations reuse the article translation object with
// different meanings: `title` is the localized *name*, `body` the localized
// *description*. Rendered in the vocabulary list_sections / list_categories
// already use. The description is reported present/absent — metadata, not
// content.
export const formatNodeTranslationSummary = (translation: ZendeskTranslation): string =>
  [
    `## Translation: ${translation.locale} (${translation.id})`,
    `- **Name**: ${translation.title}`,
    `- **Description**: ${translation.body ? 'set' : 'empty'}`,
    `- **Draft**: ${translation.draft}`,
    `- **Updated**: ${translation.updated_at}`,
  ].join('\n');

export const formatCategory = (category: ZendeskCategory): string =>
  `- **${category.name}** (${category.id}) — ${category.description || 'No description'}`;

// Flags after the URL carry the two facts a caller scopes on: which brand a
// bare (unscoped) server talks to, and which are served at all.
export const formatBrand = (brand: ZendeskBrand): string =>
  `- **${brand.name}** (${brand.id}) — ${brand.brand_url}${brand.default ? ' — default' : ''}${brand.active ? '' : ' — inactive'}`;

export const formatSection = (section: ZendeskSection): string =>
  `- **${section.name}** (${section.id}) — Category: ${section.category_id} — ${section.description || 'No description'}`;

// Counts are cached by Zendesk; a non-fresh one is marked "(count updating)" so
// the caller does not read a stale or estimated value as exact. Rendered via
// `count.pretty`, which already carries the exact/approximate/"not yet computed"
// form.
export const formatView = (view: ZendeskView, count?: ZendeskViewCount): string => {
  const countText = count
    ? ` — ${count.pretty} ticket(s)${count.fresh ? '' : ' (count updating)'}`
    : '';
  const description = view.description ? ` — ${view.description}` : '';
  return `- **${view.title}** (id ${view.id})${countText}${description}`;
};

export const formatPermissionGroup = (group: ZendeskPermissionGroup): string =>
  `- **${group.name}** (${group.id})${group.built_in ? ' — Built-in' : ''}`;

export const formatContentTag = (tag: ZendeskContentTag): string => `- **${tag.name}** (${tag.id})`;

export const formatLabel = (label: ZendeskLabel): string => `- **${label.name}** (${label.id})`;

export const formatUserSegment = (segment: ZendeskUserSegment): string =>
  `- **${segment.name}** (${segment.id}) — ${segment.user_type}${segment.built_in ? ' — Built-in' : ''}`;

export const formatAttachment = (attachment: ZendeskArticleAttachment): string =>
  `- **${attachment.file_name}** (${attachment.id}) — ${attachment.content_type} — ${attachment.size} bytes`;

// `advice` overrides the truncation notice's closing sentence, for the callers
// that render a list through this helper yet expose no pagination parameter of
// their own (see truncateIfNeeded).
export const formatList = <T>(
  items: T[],
  formatter: (item: T) => string,
  meta?: PaginationMeta,
  advice?: string,
): string => {
  const header = meta ? formatPagination(meta) : '';
  const body = items.map(formatter).join('\n\n');
  const text = [header, body].filter(Boolean).join('\n\n');
  // `undefined` falls through to truncateIfNeeded's own default sentence.
  return truncateIfNeeded(text, advice);
};

/**
 * formatList for a paginated list whose items must arrive whole: past
 * CHARACTER_LIMIT it stops before the first item that does not fit, instead of
 * cutting mid-item, and the notice closes with `resume(shown, onPage)`, the
 * caller's exact call for the rest. The header then drops its next-page hint,
 * which would skip the items left out. Only a first item too big on its own
 * still falls back to truncateIfNeeded, resuming after it when others follow.
 * `headerOf` renders the header from the meta, formatPagination by default.
 */
export const formatFittingList = <T>(
  items: T[],
  formatter: (item: T) => string,
  meta: PaginationMeta,
  resume: (shown: number, onPage: number) => string,
  headerOf: (meta: PaginationMeta) => string = formatPagination,
): string => {
  const header = headerOf(meta);
  const blocks = items.map(formatter);
  const text = [header, ...blocks].join('\n\n');
  if (text.length <= CHARACTER_LIMIT) return text;
  const cutHeader = headerOf({ ...meta, has_more: false });
  const notice = (count: number): string =>
    `\n\n--- Showing ${count} of the ${items.length} results on this page: the next one would pass the ${CHARACTER_LIMIT}-character response limit. ${resume(count, items.length)} ---`;
  let used = cutHeader.length;
  let shown = 0;
  for (const block of blocks) {
    const next = used + 2 + block.length;
    if (next + notice(shown + 1).length > CHARACTER_LIMIT) break;
    used = next;
    shown += 1;
  }
  if (shown === 0) {
    // Resume after the cut first item; when the cut page fits after all, only
    // the next-page hint overflowed and the plain truncation keeps it.
    const cut = [cutHeader, ...blocks].join('\n\n');
    return items.length > 1 && cut.length > CHARACTER_LIMIT
      ? truncateIfNeeded(cut, resume(1, items.length))
      : truncateIfNeeded(text);
  }
  return [cutHeader, ...blocks.slice(0, shown)].join('\n\n') + notice(shown);
};
