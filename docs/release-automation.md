# Release automation

This document describes how dependency updates and releases are automated in this repository.

## Flow overview

```text
Renovate detects an update
        │
        ▼
Opens a PR against main (conventionalcommits-style title)
        │
        ▼
CI / build-and-test (vitest + tsc + biome)
        │
        ▼ green
Auto-merge (if the PR is eligible) or manual review
        │
        ▼
Merge queue: required checks rerun on the PR merged into the latest main
        │
        ▼ green
Squash & merge → commit on main using the PR title
        │
        ▼
.github/workflows/release.yml (push:main)
        │
        ▼
semantic-release scans commits since the last release
        │
        ├─ commit `fix(security): …`   → patch release published on npm + GitHub
        ├─ commit `fix: …`              → patch release
        ├─ commit `feat: …`             → minor release
        ├─ commit `BREAKING CHANGE`     → major release
        ├─ commit `chore(deps): …`      → ignored (no release)…
        └─ …unless HEAD fixes an advisory in a bundled package → patch release
        │
        ▼ (when a release was cut)
Mirror the release into the official MCP registry
```

The commit-type → release-level mapping lives in `.releaserc.json` (preset `conventionalcommits`).

**Security releases for bundled packages.** `dist/` inlines every dependency, so a fix in one
reaches users only through a release. Weekly batches and lockfile maintenance are `chore`
commits and release nothing on their own. `scripts/security-release-analyzer.js` closes the gap:
it runs `pnpm audit` on the last release's lockfile and on HEAD's, keeps only advisories against
a package listed in `dist/sbom.cdx.json` (what the build bundled), and asks for a patch release
when HEAD no longer carries one of them. The fixed advisories get a **Security** section in the
release notes. A fixed advisory in a dev tool releases nothing, and an audit that cannot run
(registry outage) logs a warning and leaves the decision to the commits.

## MCP registry publishing

After semantic-release runs, `release.yml` calls `mcp-registry.yml`, which lists the
release in the [official MCP registry](https://registry.modelcontextprotocol.io) under the
name `io.github.fruggr/zendesk-mcp-server`, so registry-driven MCP clients pick up
each new version automatically.

- **Gating.** semantic-release tags the release commit only when it cuts a
  release, so the registry and image jobs run **only** when a stable
  `vX.Y.Z` tag points at `HEAD` after it; `chore:` / `docs:` pushes (no release)
  never touch the registry. Not a `package.json` diff: retrying a release whose
  tag was deleted after a partial failure starts with `package.json` already
  bumped.
- **Push retries.** semantic-release runs with
  [`scripts/git-retry/git`](../scripts/git-retry/git) ahead of git on `PATH`: a
  failed `git push` (release commit, tags, note) is retried up to three times,
  since a transient GitHub refusal there would otherwise leave the tag pushed
  and nothing published, with no automatic way back.
- **Manifest.** `server.json` is **version-controlled** at the repo root
  (committed and reviewable). [`scripts/build-server-json.mjs`](../scripts/build-server-json.mjs)
  *seeds* it from everything that already lives in `package.json` (name from
  `mcpName`, npm identifier, version, repository, homepage) plus the
  registry/launch specifics (schema, transport, subdomain argument, env);
  regenerate the committed file with `pnpm build:server-json` whenever that
  metadata changes. A unit test asserts the committed file equals what the
  generator would seed, so it cannot drift from `package.json`.
- **Version sync.** At release, semantic-release does **not** regenerate the
  manifest; a `@semantic-release/exec` `prepareCmd` runs
  [`scripts/sync-server-json-version.mjs`](../scripts/sync-server-json-version.mjs)
  to update **only** the `version` fields to `${nextRelease.version}`, and
  `@semantic-release/git` commits `server.json` alongside `CHANGELOG.md` and
  `package.json`. The release commit therefore carries a clean one-line version
  diff, and `package.json` / `server.json` versions can never diverge. The
  MCP-registry job reads that file from the release tag;
  there is no generate-from-scratch step in the release job. The same
  `prepareCmd` then runs `pnpm build` again: `dist/sbom.cdx.json` names the
  package version, and `@semantic-release/npm` publishes `dist/` without
  rebuilding it, so the build from before the bump would ship the previous
  version.
- **Ownership.** The registry proves npm ownership via the `mcpName` field in
  `package.json` (which the generator uses as the `server.json` `name`).
- **Auth.** `mcp-publisher login github-oidc` reuses the workflow's
  `id-token: write` GitHub OIDC token, the same permission npm Trusted
  Publishing already relies on. No new secret, and the `io.github.fruggr/*`
  namespace is authorized because the workflow runs in the `fruggr` org's repo.
- **Resilience.** npm accepts a publish before it serves the version, and the
  registry refuses a version npm does not serve. The job waits up to 20 minutes
  for npm, then publishes with a few retries.
- **Catching up.** Listing failed? Use "Re-run failed jobs" on the Release run.
  For an older version, run the **MCP registry** workflow by hand on `main` with
  the version number. A version already listed is left alone. Do not re-run the
  release job for this: it starts from the pushed commit, which carries no tag, so
  it would skip the listing.

## Release notes content

semantic-release generates the notes from **every** commit between the previous
tag and the release commit, including the non-triggering ones (`chore`, `ci`,
`build`, `test`, `refactor`, `docs`, `style`). The `conventionalcommits` preset
hides those types in its default type list (`effect: 'hidden'`), so they never
surfaced in any changelog even though they belong to a release range. The
`presetConfig.types` array in `.releaserc.json` replaces that list wholesale, and
an entry without an `effect` defaults to visible. That is why the types are
listed there with a `section` and nothing else.

To keep them visible without drowning the consumer-facing notes (especially the
Renovate `chore(deps)` churn), the `release-notes-generator` step is replaced by a
thin local wrapper, [`scripts/release-notes-collapsed.js`](../scripts/release-notes-collapsed.js).
It calls the official generator, then post-processes the markdown:

- The public sections (Features, Bug Fixes, Performance Improvements, Reverts,
  `⚠ BREAKING CHANGES`) stay at the top.
- The internal sections, meaning the non-triggering types above, are grouped into
  a single collapsed `<details>` block placed underneath.

No Handlebars template is reimplemented: the wrapper only reorganizes rendered
markdown, so it is insensitive to *how* the preset renders. It does not, however,
shield the pipeline from the preset ↔ writer coupling below. The collapsed section
titles and the `<summary>` label are configurable via the `collapsedSections` /
`collapsedSummary` plugin options in `.releaserc.json`. The wrapper requires
`@semantic-release/release-notes-generator` as an explicit devDependency (kept on
the same major as the one `semantic-release` bundles).

### Preset / writer version coupling

`conventional-changelog-conventionalcommits` v10 replaced Handlebars template
strings with render functions. Only `conventional-changelog-writer@9` understands
that shape, while `@semantic-release/release-notes-generator@14` (latest) still
declares `conventional-changelog-writer@^8`. Paired as published, writer 8 finds no
`mainTemplate` and renders **only the version header**: a release would still be
cut, with an empty CHANGELOG and GitHub Release. Upstream issue:
[semantic-release/release-notes-generator#992](https://github.com/semantic-release/release-notes-generator/issues/992).

`pnpm-workspace.yaml` therefore overrides the writer to `^9.2.0`. The override is
unscoped because `@semantic-release/commit-analyzer` declares the writer but never
imports it (it reads only the preset's `parserOpts`; release levels come from its
own default release rules), so forcing the writer cannot affect version detection,
only rendering. Verified on real repository history: the generated notes are
byte-identical to the pre-upgrade output.

**Removal condition:** drop the override once `release-notes-generator` publishes a
version depending on `conventional-changelog-writer@^9`. The canary assertions in
`tests/unit/release-notes-preset-render.test.ts` are what detects a broken pairing,
in either direction.

Until then the entry stays where it is. Renovate does track it — it reads
`pnpm-workspace.yaml` and lists the overrides on the Dependency Dashboard —
but a writer release inside `^9.2.0` produces no PR (see the overrides row in the
auto-merge policy below); the resolved version moves with `lockFileMaintenance`
instead, and the canary gates that merge like any other.

## Auto-merge policy

Two things decide what happens to an update: **which dependency it touches**, and whether it is
a security fix. The semver level only refines those two. Everything auto-merged that is not a
security fix arrives in the weekly batch, except `pnpm` and the container base image, which get
their own PR.

| Update kind                                                         | Vulnerability (security) | Non-vulnerability                |
| ------------------------------------------------------------------- | ------------------------ | -------------------------------- |
| **patch**, any `package.json` dependency                            | auto-merge, own PR       | auto-merge, weekly batch\*\*\*\* |
| **minor** on `@modelcontextprotocol/*` or `zod`                     | manual review            | **manual review**, never batched\*\*\*\* |
| **minor**, any other `package.json` dependency                      | manual review\*          | auto-merge, weekly batch         |
| **major**, any dependency                                           | manual review\*\*         | dashboard approval               |
| **patch / minor** on `pnpm` (`packageManager`)                      | auto-merge               | auto-merge, own PR               |
| **patch / minor** on a `pnpm-workspace.yaml` `overrides` entry       | never proposed\*\*\*     | never proposed\*\*\*            |
| `lockFileMaintenance` (Tuesday and Friday before 8am, Europe/Paris) | auto-merge               | auto-merge                       |
| GitHub Actions (`uses: org/action@…`)                               | manual review            | manual review                    |
| Container base image (`Dockerfile` `FROM`), non-major               | not raised\*\*\*\*\*     | auto-merge, own PR, any day      |

\* Vulnerability-minor updates carry the `fix(security):` prefix, so merging them publishes a release. We keep them under manual review to allow an impact assessment first.

\*\* A major carrying an advisory does **not** wait on the dashboard: the `vulnerabilityAlerts` defaults force `dependencyDashboardApproval: false`, which beats the `matchUpdateTypes: ["major"]` rule. The PR is opened, labelled `needs-review`, and merged by hand.

\*\*\* Both columns read that way for the same reason: the overrides are caret ranges. Pin one to an exact version and it behaves like any other dependency. See **The overrides** below.

\*\*\*\* The `@modelcontextprotocol/*` packages travel as one `mcp sdk` group, never split: they release in lockstep over one shared `@modelcontextprotocol/core`, and a split bump would leave two copies of it in the lockfile.

\*\*\*\*\* Renovate's advisory sources (GitHub alerts and OSV) do not cover container images, so a base-image CVE fix arrives as an ordinary digest rebuild, with no `fix(security):` prefix and no release; `release.yml` republishes the image instead.

**The weekly batch.** Everything auto-merged and non-security is grouped into one PR,
`chore(deps): update dependencies`, opened Monday before 8am (Europe/Paris). One group, because
`dist/` inlines every package and they are all devDependencies: no dependency type is left to
split production from tooling. Monday and not the `lockFileMaintenance` window (Tuesday and Friday),
because both rewrite `pnpm-lock.yaml` and overlapping windows cost a rebase cascade. A member
that has not yet cleared the 3-day `minimumReleaseAge` is left out of the batch and joins the
next one. The cost of batching is that one member breaking CI holds the whole batch open — the
way out is in [Pause or disable](#pause-or-disable).

**The exception list.** The `@modelcontextprotocol/*` SDK packages and `zod` define the JSON Schema
(2020-12) this server exposes to agents, so a minor on either can move the tool surface itself.
Those minors are read by hand. Everything else is a leaf behind our own code, whose rendering output
is pinned by the unit tests over the HTML/Markdown conversion and by the committed inline
snapshots over the formatters. Why the criterion is the dependency and not the semver level,
and what the trade-offs are:
[`docs/decisions/dependency-automerge.md`](decisions/dependency-automerge.md).

**The overrides.** The `overrides` block in `pnpm-workspace.yaml` deliberately has no
`packageRule` of its own. Renovate parses the file and gives those entries the depType
`pnpm-workspace.overrides`, but the entries are caret ranges and the repository-wide
`rangeStrategy` is `replace` — "replace the range with a newer one if the new version falls
outside it, and update nothing otherwise" — so an in-range release never opens a PR. Only a
major does, and it lands on the dashboard under the **major** row above. That is the intent,
not a gap: an override is a *floor*, and the floor is meant to stay put until a removal
condition retires it or a new advisory raises it. The version actually resolved behind the
floor still moves, through `lockFileMaintenance`.

An advisory against one of those entries gets no PR either, for a second and independent
reason. Renovate reads a dependency's version as `lockedVersion ?? currentVersion ??
currentValue` and skips the vulnerability lookup when the result is not a concrete version
(`lib/workers/repository/process/vulnerabilities.ts`). An override entry never has a locked
version: the pnpm lockfile lookup is keyed on the importer's `dependencies` /
`devDependencies` / `optionalDependencies` sections, and `pnpm-workspace.overrides` is none
of them. What is left is the caret range, which is not a version, so the entry is skipped.
That is the same remediation path `renovate.json` already describes under
`vulnerabilityAlerts` — `lockFileMaintenance`, or raising the floor by hand. Pin an override
to an exact version and both paths come back, the ordinary one and the security one.

**The lockfile must stay regenerable.** `lockFileMaintenance` deletes `pnpm-lock.yaml` and
resolves from scratch, so anything that makes that resolution fail stops every transitive fix, and
nothing shows it: Renovate opened no PR and reported no error on the dashboard. It happened from
late October to December 2026: a `patchedDependencies` entry pinned to one version sat beside a
caret range in `package.json`, and the next release of that package turned a fresh resolution into
`ERR_PNPM_UNUSED_PATCH`. Give a patched package an exact version in `package.json`. The
**Lockfile refresh** workflow runs the same resolution before each maintenance window, and on PRs
that touch its inputs, and opens an issue when the scheduled run fails.

**Security updates are never batched.** `vulnerabilityAlerts` pins `groupName` to `null` on
purpose: a security update swept into a batch would inherit its `chore(deps)` title and stop
publishing a release. It fails silently, hence the explicit pin on top of Renovate's own
default of keeping alerted packages out of groups.

**They do wait out the 3-day delay, and that takes one line.** Renovate's docs say security
updates bypass `minimumReleaseAge`; that bypass is a *default value* of the `vulnerabilityAlerts`
block, not fixed behaviour, so setting `minimumReleaseAge` inside that block restores the gate.
What you see during the wait: the PR is opened immediately (so a CVE is never hidden), carries a
pending `renovate/stability-days` check, and its CI is **red** — pnpm refuses to resolve a version
younger than the delay, so the lockfile cannot be updated yet. Both clear once the fix ages out,
and the patch case then auto-merges on its own. Why it is layered this way, and why the status
check is not simply made required:
[`docs/decisions/dependency-automerge.md`](decisions/dependency-automerge.md#3-what-protects-the-repo-and-what-does-not).

**The container base image says what it is.** Both `FROM` lines track one Docker Hardened
Images tag, and the tag names the full versions, `<node x.y.z>-alpine3.<y>[-dev]`: Renovate's
versioning reads the Node version as major.minor.patch and the Alpine release as a fourth part,
and its `versionCompatibility` treats only `-dev` as a compatibility marker (overriding
`config:recommended`'s Node preset, which would cut the tag at its first dash and leave
Renovate proposing digests only), so a digest update re-resolves the *same* tag, a tag
update never leaves Node's major line without dashboard approval, and the build stage never
swaps to the runtime image. The README badge carries the same tag and moves in the same PR.
Only the runtime `FROM` is pinned by digest: the `-dev` build stage, never shipped, takes the
newest rebuild of its tag at each build, so DHI's near-daily `-dev` rebuilds open no PR.
When a PR moves the runtime `FROM` line, `.github/workflows/base-image.yml` runs the official
[`docker/scout-action`](https://github.com/docker/scout-action) `compare` between the new base
and the base branch's, and Scout comments on the PR the packages that changed (Node included) and
the CVEs fixed or introduced. A digest rebuild of the same tag is titled with the tag and both
digests, e.g. `chore(docker): rebuild node.js 24.22.2-alpine3.24 (8c18e7e to 1a2b3c4)`. The base
has no age gate: dhi.io serves no release timestamp, and Renovate's default `timestamp-required`
would hold every tag update forever.

**Dashboard approval** means: no PR is opened automatically. The update appears in the Renovate-managed "Dependency Dashboard" issue with a checkbox. Ticking the checkbox triggers PR creation. This is intentional for majors, which usually require reading the upstream CHANGELOG and following a migration procedure.

Concrete examples:

- Patch vulnerability in `open` (bundled) → PR `fix(security): update open to X`, on its own, immediately → red and pending until the fix is 3 days old → auto-merge → patch release published.
- Minor vulnerability in `open` (bundled) → same PR and same wait → **manual review** → patch release published on merge.
- Major vulnerability in `open` (bundled) → PR opened too, labelled `needs-review` (the dashboard gate does not apply to advisories) → **manual review**.
- Non-vuln patch update of `open` (bundled) → joins `chore(deps): update dependencies` on Monday → auto-merge → no release on merge.
- Minor update of `parse5` (bundled) → same batch → auto-merge → no release.
- Minor update of `zod` → PR `chore(deps): update dependency zod to X`, on its own, as soon as it clears the age gate → **manual review** → no release on merge.
- Patch update of `zod` → joins the weekly batch like any other patch.
- Minor update of `vitest` (tooling) → joins the same `chore(deps): update dependencies` batch → auto-merge → no release.
- Major update of `vitest` (tooling) → entry in the dashboard, manual approval required.
- Patch or minor bump of `pnpm` (via `packageManager` field) → PR `chore(deps): update pnpm to X`, on its own → auto-merge → no release. The corepack hash in `packageManager` is updated automatically by Renovate when the format is `pnpm@VERSION+sha512.HASH`. Since pnpm 12 records itself in `pnpm-lock.yaml` under `packageManagerDependencies`, such a PR also has to refresh the lockfile, or CI fails at `pnpm install --frozen-lockfile` with `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE`. Whether Renovate does that for a bare `packageManager` bump is unverified, and it fails closed either way: the PR goes red at install and auto-merge cannot fire, the same shape as a security PR waiting out the age gate.
- Container base image (DHI Node/Alpine): a Node minor or patch, an Alpine 3.x release or a digest rebuild of the runtime tag → one `chore(docker)` PR moving the `FROM` lines and the README badge as needed, at any time, no age gate → the **Base image** workflow posts a Docker Scout comparison of the runtime base (packages, Node included, and CVEs before/after; advisory, not a required check, so auto-merge does not wait for it) → auto-merge → no release; `release.yml` republishes the latest release on the new base. A Node major goes to the dashboard like any major.
- GitHub Action digest bump → PR `chore(deps): update actions/X` → manual review → no release.
- Non-vuln patch of `qs` behind the `^6.15.3` override → **no PR**; the range still holds, so the resolved version moves with the next lockfile maintenance run.
- Advisory against `qs` behind that same override → **no PR either**; a caret range is not a version, so the entry is skipped. Remediation is the next lockfile maintenance run, or raising the floor by hand.
- Major of `qs` (out of the override range) → entry in the dashboard, manual approval required.
- Lockfile maintenance, Tuesday and Friday before 8am (Europe/Paris) → PR `chore(deps): lock file maintenance` → auto-merge → no release, unless it fixes an advisory in a bundled package (then a patch release with a **Security** section). Picks up transitive updates whose parent ranges already allow the new version (e.g. a `^3.0.1`-ranged transitive moving from 3.1.0 to 3.1.2).

## Admin prerequisites (out-of-PR settings)

These cannot be versioned; a repository (or org) admin must apply them **once**:

1. **Install the Renovate GitHub App** on the repository via https://github.com/apps/renovate. No secret to create.
2. **Settings → General → Pull Requests**:
   - Allow auto-merge ✓
   - Allow squash merging ✓
   - Default to PR title for squash merges ✓ (**critical**: without this, the `fix(security):` prefix is not carried into the squash commit on `main`, and no release is published)
3. **Settings → Rules → Rulesets**: one ruleset on `main` carrying every rule.
   Re-creating the ruleset means re-creating every rule below:
   - Require a pull request before merging, squash the only allowed method,
     zero required approvals, conversation resolution required (an unresolved
     CodeRabbit thread then blocks the merge).
   - Required status checks `build-and-test`, `smoke-node-floor`,
     `Changed lines`, `Bundle ceiling` and `CodeRabbit` (expected source: the
     CodeRabbit app), with "require branches to be up to date" **off**.
     Without the status-check rule, `platformAutomerge` would merge the PR
     before CI finishes, or before CodeRabbit has posted its review. A
     path-filtered job (`image`, `compare`) is never required: it does not run
     on most PRs, so the merge would wait on it forever.
   - Require merge queue, merge method squash. The queue replaces the
     up-to-date policy: it builds each PR merged into the current `main` (plus
     the PRs queued ahead) and reruns the required checks on that commit, so a
     PR behind `main` never merges on stale checks and nobody has to click
     "Update branch". Every required check must therefore answer the
     `merge_group` event, or the queue waits on it until the 60-minute check
     timeout and drops the PR: `ci.yml`, `mutation.yml` and
     `bundle-ceiling-guard.yml` do, and CodeRabbit posts a passing check on the
     queue commit without reviewing it again. Gitar is not required: nothing
     shows it reports on a queue commit.
   - Require code scanning results: tool CodeQL, alerts "Errors", security
     alerts "High or higher". This replaces a required `CodeQL` status check,
     which stalls the queue: code scanning never posts that check on a
     merge-queue commit, even though `codeql.yml` runs there
     ([GitHub codeql-action#1537](https://github.com/github/codeql-action/issues/1537)).
     The rule gates the PR only: GitHub does not apply code scanning merge
     protection to merge-queue groups
     ([docs](https://docs.github.com/en/code-security/concepts/code-scanning/merge-protection)).
     The queue commit is still analysed, but an alert found only there, from
     the combination with a PR queued ahead, does not block the merge; it
     shows up on `main` afterwards.
   - Require secret scanning alert resolution. It blocks every merge while
     secret scanning is off on the repository (point 6).
   - Restrict deletions, and block force pushes.
   - Bypass list: the `fruggr-release-bot` App (point 4), bypass mode "always".
     Not "pull request" — that mode would still force the release commit
     through a PR, which is the thing being avoided.
   - Two constraints explain that shape. A bypass actor skips the rules of the
     ruleset it is listed on and nothing else, so splitting the rules over two
     rulesets means maintaining two bypass entries. And the rules cannot live in
     a classic branch protection rule, which has no bypass list at all: the
     `chore(release)` commit `semantic-release` pushes to `main` gets refused
     with `GH006`, by the pull-request rule, the merge-queue rule and the status
     checks, since `build-and-test` and `Changed lines` only run on
     `pull_request` and `merge_group`, and no check can report on a commit the
     remote just refused. Neither rulesets nor classic protection honour
     `[skip ci]`; only a bypass actor gets through.
4. **A dedicated GitHub App, `fruggr-release-bot`**, on that bypass list:
   - Repository permissions: Contents write for the push, the tag and the
     release; Issues and Pull requests write for the comments
     `@semantic-release/github` posts. No webhook, installed on this repo only.
   - The private key goes in `RELEASE_APP_PRIVATE_KEY`, a secret of a **`release`
     environment** whose deployment branch policy admits `main` only, never a
     repository secret. `release.yml` names that environment and exchanges the
     key for a one-hour installation token through
     `actions/create-github-app-token` (revoked in post-job). The boundary is the
     point: repository secrets are readable by a workflow run on any branch, and
     the App bypasses every rule in the ruleset, so a branch that could read the
     key could push anything to `main` unchecked.
   - The App's Client ID goes in the repository variable
     `RELEASE_APP_CLIENT_ID`. It is public (`GET /apps/{slug}` serves it to
     anyone), so it is a variable, not a secret. Use it with the action's
     `client-id` input; `app-id` still works but is deprecated.
   - The ruleset grants no bypass to admins, so there is no manual fallback:
     a maintainer with a PAT gets the same `GH006` as `GITHUB_TOKEN`. Recovering
     a stuck release means fixing the App path, or temporarily adding a bypass
     actor. If required signed commits are ever enabled, remember that
     `semantic-release` pushes through the git CLI and signs nothing, so that
     rule has to sit in the bypassed ruleset too.
5. **Settings → Code security → Dependabot security updates**: OFF. Renovate takes over via `vulnerabilityAlerts` (GHSA) + `osvVulnerabilityAlerts` (Google OSV), and we avoid duplicate PRs.
6. **Settings → Advanced Security → Secret Protection**: on, with push
   protection on. Generic patterns and AI-detected secrets stay off: the
   secret scanning rule above counts generic alerts too, and test fixtures
   with fake tokens would then block merges.

## Pause or disable

- **Pause Renovate on this repo**: add `"enabled": false` at the root of `renovate.json` and commit, or tick "rate limited" in the Dependency Dashboard.
- **Disable auto-merge globally**: replace `"platformAutomerge": true` with `false` in `renovate.json`. PRs keep being opened, but must be merged manually.
- **Disable auto-merge for one category**: remove `"automerge": true` from the relevant `packageRules` entry.
- **Unblock a stuck batch**: one member breaking CI holds the whole batch. Either fix it (that is the point of the gate), or take the culprit out of the batch — `"enabled": false` or a narrowing `allowedVersions` on it, in a `packageRules` entry placed *after* the batch rule — and let the rest through. Dropping `groupName` from the batch rule altogether reverts that side to one PR per update.

## Future broadening

Once test coverage is deemed sufficient to automate more widely:

- Auto-merge GitHub Actions patches: replace the current `github-actions` rule with one matching `matchUpdateTypes: ["patch"]` and `automerge: true`.

Keep majors at `dependencyDashboardApproval: true`: they almost always require reading the upstream CHANGELOG.
