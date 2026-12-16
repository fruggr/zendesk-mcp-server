# MCP tools reference: Zendesk MCP Server

The complete tool-by-tool reference for the [Zendesk MCP Server](../README.md),
grouped by namespace. Each tool is exposed according to the active `--mode`
(`all` exposes every tool individually; `namespace` and `single` wrap them in
proxies). See [Tool surface](../README.md#tool-surface) in the README for how
modes and the `--namespace` / `--tool` filters shape the surface.

The **Mode** column marks each tool as `read` or `write`; `--read-only` filters
out every `write` tool before the proxies are built. A `local write` changes only
this server's own per-user settings, never Zendesk, so `--read-only` keeps it.

<details>
<summary><strong>Tickets</strong></summary>

| Tool | Description | Mode |
|------|-------------|------|
| `get_ticket` | Retrieve a ticket by ID with optional comments, the problem an incident is linked to, its live SLA state (resolved via a scoped search, with an Urgency line when the server pushes SLA urgency) and who the ticket reaches, resolved to names (followers get internal notes too, email CCs only the public correspondence); the thread comes back whole, so reach for `list_ticket_comments` on a long one | read |
| `list_ticket_comments` | Read a ticket's conversation (public replies and internal notes, full bodies) newest-first and cursor-paginated, with comment ids and authors resolved to names — the paged alternative to `get_ticket(include_comments=true)` on a long thread | read |
| `get_ticket_history` | Read a ticket's change history (audit trail) as a chronological, oldest-first timeline of who changed what and when: field changes as before → after with actor names, comment presence (not bodies), system noise filtered; cursor-paginated | read |
| `get_ticket_attachments` | Download ticket attachments. Images are delivered as native multimodal content for the client's own model to analyze; oversize/over-limit images and non-images come back as text references, a listing that would exceed the response budget is truncated with a block naming how many attachments were omitted, and a comment scan stopped at its page cap (`COMMENT_MAX_PAGES`) says later comments were not scanned. With `attachment_ids` (up to 25), the files are checked against the ticket's comments (read only until every id is found): an id not on the ticket is named rather than listed, and one past the page cap is fetched directly and flagged as unchecked. Without `attachment_ids`, real attachments come before images pasted into email bodies (`inline`), which are listed once per type and size and, under 4 KB (signature icons), as references only | read |
| `search_tickets` | Search tickets using Zendesk query syntax, with per-result SLA state and, when the server pushes SLA urgency, an Urgency line (BREACHED / CRITICAL / WARNING); 25 per page by default, descriptions as excerpts (full text: `get_ticket`); `group:me` is read as the caller's only group, and fails naming the groups when there are none or several | read |
| `list_tickets` | List tickets with cursor-based pagination, 25 per page by default, descriptions as excerpts | read |
| `get_linked_incidents` | Get incidents linked to a problem ticket, descriptions as excerpts; link one with `update_ticket` `problem_id` | read |
| `list_sla_policies` | List SLA policies with filter conditions and per-priority targets (requires an admin token, or a custom role with the SLA-management permission) | read |
| `list_sla_alerts` | List the SLA metrics breached or about to breach across your tickets, your groups', all unsolved tickets, a view or any search query — one compact line each, grouped BREACHED / CRITICAL / WARNING, soonest first, against your thresholds (overridable per call); asks for the set through a form when the client supports it, else defaults to your own tickets; never changes Zendesk, and only remembers that you were shown the thresholds | read |
| `get_ticket_metrics` | Read the elapsed-time metrics of up to 100 tickets in one call: reply, resolution, wait and on-hold times in calendar and business minutes, reopens, replies, stations and key timestamps — recorded even where no SLA policy applies | read |
| `list_ticket_fields` | List ticket field definitions (system + custom) with ids, types, and dropdown/multiselect option values, to resolve `custom_fields` ids and accepted values for create_ticket / update_ticket | read |
| `list_views` | List the agent's active views (saved ticket queues) with best-effort (cached, may show "(count updating)") ticket counts, to see where the workload sits before opening a queue | read |
| `get_view_tickets` | Read the tickets inside a view (by title or id) in the view's own configured sort order, cursor-paginated, each ticket with its next SLA breach read from the view at no extra cost (every metric: get_ticket / search_tickets); 25 per page by default, descriptions as excerpts | read |
| `list_macros` | List the active macros available to the authenticated user, with each macro's id, title, scope, and ordered actions | read |
| `create_ticket` | Create a new ticket with subject, description, requester, organization, priority, tags..., optionally as an incident linked to a problem (`problem_id`); a requester, organization or problem link Zendesk did not keep is reported | write |
| `update_ticket` | Update ticket status, priority, requester, organization, assignee, tags, custom fields, link an incident to a problem, move it or unlink it (`problem_id`, `"none"` to unlink), and add or remove followers and email CCs by user id; a requester, organization or problem link Zendesk did not set is reported as not applied, an organization moved along with a new requester as changed | write |
| `add_private_note` | Add an internal note (not visible to requester), optionally with file attachments | write |
| `add_public_comment` | Add a public comment (visible to requester), optionally with file attachments | write |
| `manage_tags` | Add or remove tags on a ticket | write |
| `preview_macro_diff` | Preview a macro's changes to a ticket as a before → after diff (only changed fields + reply), without saving; commit via update_ticket / add_public_comment / add_private_note | write |

</details>

<details>
<summary><strong>Help Center</strong></summary>

When `--brand-ids` names several brands or `all`, every brand-scoped Help Center
tool (all of them except `list_brands`, `list_permission_groups`,
`list_content_tags`, `create_content_tag` and `list_user_segments`) takes a
**required** `brand_id` parameter naming the brand for that call — by id or
subdomain — restricted to the allow-list (or any brand with `--brand-ids all`).
There is no silent default: a call without `brand_id` fails. Ids and subdomains
come from `list_brands`, which is only exposed in this mode. With a single
`--brand-ids` entry the server is locked to that brand and no schema carries
`brand_id`; with the flag unset the account default brand is used and
`brand_id` does not exist. `list_user_segments` is account-wide (user segments
are shared across brands) and never takes `brand_id`.

| Tool | Description | Mode |
|------|-------------|------|
| `list_brands` | List the account's brands — the discovery source for the per-call `brand_id` on multi-brand accounts (only exposed with `--brand-ids` naming several brands or `all`) | read |
| `search_articles` | Full-text search across Help Center articles | read |
| `get_article` | Retrieve article by ID with full HTML body | read |
| `get_article_outline` | Compact outline of an article (sections + available translations) | read |
| `get_article_section` | Retrieve a single section (html or markdown) | read |
| `list_categories` | List all Help Center categories | read |
| `list_sections` | List sections, optionally filtered by category | read |
| `list_articles` | List articles with sorting and translation info | read |
| `list_promoted_articles` | List the promoted ("featured") articles (scans + filters client-side, page-capped) | read |
| `list_article_translations` | List available translations for an article | read |
| `list_section_translations` | List a section's translations with their draft state, telling an untranslated section apart from an unpublished one | read |
| `list_category_translations` | List a category's translations with their draft state, telling an untranslated category apart from an unpublished one | read |
| `find_translation_gaps` | Audit a locale across every category **and** every section, reporting each one that has no translation or only an unpublished draft; scope it to one category with `category_id` (two listings, covering up to 100 categories and 100 sections; a larger tree is flagged as first-page-only) | read |
| `list_article_attachments` | List attachments on an article | read |
| `list_permission_groups` | List Guide permission groups (needed to create articles; requires Guide-admin / Help Center manager rights) | read |
| `list_content_tags` | List Guide content tags (end-user visible), cursor-paginated with name-prefix filter and sort | read |
| `list_labels` | List article labels (search ranking, not user-visible) | read |
| `list_user_segments` | List user segments (article visibility; account-wide, no `brand_id`; requires Guide-admin / Help Center manager rights) | read |
| `compare_translations` | Compare two locales of an article: target freshness (from updated_at), Zendesk `outdated` flag, structural verdict, and per-section presence status (word counts informational) | read |
| `create_article` | Create a new article in a section | write |
| `update_article` | Update article metadata (draft, promoted, labels as `label_names`, content tags as `content_tag_ids`, visibility as `permission_group_id` / `user_segment_id`, `section_id`, sort position) | write |
| `reorder_article` | Move an article within its section (top/bottom/before/after), breaking position ties deterministically | write |
| `archive_article` | Archive (soft-delete) an article; recoverable only via the Guide admin UI | write |
| `create_article_translation` | Create a translation for an article | write |
| `update_article_translation` | Update an article's translation (full body) | write |
| `set_section_translation` | Create or publish a section's translation in one locale (creates when absent, updates otherwise; only the fields passed are written) | write |
| `set_category_translation` | Create or publish a category's translation in one locale (creates when absent, updates otherwise; only the fields passed are written) | write |
| `update_article_section` | Replace a single section of an article: its content, its heading text (level and `id` kept), or both | write |
| `create_content_tag` | Create a new Guide content tag | write |
| `create_article_attachment` | Upload a file to a Help Center article (returns the created attachment) | write |

</details>

<details>
<summary><strong>Users & Organizations</strong></summary>

| Tool | Description | Mode |
|------|-------------|------|
| `get_current_user` | Get the authenticated user (verify identity) | read |
| `search_users` | Search users by name, email, or query syntax | read |
| `get_user` | Retrieve a user by ID | read |
| `get_organization` | Retrieve an organization by ID | read |
| `list_organizations` | List all organizations with pagination | read |

</details>

<details>
<summary><strong>Requests</strong> (end-user surface, opt-in)</summary>

The customer-facing half of the server: submitting and following one's *own*
tickets, through the API path Zendesk reserves for requesters. Exposed only
when asked for, by name (`--namespace requests`) or with `--namespace all` — see
[End-user mode](../README.md#end-user-mode) for why, and for what a customer
deliberately cannot do.

| Tool | Description | Mode |
|------|-------------|------|
| `list_request_forms` | List the kinds of request a customer can submit (the Help Center's forms), with each one's customer-facing name and whether it is the account default | read |
| `get_request_form` | Read what one form asks for: its fields in portal order, which are required, the exact values dropdowns accept, and any conditional rules — joins the form definition with the field definitions | read |
| `list_requests` | List the caller's own requests with status and solvability; pass `query` to search them instead of listing all | read |
| `get_request` | Read one of the caller's own requests, optionally with the full public conversation, each reply attributed and support agents marked | read |
| `create_request` | Submit a new request on a chosen form, with attachments; refuses an unknown form id, a missing portal-required field or an answer the form does not offer rather than letting Zendesk substitute, accept or drop it silently | write |
| `add_request_comment` | Reply on the caller's own request, optionally with attachments; reports the resulting status, since replying to a solved request reopens it | write |
| `mark_request_solved` | Close the caller's own request, refusing when Zendesk would accept the update and change nothing (it only allows it once an agent is assigned) | write |

</details>

<details>
<summary><strong>Search</strong></summary>

| Tool | Description | Mode |
|------|-------------|------|
| `search` | Unified search across tickets, users, and organizations; 25 per page by default, ticket descriptions as excerpts; `group:me` handled as in `search_tickets` | read |

</details>

<details>
<summary><strong>Connector preferences</strong> (this server, not Zendesk)</summary>

Per-user settings of this MCP server, stored by the server and never written to
Zendesk. In `namespace` mode they sit behind the `connector_preferences` proxy,
deliberately not `zendesk_`-prefixed. `--read-only` keeps them: it means "no
Zendesk writes", and this namespace writes none.

| Tool | Description | Mode |
|------|-------------|------|
| `configure_sla_alerts` | Read the SLA alert thresholds in force for you and where each comes from, or set your own per metric family (reply, wait) or reset them; turned off server-wide by `SLA_USER_PREFERENCES=off` | local write |

</details>

<details>
<summary><strong>Admin back-office</strong> (<code>/mcp/admin</code> only, HTTP, Zendesk admins)</summary>

Served only on the [`/mcp/admin`](customizations.md) endpoint, never on `/mcp`
and never over stdio, whatever `--mode`, `--namespace` or `--tool` say. It
writes this server's own store, never Zendesk, but changes what every user
receives: `--read-only`, and a sign-in without the `write` scope, leave it out.

| Tool | Description | Mode |
|------|-------------|------|
| `manage_customizations` | List, read, set or delete the instructions, prompts and skills every `/mcp` session receives, and read the built-in context (instructions, Help Center topology) not to repeat; the caller's Zendesk role is checked on every call | write |

</details>

---

← Back to the [README](../README.md).
