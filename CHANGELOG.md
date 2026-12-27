## [3.16.3](https://github.com/fruggr/zendesk-mcp-server/compare/v3.16.2...v3.16.3) (2026-12-27)

### Bug Fixes

* **help-center:** list articles sorted by title without having to name a locale ([#510](https://github.com/fruggr/zendesk-mcp-server/issues/510)) ([43ca8f9](https://github.com/fruggr/zendesk-mcp-server/commit/43ca8f929a2d6a0a6298be1c42e0831aa38caaed)), closes [#508](https://github.com/fruggr/zendesk-mcp-server/issues/508), references [#508](https://github.com/fruggr/zendesk-mcp-server/issues/508)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Continuous Integration

* warn again when a PR redoes work that already shipped ([#509](https://github.com/fruggr/zendesk-mcp-server/issues/509)) ([5a43b10](https://github.com/fruggr/zendesk-mcp-server/commit/5a43b100550c3c5be9a26bad63f606e08007e6f9))
</details>

## [3.16.2](https://github.com/fruggr/zendesk-mcp-server/compare/v3.16.1...v3.16.2) (2026-12-26)

### Bug Fixes

* **security:** remove nine known vulnerabilities from the published package ([#507](https://github.com/fruggr/zendesk-mcp-server/issues/507)) ([2fdbde9](https://github.com/fruggr/zendesk-mcp-server/commit/2fdbde9d0bc50db91a4ced2dbee516f02e256e1a)), closes [#506](https://github.com/fruggr/zendesk-mcp-server/issues/506)

## [3.16.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.16.0...v3.16.1) (2026-12-26)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* **agents:** say how a PR reaches main through the merge queue ([#502](https://github.com/fruggr/zendesk-mcp-server/issues/502)) ([789920d](https://github.com/fruggr/zendesk-mcp-server/commit/789920dca0fb6321cd2be9b9b1af85101728b580)), references [#499](https://github.com/fruggr/zendesk-mcp-server/issues/499)

### Chores

* **deps:** update dependency @biomejs/biome to v2.6.12 ([#504](https://github.com/fruggr/zendesk-mcp-server/issues/504)) ([1fecc5d](https://github.com/fruggr/zendesk-mcp-server/commit/1fecc5da51f235c075e471377fcdad48e2bdaf85))
* **deps:** update mcp sdk ([#494](https://github.com/fruggr/zendesk-mcp-server/issues/494)) ([a54f3d3](https://github.com/fruggr/zendesk-mcp-server/commit/a54f3d3339007aef125b42e6c01914df420e1ce9))
* **deps:** update pnpm to v12.30.1 ([#503](https://github.com/fruggr/zendesk-mcp-server/issues/503)) ([fe3926f](https://github.com/fruggr/zendesk-mcp-server/commit/fe3926fed763f38760cea9ab2124bfd72514de04))

### Build System

* **deps:** unblock lockfile maintenance and drop the Stryker patch ([#505](https://github.com/fruggr/zendesk-mcp-server/issues/505)) ([7446da6](https://github.com/fruggr/zendesk-mcp-server/commit/7446da63ab8d2d17533e769c09cb119c53258630)), references [/#region](https://github.com/issues/region)
* **typecheck:** drop the PRoot shim and run tsc directly on TypeScript 7.1.2 ([#500](https://github.com/fruggr/zendesk-mcp-server/issues/500)) ([9cfe49b](https://github.com/fruggr/zendesk-mcp-server/commit/9cfe49b2c819e7e1529b710887a44b21d6ef2725)), references [microsoft/typescript-go#4718](https://github.com/microsoft/typescript-go/issues/4718) [stryker-js#6110](https://github.com/stryker-js/issues/6110)
</details>

### Security

* **@hono/node-server:** @hono/node-server: `serveStatic` decodes the request path a second time, leading to bypass of middleware on static paths ([GHSA-rmxm-3fg6-px4f](https://github.com/advisories/GHSA-rmxm-3fg6-px4f), moderate)
* **@hono/node-server:** @hono/node-server: Backslash in the request path is parsed as a path separator, bypassing path-based access control at a reverse proxy ([GHSA-jpvv-r467-5p4w](https://github.com/advisories/GHSA-jpvv-r467-5p4w), moderate)
* **hono:** Hono: `mount()` and `app.mount()` can forward a path that bypasses middleware scoped inside the mount prefix ([GHSA-4m76-xfj5-7975](https://github.com/advisories/GHSA-4m76-xfj5-7975), moderate)
* **hono:** Hono: RegExpRouter skips wildcard middleware for some route sets and for paths with an encoded line terminator ([GHSA-h7mg-cq63-vhpq](https://github.com/advisories/GHSA-h7mg-cq63-vhpq), moderate)
* **hono:** Hono: `csrf()` does not check requests sent by hyperlink auditing (`text/ping`) ([GHSA-46wx-v44x-9hh2](https://github.com/advisories/GHSA-46wx-v44x-9hh2), moderate)
* **hono:** Hono: `validator('form')` skips validation for `multipart/form-data` requests with extra parameters ([GHSA-4h7h-rv7c-7m2v](https://github.com/advisories/GHSA-4h7h-rv7c-7m2v), moderate)
* **hono:** Hono: `css` helper does not escape a closing tag split between the template and an interpolated value, allowing HTML injection ([GHSA-3gg2-335m-rxc6](https://github.com/advisories/GHSA-3gg2-335m-rxc6), low)
* **parse5:** parse5: denial of service through incorrect low-surrogate pairing ([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84), high)
* **koa:** Koa: Host header validation bypass can poison generated URLs ([GHSA-hmmp-q352-cg4j](https://github.com/advisories/GHSA-hmmp-q352-cg4j), low)
* **hono:** Hono: AWS Lambda adapters put the `Host` header into the request URL without a check, leading to path confusion behind an Application Load Balancer ([GHSA-fchq-xxfc-3c5m](https://github.com/advisories/GHSA-fchq-xxfc-3c5m), low)

## [3.16.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.15.0...v3.16.0) (2026-12-20)

### Features

* **help-center:** rename a section heading with update_article_section ([#499](https://github.com/fruggr/zendesk-mcp-server/issues/499)) ([8f960c9](https://github.com/fruggr/zendesk-mcp-server/commit/8f960c93f9df47d085fb5bc5861777112ce4cb5d)), closes [#493](https://github.com/fruggr/zendesk-mcp-server/issues/493), references [#beta](https://github.com/fruggr/zendesk-mcp-server/issues/beta)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#489](https://github.com/fruggr/zendesk-mcp-server/issues/489)) ([e25ccea](https://github.com/fruggr/zendesk-mcp-server/commit/e25cceafb4d6e8df9ec9b875bb240f18643e6266))
* **deps:** update dependencies ([#497](https://github.com/fruggr/zendesk-mcp-server/issues/497)) ([7f3c590](https://github.com/fruggr/zendesk-mcp-server/commit/7f3c590ece51108f8159603055104abf621c36dc))
* **deps:** update pnpm to v12.27.0 ([#490](https://github.com/fruggr/zendesk-mcp-server/issues/490)) ([1ca32e7](https://github.com/fruggr/zendesk-mcp-server/commit/1ca32e766c3406a64d2c25ba228664c9bcb52a96))
* **deps:** update pnpm to v12.28.0 ([#492](https://github.com/fruggr/zendesk-mcp-server/issues/492)) ([7ed45a5](https://github.com/fruggr/zendesk-mcp-server/commit/7ed45a505f196367ddca8cefa68ea597daacf65c))
* **deps:** update pnpm to v12.29.0 ([#496](https://github.com/fruggr/zendesk-mcp-server/issues/496)) ([f756b1d](https://github.com/fruggr/zendesk-mcp-server/commit/f756b1d5f6e0dcb74648421e2765abee5c5c72a3))
* **deps:** update pnpm to v12.30.0 ([#501](https://github.com/fruggr/zendesk-mcp-server/issues/501)) ([738213d](https://github.com/fruggr/zendesk-mcp-server/commit/738213d2d991d808a230ca8d48bdbce3226fdc7e))
* **docker:** rebuild node.js 24.24.0-alpine3.24 (5d0a6ab to 1103ff9) ([#498](https://github.com/fruggr/zendesk-mcp-server/issues/498)) ([50c6f07](https://github.com/fruggr/zendesk-mcp-server/commit/50c6f07ee12b8d5d42995ab776360db11f39066f))
* **docker:** update node.js to v24.24.0-alpine3.24 ([#495](https://github.com/fruggr/zendesk-mcp-server/issues/495)) ([34ed74b](https://github.com/fruggr/zendesk-mcp-server/commit/34ed74bb0984e1c271f821e5137d397931fe0224))
</details>

## [3.15.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.14.0...v3.15.0) (2026-12-06)

### Features

* **tickets:** link an incident to its problem ticket ([#488](https://github.com/fruggr/zendesk-mcp-server/issues/488)) ([3900872](https://github.com/fruggr/zendesk-mcp-server/commit/39008721cff9c42d0173feee194eeb4a0d4eb8ed)), closes [#486](https://github.com/fruggr/zendesk-mcp-server/issues/486), references [#417](https://github.com/fruggr/zendesk-mcp-server/issues/417) [#486](https://github.com/fruggr/zendesk-mcp-server/issues/486)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#482](https://github.com/fruggr/zendesk-mcp-server/issues/482)) ([3ea16da](https://github.com/fruggr/zendesk-mcp-server/commit/3ea16da293b36837e46acc596df0d3c3b1c9cb5b))
* **deps:** update pnpm to v12.24.0 ([#483](https://github.com/fruggr/zendesk-mcp-server/issues/483)) ([52aa75a](https://github.com/fruggr/zendesk-mcp-server/commit/52aa75a7ba353f42953ba008d024c37b0901f519))
* **deps:** update pnpm to v12.25.1 ([#485](https://github.com/fruggr/zendesk-mcp-server/issues/485)) ([91abf69](https://github.com/fruggr/zendesk-mcp-server/commit/91abf6977007ba1a48e9324b942b10ed6697e7ac))
* **deps:** update pnpm to v12.26.0 ([#487](https://github.com/fruggr/zendesk-mcp-server/issues/487)) ([143256d](https://github.com/fruggr/zendesk-mcp-server/commit/143256d2b01428b311a12268ae70efb4e0a7b759))
* **deps:** update sigstore/cosign-installer action to v4.1.4 ([#480](https://github.com/fruggr/zendesk-mcp-server/issues/480)) ([687dc0b](https://github.com/fruggr/zendesk-mcp-server/commit/687dc0bdd5f04de3fc190faafc10be2285a32539))
* **docker:** rebuild node.js 24.22.3-alpine3.24 (4544851 to 5f92d32) ([#481](https://github.com/fruggr/zendesk-mcp-server/issues/481)) ([4bfbcfc](https://github.com/fruggr/zendesk-mcp-server/commit/4bfbcfc960bfbf5928d844c2fa580e9a63b79526))
* **docker:** update node.js to v24.23.0-alpine3.24 ([#484](https://github.com/fruggr/zendesk-mcp-server/issues/484)) ([0c59195](https://github.com/fruggr/zendesk-mcp-server/commit/0c59195c5e2484c7a51484ad8f0209530c0fe290))
</details>

## [3.14.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.13.1...v3.14.0) (2026-11-26)

### Features

* **tickets:** mark add_public_comment as destructive ([#479](https://github.com/fruggr/zendesk-mcp-server/issues/479)) ([9f209e7](https://github.com/fruggr/zendesk-mcp-server/commit/9f209e7860e66d2e422b1ab8ffeea6c83735951c)), closes [#478](https://github.com/fruggr/zendesk-mcp-server/issues/478)

## [3.13.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.13.0...v3.13.1) (2026-11-25)

### Bug Fixes

* **help-center:** stop advising to omit user_segment_id on update ([#477](https://github.com/fruggr/zendesk-mcp-server/issues/477)) ([baeeb02](https://github.com/fruggr/zendesk-mcp-server/commit/baeeb02e92ccc098e3a27a00b1754b7d103796c3)), references [#475](https://github.com/fruggr/zendesk-mcp-server/issues/475)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update pnpm to v12.23.0 ([#476](https://github.com/fruggr/zendesk-mcp-server/issues/476)) ([c21afd8](https://github.com/fruggr/zendesk-mcp-server/commit/c21afd8cd37d6d0e5f70ab001983122d37d7fa4f))
</details>

## [3.13.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.12.0...v3.13.0) (2026-11-25)

### Features

* **tools:** leaner tool definitions, a third smaller tools/list ([#475](https://github.com/fruggr/zendesk-mcp-server/issues/475)) ([b8fe938](https://github.com/fruggr/zendesk-mcp-server/commit/b8fe9380e552c76da477a227fbdf55376a2b60da)), closes [#459](https://github.com/fruggr/zendesk-mcp-server/issues/459)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#473](https://github.com/fruggr/zendesk-mcp-server/issues/473)) ([669a7b7](https://github.com/fruggr/zendesk-mcp-server/commit/669a7b748e95341a587cd215ccf22ee6c3696ee3))
* **deps:** update dependencies (oidc-provider 9.15, Biome 2.6.8) ([#472](https://github.com/fruggr/zendesk-mcp-server/issues/472)) ([598dfbf](https://github.com/fruggr/zendesk-mcp-server/commit/598dfbfe68f967baeacd02941f8ededd7a3badf8)), references [#464](https://github.com/fruggr/zendesk-mcp-server/issues/464) [#464](https://github.com/fruggr/zendesk-mcp-server/issues/464) [#464](https://github.com/fruggr/zendesk-mcp-server/issues/464) [#464](https://github.com/fruggr/zendesk-mcp-server/issues/464)
* **deps:** update pnpm to v12.22.0 ([#474](https://github.com/fruggr/zendesk-mcp-server/issues/474)) ([9984e5b](https://github.com/fruggr/zendesk-mcp-server/commit/9984e5b21ea62f4e7968971c88a7481f1fc96776))
</details>

## [3.12.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.11.0...v3.12.0) (2026-11-20)

### Features

* **server:** expose the running version in instructions and /healthz ([#470](https://github.com/fruggr/zendesk-mcp-server/issues/470)) ([6be6e99](https://github.com/fruggr/zendesk-mcp-server/commit/6be6e99f2ccb25c14eeadb238b24f6a1a8af10d4)), closes [#469](https://github.com/fruggr/zendesk-mcp-server/issues/469)

## [3.11.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.10.2...v3.11.0) (2026-11-17)

### Features

* **tools:** optimise get_ticket_attachments (empty, bounded, ticket-checked selection; embedded images) ([#457](https://github.com/fruggr/zendesk-mcp-server/issues/457)) ([e957e60](https://github.com/fruggr/zendesk-mcp-server/commit/e957e60352585bad98553a947d2ee2460e65deff)), closes [#423](https://github.com/fruggr/zendesk-mcp-server/issues/423), references [#423](https://github.com/fruggr/zendesk-mcp-server/issues/423) [#T](https://github.com/fruggr/zendesk-mcp-server/issues/T) [#7576](https://github.com/fruggr/zendesk-mcp-server/issues/7576) [#7576](https://github.com/fruggr/zendesk-mcp-server/issues/7576)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **review:** scope probe reviews to safety, not polish ([#468](https://github.com/fruggr/zendesk-mcp-server/issues/468)) ([1cd8c12](https://github.com/fruggr/zendesk-mcp-server/commit/1cd8c12cf2d73e76ebf80725c4f40a13bc2213c2)), references [#457](https://github.com/fruggr/zendesk-mcp-server/issues/457) [#457](https://github.com/fruggr/zendesk-mcp-server/issues/457)
</details>

## [3.10.2](https://github.com/fruggr/zendesk-mcp-server/compare/v3.10.1...v3.10.2) (2026-11-17)

### Bug Fixes

* **auth:** stop parallel stdio sessions from signing each other out ([#466](https://github.com/fruggr/zendesk-mcp-server/issues/466)) ([0c414f1](https://github.com/fruggr/zendesk-mcp-server/commit/0c414f1f3425659e7909694edacb9d998c5e4dc6)), closes [#465](https://github.com/fruggr/zendesk-mcp-server/issues/465)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **claude:** tag OTLP telemetry with team and project resource attributes ([#458](https://github.com/fruggr/zendesk-mcp-server/issues/458)) ([9c60536](https://github.com/fruggr/zendesk-mcp-server/commit/9c60536103218ade9616922b49abbf0efb2dd2a5))
* **deps:** update pnpm to v12.18.0 ([#439](https://github.com/fruggr/zendesk-mcp-server/issues/439)) ([a353b5a](https://github.com/fruggr/zendesk-mcp-server/commit/a353b5a7b387562330785e74c3e337379d487d51))
* **deps:** update pnpm to v12.20.0 ([#463](https://github.com/fruggr/zendesk-mcp-server/issues/463)) ([adcf370](https://github.com/fruggr/zendesk-mcp-server/commit/adcf370a592c31f457282bd3e6be953b9c5482c4))
* **deps:** update pnpm to v12.21.0 ([#467](https://github.com/fruggr/zendesk-mcp-server/issues/467)) ([d2b1194](https://github.com/fruggr/zendesk-mcp-server/commit/d2b119412c1c5ca3161881792795f60ee0de2ef9))
* **deps:** update sigstore/cosign-installer action to v4.1.3 ([#438](https://github.com/fruggr/zendesk-mcp-server/issues/438)) ([e92b17e](https://github.com/fruggr/zendesk-mcp-server/commit/e92b17ea1dd3380344020170fad69c1047055af5))
* **docker:** update container base image ([#455](https://github.com/fruggr/zendesk-mcp-server/issues/455)) ([0d61cc4](https://github.com/fruggr/zendesk-mcp-server/commit/0d61cc4ea44212437e4529d8c9accb81ea1229d3))
* **docker:** update node.js to 0036f8a ([#454](https://github.com/fruggr/zendesk-mcp-server/issues/454)) ([98fda30](https://github.com/fruggr/zendesk-mcp-server/commit/98fda3094a2a27006206a57738dbaf4b367a0090))
* **docker:** update node.js to v24.22.3-alpine3.24 ([#456](https://github.com/fruggr/zendesk-mcp-server/issues/456)) ([d965ef3](https://github.com/fruggr/zendesk-mcp-server/commit/d965ef37ad6a971c91b963156d6d5f4f51e10515))

### Tests

* **mutation:** keep mutants per-test, and cap the static mutant count ([#460](https://github.com/fruggr/zendesk-mcp-server/issues/460)) ([211a0f1](https://github.com/fruggr/zendesk-mcp-server/commit/211a0f1779a38ff86852db5430abd6892dfebd97)), closes [#449](https://github.com/fruggr/zendesk-mcp-server/issues/449), references [#452](https://github.com/fruggr/zendesk-mcp-server/issues/452) [#447](https://github.com/fruggr/zendesk-mcp-server/issues/447)

### Continuous Integration

* **docker:** stop build-stage digest PRs and make base image bumps say what moved ([#453](https://github.com/fruggr/zendesk-mcp-server/issues/453)) ([80d1214](https://github.com/fruggr/zendesk-mcp-server/commit/80d1214d3f2e561db4f3cf037efdfba57d2b3568)), references [#436](https://github.com/fruggr/zendesk-mcp-server/issues/436) [#433](https://github.com/fruggr/zendesk-mcp-server/issues/433) [#434](https://github.com/fruggr/zendesk-mcp-server/issues/434) [#436](https://github.com/fruggr/zendesk-mcp-server/issues/436) [#437](https://github.com/fruggr/zendesk-mcp-server/issues/437) [#441](https://github.com/fruggr/zendesk-mcp-server/issues/441) [#454](https://github.com/fruggr/zendesk-mcp-server/issues/454)
* **mutation:** key the baseline on what the suite loads, not the lockfile ([#447](https://github.com/fruggr/zendesk-mcp-server/issues/447)) ([6fc033b](https://github.com/fruggr/zendesk-mcp-server/commit/6fc033bf9fefb349e3bce4d494ec9215cabc0703)), closes [#443](https://github.com/fruggr/zendesk-mcp-server/issues/443), references [#452](https://github.com/fruggr/zendesk-mcp-server/issues/452) [#448](https://github.com/fruggr/zendesk-mcp-server/issues/448)
* **mutation:** let the baseline resume across runs and alert when it fails ([#446](https://github.com/fruggr/zendesk-mcp-server/issues/446)) ([c6e80e1](https://github.com/fruggr/zendesk-mcp-server/commit/c6e80e181aa02c7e5d17121ab51e7a2c0ff590f7)), closes [#442](https://github.com/fruggr/zendesk-mcp-server/issues/442), references [#447](https://github.com/fruggr/zendesk-mcp-server/issues/447)
* **mutation:** split the baseline into parallel shards that each finish ([#452](https://github.com/fruggr/zendesk-mcp-server/issues/452)) ([694b1df](https://github.com/fruggr/zendesk-mcp-server/commit/694b1df88c50683cc20387ffb7c9eb168e49c616)), closes [#451](https://github.com/fruggr/zendesk-mcp-server/issues/451), references [#446](https://github.com/fruggr/zendesk-mcp-server/issues/446) [#448](https://github.com/fruggr/zendesk-mcp-server/issues/448) [#447](https://github.com/fruggr/zendesk-mcp-server/issues/447) [#449](https://github.com/fruggr/zendesk-mcp-server/issues/449)
</details>

## [3.10.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.10.0...v3.10.1) (2026-11-11)

### Performance Improvements

* **tickets:** read an organization moved with the requester from the update's audit ([#445](https://github.com/fruggr/zendesk-mcp-server/issues/445)) ([92316ff](https://github.com/fruggr/zendesk-mcp-server/commit/92316ff38634997c57e423865f8242bee00e1b02)), closes [#444](https://github.com/fruggr/zendesk-mcp-server/issues/444), references [#432](https://github.com/fruggr/zendesk-mcp-server/issues/432) [#432](https://github.com/fruggr/zendesk-mcp-server/issues/432) [#432](https://github.com/fruggr/zendesk-mcp-server/issues/432)

## [3.10.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.9.1...v3.10.0) (2026-11-11)

### Features

* **tickets:** set the requester and organization on create_ticket and update_ticket ([#432](https://github.com/fruggr/zendesk-mcp-server/issues/432)) ([4139a1a](https://github.com/fruggr/zendesk-mcp-server/commit/4139a1a721403db4c314231e1d6bdb539c47390d)), closes [#417](https://github.com/fruggr/zendesk-mcp-server/issues/417), references [#339](https://github.com/fruggr/zendesk-mcp-server/issues/339)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#440](https://github.com/fruggr/zendesk-mcp-server/issues/440)) ([fe18563](https://github.com/fruggr/zendesk-mcp-server/commit/fe18563722caabe93d1e1b62d53c97ebc1244435))
* **deps:** update pnpm to v12.17.0 ([#435](https://github.com/fruggr/zendesk-mcp-server/issues/435)) ([1558009](https://github.com/fruggr/zendesk-mcp-server/commit/15580096729babf4267b549e45d0873f47653d20))
* **docker:** update node.js to 0057d01 ([#436](https://github.com/fruggr/zendesk-mcp-server/issues/436)) ([52be042](https://github.com/fruggr/zendesk-mcp-server/commit/52be0429086a3a6e8258fe0b6a3d8f02d28c1598))
* **docker:** update node.js to 08323d6 ([#433](https://github.com/fruggr/zendesk-mcp-server/issues/433)) ([f9792a0](https://github.com/fruggr/zendesk-mcp-server/commit/f9792a0e55d3b31e0c0b3a7f4eee493e6b8e7cb0))
* **docker:** update node.js to 30a6476 ([#434](https://github.com/fruggr/zendesk-mcp-server/issues/434)) ([66a0047](https://github.com/fruggr/zendesk-mcp-server/commit/66a0047a198a4a7469e04a543a5d59183695a4ee))
* **docker:** update node.js to a731fd4 ([#441](https://github.com/fruggr/zendesk-mcp-server/issues/441)) ([3527ebd](https://github.com/fruggr/zendesk-mcp-server/commit/3527ebd74f2d7b5b114c522903ed897dc9dc8e7f))
* **docker:** update node.js to e640b13 ([#437](https://github.com/fruggr/zendesk-mcp-server/issues/437)) ([ef43317](https://github.com/fruggr/zendesk-mcp-server/commit/ef433176e8f42438819510fd565845280f0e321e))
</details>

## [3.9.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.9.0...v3.9.1) (2026-11-04)

### Bug Fixes

* **tools:** describe comment bodies as Markdown, not HTML ([#431](https://github.com/fruggr/zendesk-mcp-server/issues/431)) ([82e1c7d](https://github.com/fruggr/zendesk-mcp-server/commit/82e1c7d7bfe7e313ee1496a97f0d62f95be780c3)), closes [#418](https://github.com/fruggr/zendesk-mcp-server/issues/418)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Continuous Integration

* make the bundle ceiling guard a queue-ready required check ([#430](https://github.com/fruggr/zendesk-mcp-server/issues/430)) ([5890568](https://github.com/fruggr/zendesk-mcp-server/commit/5890568d520d6b96bd175a85d3420e7c6aa0df7f)), references [#429](https://github.com/fruggr/zendesk-mcp-server/issues/429) [#428](https://github.com/fruggr/zendesk-mcp-server/issues/428) [#429](https://github.com/fruggr/zendesk-mcp-server/issues/429)
</details>

## [3.9.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.8.0...v3.9.0) (2026-11-04)

### Features

* **config:** accept `all` in --namespace and a new MCP_NAMESPACES variable ([#428](https://github.com/fruggr/zendesk-mcp-server/issues/428)) ([19e5f33](https://github.com/fruggr/zendesk-mcp-server/commit/19e5f33ebcc05aa332697c6c46d52aa414296cc6)), closes [#425](https://github.com/fruggr/zendesk-mcp-server/issues/425)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **docker:** update node.js to v24.22.2-alpine3.24 ([#429](https://github.com/fruggr/zendesk-mcp-server/issues/429)) ([ce8fb56](https://github.com/fruggr/zendesk-mcp-server/commit/ce8fb5621e980f32f6b87d19b640f945b72d81be))

### Continuous Integration

* run required checks on the merge queue ([#424](https://github.com/fruggr/zendesk-mcp-server/issues/424)) ([80dc9a4](https://github.com/fruggr/zendesk-mcp-server/commit/80dc9a4446fc538750d2de97f78b96d7cc4e76a7))
</details>

## [3.8.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.7.0...v3.8.0) (2026-11-02)

### Features

* let Zendesk admins customize every assistant from /mcp/admin ([#427](https://github.com/fruggr/zendesk-mcp-server/issues/427)) ([18eea46](https://github.com/fruggr/zendesk-mcp-server/commit/18eea46d33e31a85f556676a460e40d9d444e322)), closes [#44](https://github.com/fruggr/zendesk-mcp-server/issues/44) [#125](https://github.com/fruggr/zendesk-mcp-server/issues/125) [#390](https://github.com/fruggr/zendesk-mcp-server/issues/390)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#426](https://github.com/fruggr/zendesk-mcp-server/issues/426)) ([178d033](https://github.com/fruggr/zendesk-mcp-server/commit/178d0335bd85b81e7c236a81e139951c1b9b5a05))
</details>

## [3.7.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.6.0...v3.7.0) (2026-10-31)

### Features

* **tools:** gate tool definitions with mcp-tdqs and fix the weakest ones ([#420](https://github.com/fruggr/zendesk-mcp-server/issues/420)) ([8012646](https://github.com/fruggr/zendesk-mcp-server/commit/80126461858ed3f37026a3f3fed9bd668cdbbc19)), closes [#303](https://github.com/fruggr/zendesk-mcp-server/issues/303)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependencies ([#415](https://github.com/fruggr/zendesk-mcp-server/issues/415)) ([8f6e67d](https://github.com/fruggr/zendesk-mcp-server/commit/8f6e67deb0839f90cad5f9fd2908f8aee22ad988))
* **deps:** update pnpm to v12.16.0 ([#419](https://github.com/fruggr/zendesk-mcp-server/issues/419)) ([5101f9b](https://github.com/fruggr/zendesk-mcp-server/commit/5101f9b6587c94d5f8d54a4cab98fbf6cb749bd8))
* **deps:** update pnpm to v12.16.1 ([#421](https://github.com/fruggr/zendesk-mcp-server/issues/421)) ([468cdf9](https://github.com/fruggr/zendesk-mcp-server/commit/468cdf9f2952cca721f9f637f356cdc9bf86024d))
</details>

## [3.6.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.5.3...v3.6.0) (2026-10-25)

### Features

* **tickets:** support group:me in ticket search ([#414](https://github.com/fruggr/zendesk-mcp-server/issues/414)) ([3156bcd](https://github.com/fruggr/zendesk-mcp-server/commit/3156bcddb0b97f51738df8ae0b8ac1a1e1e9b21d)), closes [#389](https://github.com/fruggr/zendesk-mcp-server/issues/389)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **lint:** adopt Biome 2.6 and retire the Termux shim ([#402](https://github.com/fruggr/zendesk-mcp-server/issues/402)) ([0b9f9bd](https://github.com/fruggr/zendesk-mcp-server/commit/0b9f9bd46ab4bbdbdfbe55286a3f225e5e8d14c2)), closes [#401](https://github.com/fruggr/zendesk-mcp-server/issues/401), references [#407](https://github.com/fruggr/zendesk-mcp-server/issues/407) [#279](https://github.com/fruggr/zendesk-mcp-server/issues/279) [#279](https://github.com/fruggr/zendesk-mcp-server/issues/279)
</details>

## [3.5.3](https://github.com/fruggr/zendesk-mcp-server/compare/v3.5.2...v3.5.3) (2026-10-25)

### Performance Improvements

* share tool definitions per process, load the article pipeline on demand, watch the bundle size ([#406](https://github.com/fruggr/zendesk-mcp-server/issues/406)) ([bef30a0](https://github.com/fruggr/zendesk-mcp-server/commit/bef30a02827335073b3c527aed4f45455095f20c)), closes [#393](https://github.com/fruggr/zendesk-mcp-server/issues/393), references [#331](https://github.com/fruggr/zendesk-mcp-server/issues/331)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **renovate:** let the base image tag versioning see the whole tag ([#412](https://github.com/fruggr/zendesk-mcp-server/issues/412)) ([270814a](https://github.com/fruggr/zendesk-mcp-server/commit/270814a6a9bde3ada14f82d4b6201045bcc5cbcd)), closes [#411](https://github.com/fruggr/zendesk-mcp-server/issues/411) [#413](https://github.com/fruggr/zendesk-mcp-server/issues/413), references [#408](https://github.com/fruggr/zendesk-mcp-server/issues/408)
</details>

## [3.5.2](https://github.com/fruggr/zendesk-mcp-server/compare/v3.5.1...v3.5.2) (2026-10-24)

### Bug Fixes

* **docker:** move the container base to Node.js 24.22.1 ([#411](https://github.com/fruggr/zendesk-mcp-server/issues/411)) ([b0b685e](https://github.com/fruggr/zendesk-mcp-server/commit/b0b685ed580ea5221b678f0edb1e69dbd8df6216)), references [#408](https://github.com/fruggr/zendesk-mcp-server/issues/408) [#410](https://github.com/fruggr/zendesk-mcp-server/issues/410) [#410](https://github.com/fruggr/zendesk-mcp-server/issues/410)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update pnpm to v12.15.0 ([#409](https://github.com/fruggr/zendesk-mcp-server/issues/409)) ([84e69fd](https://github.com/fruggr/zendesk-mcp-server/commit/84e69fd776df96c4e0183e5990479698066a51ec))
* **docker:** update container base image ([#408](https://github.com/fruggr/zendesk-mcp-server/issues/408)) ([6762528](https://github.com/fruggr/zendesk-mcp-server/commit/67625289eb883818d7b2f0026089c083b63269ce))
* **renovate:** 3-day dependency gate, traceable fast-moving container base ([#407](https://github.com/fruggr/zendesk-mcp-server/issues/407)) ([6b71a86](https://github.com/fruggr/zendesk-mcp-server/commit/6b71a86e4ebad75d9c3333d2de3eb30ca08ae648))
</details>

## [3.5.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.5.0...v3.5.1) (2026-10-24)

### Bug Fixes

* **tickets:** fit ticket list pages within the response limit ([#405](https://github.com/fruggr/zendesk-mcp-server/issues/405)) ([b6227a6](https://github.com/fruggr/zendesk-mcp-server/commit/b6227a6273f3ea0a4ff70beab0213d63477838de)), closes [#388](https://github.com/fruggr/zendesk-mcp-server/issues/388), references [#265](https://github.com/fruggr/zendesk-mcp-server/issues/265)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#404](https://github.com/fruggr/zendesk-mcp-server/issues/404)) ([ff408f5](https://github.com/fruggr/zendesk-mcp-server/commit/ff408f5b8b394db723a37de48a213141679d8783))
</details>

### Security

* **undici:** undici vulnerable to Denial of Service via unbounded memory in the EventSource parser ([GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685), moderate)
* **undici:** undici vulnerable to Denial of Service via unbounded memory in the EventSource parser ([GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685), moderate)
* **undici:** undici vulnerable to Subresource Integrity bypass via non-lowercase algorithm tokens ([GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472), moderate)
* **undici:** undici vulnerable to Denial of Service via unhandled error on excessive content-encodings ([GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c), high)
* **undici:** undici vulnerable to Denial of Service via unhandled error on excessive content-encodings ([GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c), high)

## [3.5.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.4.0...v3.5.0) (2026-10-21)

### Features

* ticket metrics, SLA alerts and per-user alert preferences ([#387](https://github.com/fruggr/zendesk-mcp-server/issues/387)) ([327d2a6](https://github.com/fruggr/zendesk-mcp-server/commit/327d2a604f3fe71213a3e34a4cc38165087be148)), closes [#122](https://github.com/fruggr/zendesk-mcp-server/issues/122), references [#394](https://github.com/fruggr/zendesk-mcp-server/issues/394) [#392](https://github.com/fruggr/zendesk-mcp-server/issues/392) [#389](https://github.com/fruggr/zendesk-mcp-server/issues/389) [#212](https://github.com/fruggr/zendesk-mcp-server/issues/212) [#309](https://github.com/fruggr/zendesk-mcp-server/issues/309) [#7252](https://github.com/fruggr/zendesk-mcp-server/issues/7252) [#153](https://github.com/fruggr/zendesk-mcp-server/issues/153) [#394](https://github.com/fruggr/zendesk-mcp-server/issues/394)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* **contributing:** keep issues and PRs free of product promotion ([#395](https://github.com/fruggr/zendesk-mcp-server/issues/395)) ([f514b65](https://github.com/fruggr/zendesk-mcp-server/commit/f514b6577ce078eb30970f7a7eb6f6d3a27a50ab))

### Chores

* **deps:** raise lefthook to 2.2.2 so the pre-commit hook runs on Termux ([#397](https://github.com/fruggr/zendesk-mcp-server/issues/397)) ([5efadf6](https://github.com/fruggr/zendesk-mcp-server/commit/5efadf64ac8a803d964dd6ac9f2744d57b2def08))
* **deps:** update dependency zod to v4.6.7 ([#399](https://github.com/fruggr/zendesk-mcp-server/issues/399)) ([e5ecf7e](https://github.com/fruggr/zendesk-mcp-server/commit/e5ecf7e7e401bc613172e0f6e5c9f1f3ff10ff41))
* **deps:** update pnpm to v12.13.0 ([#396](https://github.com/fruggr/zendesk-mcp-server/issues/396)) ([04fc153](https://github.com/fruggr/zendesk-mcp-server/commit/04fc153374834e875a24d676bd0aa006b9a3ea2e))
* **deps:** update pnpm to v12.14.0 ([#400](https://github.com/fruggr/zendesk-mcp-server/issues/400)) ([c600c7e](https://github.com/fruggr/zendesk-mcp-server/commit/c600c7ea9983941ce17c889ebb2bc243f38c1e5d))
* **dev:** make the English-only PreToolUse hook work on macOS ([#384](https://github.com/fruggr/zendesk-mcp-server/issues/384)) ([5a6fd9e](https://github.com/fruggr/zendesk-mcp-server/commit/5a6fd9ea43bbb696495dcb00a9577946b49f52c5)), closes [#380](https://github.com/fruggr/zendesk-mcp-server/issues/380)
* **docker:** update container base image ([#398](https://github.com/fruggr/zendesk-mcp-server/issues/398)) ([bff6628](https://github.com/fruggr/zendesk-mcp-server/commit/bff6628dbab06ca9375046479b6dee017704d0f9))
</details>

## [3.4.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.3.1...v3.4.0) (2026-10-18)

### Features

* serve the MCP 2026-07-28 revision on both transports ([#394](https://github.com/fruggr/zendesk-mcp-server/issues/394)) ([53b6ab2](https://github.com/fruggr/zendesk-mcp-server/commit/53b6ab2cb53cd17961bfdf24d450482ab06776d1)), closes [#392](https://github.com/fruggr/zendesk-mcp-server/issues/392), references [#387](https://github.com/fruggr/zendesk-mcp-server/issues/387) [#393](https://github.com/fruggr/zendesk-mcp-server/issues/393)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#383](https://github.com/fruggr/zendesk-mcp-server/issues/383)) ([717f0d3](https://github.com/fruggr/zendesk-mcp-server/commit/717f0d3c717738f723f31c29b4ca0a050e6396a8))
* **deps:** update dependency @biomejs/biome to v2.5.15 ([#373](https://github.com/fruggr/zendesk-mcp-server/issues/373)) ([674e69f](https://github.com/fruggr/zendesk-mcp-server/commit/674e69f5756074a19982d4565629d49b38816bda))
* **deps:** update pnpm to v12.11.2 ([#381](https://github.com/fruggr/zendesk-mcp-server/issues/381)) ([3052db9](https://github.com/fruggr/zendesk-mcp-server/commit/3052db955db04f5ef04210c2127c53826ea1e7e6))
* **deps:** update pnpm to v12.12.1 ([#386](https://github.com/fruggr/zendesk-mcp-server/issues/386)) ([a385ebd](https://github.com/fruggr/zendesk-mcp-server/commit/a385ebd86fc85637684826601a4064df490f6604))

### Tests

* pin the tools/list surface per namespace and triage the mutation scope to zero escaped ([#385](https://github.com/fruggr/zendesk-mcp-server/issues/385)) ([5f516bf](https://github.com/fruggr/zendesk-mcp-server/commit/5f516bf38be161722459cd9d0b468645d819f0fc)), references [#212](https://github.com/fruggr/zendesk-mcp-server/issues/212) [#208](https://github.com/fruggr/zendesk-mcp-server/issues/208) [#212](https://github.com/fruggr/zendesk-mcp-server/issues/212) [#309](https://github.com/fruggr/zendesk-mcp-server/issues/309)

### Continuous Integration

* **release:** detect a cut release by its tag, and add a manual catch-up run ([#378](https://github.com/fruggr/zendesk-mcp-server/issues/378)) ([e3a27c2](https://github.com/fruggr/zendesk-mcp-server/commit/e3a27c218cfa1a9c27270578f019a1f444e9bc7b))
* **release:** remove the manual catch-up run, retry semantic-release's git pushes ([#382](https://github.com/fruggr/zendesk-mcp-server/issues/382)) ([5020ded](https://github.com/fruggr/zendesk-mcp-server/commit/5020ded739efcf7e64f313022d03dcf87c774f1d)), references [#378](https://github.com/fruggr/zendesk-mcp-server/issues/378)
</details>

## [3.3.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.3.0...v3.3.1) (2026-10-14)

### Bug Fixes

* **validation:** readable parameter errors instead of raw zod JSON, and reject unknown nested keys ([#367](https://github.com/fruggr/zendesk-mcp-server/issues/367)) ([f9c288f](https://github.com/fruggr/zendesk-mcp-server/commit/f9c288fbc34cb65ae00aeeb453c4acf63bcb4733)), closes [#206](https://github.com/fruggr/zendesk-mcp-server/issues/206)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#376](https://github.com/fruggr/zendesk-mcp-server/issues/376)) ([8899cd2](https://github.com/fruggr/zendesk-mcp-server/commit/8899cd2e9abfede007c6ade4799117f3aa92a1bc))
* **deps:** update dependency msw to v3 ([#352](https://github.com/fruggr/zendesk-mcp-server/issues/352)) ([2b83e0d](https://github.com/fruggr/zendesk-mcp-server/commit/2b83e0d0bd5150a9a20678ff0b0fb1cd7cab3f1e))
* **deps:** update pnpm to v12.10.0 ([#368](https://github.com/fruggr/zendesk-mcp-server/issues/368)) ([40237c7](https://github.com/fruggr/zendesk-mcp-server/commit/40237c700570be1121ac4c29b9fb69eafc624fcf))
* **deps:** update pnpm to v12.10.1 ([#371](https://github.com/fruggr/zendesk-mcp-server/issues/371)) ([211a2f1](https://github.com/fruggr/zendesk-mcp-server/commit/211a2f177f0a32a8baba61479fc654c3e32af605))
* **deps:** update pnpm to v12.11.0 ([#377](https://github.com/fruggr/zendesk-mcp-server/issues/377)) ([6dc896d](https://github.com/fruggr/zendesk-mcp-server/commit/6dc896de9547e5c83584c4ff9059ed1693b29a55))
* **deps:** update pnpm to v12.11.1 ([#379](https://github.com/fruggr/zendesk-mcp-server/issues/379)) ([f28ab4e](https://github.com/fruggr/zendesk-mcp-server/commit/f28ab4e90d27d9b41f54c529733972d78c96da8f))
* **dev:** lint only the edited file in the Claude Code PostToolUse hook ([#375](https://github.com/fruggr/zendesk-mcp-server/issues/375)) ([d553528](https://github.com/fruggr/zendesk-mcp-server/commit/d5535283d9f6f2648c3ba64f7bdb6c963c588b58)), closes [#374](https://github.com/fruggr/zendesk-mcp-server/issues/374)
* **docker:** update node.js to 2982820 ([#372](https://github.com/fruggr/zendesk-mcp-server/issues/372)) ([7beff3f](https://github.com/fruggr/zendesk-mcp-server/commit/7beff3fecf028ff667cc4b37fc2abe62759f4db9))

### Code Refactoring

* **auth:** update mcp sdk and delegate the /mcp audience check to it ([#366](https://github.com/fruggr/zendesk-mcp-server/issues/366)) ([8ec4b85](https://github.com/fruggr/zendesk-mcp-server/commit/8ec4b851498922ded734ea4ca9aa2ff89264b9fb))

### Tests

* **auth:** assert token-persistence's config dir, file options and shape check ([#370](https://github.com/fruggr/zendesk-mcp-server/issues/370)) ([0ae540c](https://github.com/fruggr/zendesk-mcp-server/commit/0ae540cb6d88d276bd4125b5227d380f47083b54)), closes [#209](https://github.com/fruggr/zendesk-mcp-server/issues/209), references [#310](https://github.com/fruggr/zendesk-mcp-server/issues/310) [#369](https://github.com/fruggr/zendesk-mcp-server/issues/369) [#209](https://github.com/fruggr/zendesk-mcp-server/issues/209) [#209](https://github.com/fruggr/zendesk-mcp-server/issues/209)
* **auth:** assert token-store's refresh timing, coalescing and error guard ([#369](https://github.com/fruggr/zendesk-mcp-server/issues/369)) ([94cc12d](https://github.com/fruggr/zendesk-mcp-server/commit/94cc12da863c5b0c4fbff4adde89aae2400a2938)), references [#310](https://github.com/fruggr/zendesk-mcp-server/issues/310)
* type-check the test suite ([#364](https://github.com/fruggr/zendesk-mcp-server/issues/364)) ([a6948f3](https://github.com/fruggr/zendesk-mcp-server/commit/a6948f39582775a5af54871ae4559bed531d00b4)), references [#352](https://github.com/fruggr/zendesk-mcp-server/issues/352) [#365](https://github.com/fruggr/zendesk-mcp-server/issues/365) [#352](https://github.com/fruggr/zendesk-mcp-server/issues/352)
</details>

## [3.3.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.2.1...v3.3.0) (2026-10-10)

### Features

* **help-center:** multi-brand support ([#365](https://github.com/fruggr/zendesk-mcp-server/issues/365)) ([1d25b72](https://github.com/fruggr/zendesk-mcp-server/commit/1d25b725c1e154d9668108aa6684472308e8a7b0)), references [#333](https://github.com/fruggr/zendesk-mcp-server/issues/333) [#333](https://github.com/fruggr/zendesk-mcp-server/issues/333) [#48](https://github.com/fruggr/zendesk-mcp-server/issues/48)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#359](https://github.com/fruggr/zendesk-mcp-server/issues/359)) ([b3fb149](https://github.com/fruggr/zendesk-mcp-server/commit/b3fb14992a495803d812143f8ea3bfb2dc9315bd))
* **deps:** update pnpm to v12.9.0 ([#357](https://github.com/fruggr/zendesk-mcp-server/issues/357)) ([15767c2](https://github.com/fruggr/zendesk-mcp-server/commit/15767c2d344c479a61abcb314ff61dcece750f81))
* **deps:** update pnpm to v12.9.1 ([#358](https://github.com/fruggr/zendesk-mcp-server/issues/358)) ([26f82e1](https://github.com/fruggr/zendesk-mcp-server/commit/26f82e1db2a68d10865388a63b10c6ec4c99ab26))

### Continuous Integration

* move CodeQL to advanced setup so fork PRs get the required check ([a6e408a](https://github.com/fruggr/zendesk-mcp-server/commit/a6e408a75fcdbcfde70b23bb7bb35354639ea4f1))
</details>

## [3.2.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.2.0...v3.2.1) (2026-10-07)

### Bug Fixes

* align formatted output field names with the input parameters that set them ([#341](https://github.com/fruggr/zendesk-mcp-server/issues/341)) ([565ab4e](https://github.com/fruggr/zendesk-mcp-server/commit/565ab4ed5934ec0a3d70e7799a7c997c03a6f278)), closes [#339](https://github.com/fruggr/zendesk-mcp-server/issues/339), references [#329](https://github.com/fruggr/zendesk-mcp-server/issues/329)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#355](https://github.com/fruggr/zendesk-mcp-server/issues/355)) ([14995f8](https://github.com/fruggr/zendesk-mcp-server/commit/14995f8b49e99385a0035d528609c0cee8e8d3c2))
* **docker:** update node.js to d5be02e ([#354](https://github.com/fruggr/zendesk-mcp-server/issues/354)) ([909d629](https://github.com/fruggr/zendesk-mcp-server/commit/909d6298b65ba627609dd8572310cfb8b9854c4f))
</details>

## [3.2.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.1.2...v3.2.0) (2026-10-04)

### Features

* **http:** serve a CIMD document's last good copy when its host fails ([#351](https://github.com/fruggr/zendesk-mcp-server/issues/351)) ([75ce561](https://github.com/fruggr/zendesk-mcp-server/commit/75ce561e9e5c403fb5181e0d84efa9b510ecebeb)), closes [#316](https://github.com/fruggr/zendesk-mcp-server/issues/316), references [anthropics/claude-code#84263](https://github.com/anthropics/claude-code/issues/84263) [cloudflare/workers-oauth-provider#333](https://github.com/cloudflare/workers-oauth-provider/issues/333)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update mcp sdk to v2.2.0 ([#350](https://github.com/fruggr/zendesk-mcp-server/issues/350)) ([0549933](https://github.com/fruggr/zendesk-mcp-server/commit/0549933a01efe0662f4ffc526932fecf5f0ecc44))

### Continuous Integration

* **release:** grant artifact-metadata: write to the image jobs ([#349](https://github.com/fruggr/zendesk-mcp-server/issues/349)) ([fd11242](https://github.com/fruggr/zendesk-mcp-server/commit/fd11242d8e1066352b262bc2f02db4d2c5bde5d4)), references [#346](https://github.com/fruggr/zendesk-mcp-server/issues/346) [#340](https://github.com/fruggr/zendesk-mcp-server/issues/340)
</details>

## [3.1.2](https://github.com/fruggr/zendesk-mcp-server/compare/v3.1.1...v3.1.2) (2026-10-03)

### Bug Fixes

* **release:** give the bundle SBOM a serial number so the image can be attested ([#348](https://github.com/fruggr/zendesk-mcp-server/issues/348)) ([2695371](https://github.com/fruggr/zendesk-mcp-server/commit/269537137b39d4e39579a17600738a377039c394)), references [#346](https://github.com/fruggr/zendesk-mcp-server/issues/346) [#347](https://github.com/fruggr/zendesk-mcp-server/issues/347) [#340](https://github.com/fruggr/zendesk-mcp-server/issues/340)

## [3.1.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.1.0...v3.1.1) (2026-10-03)

### Bug Fixes

* **release:** pin cosign-installer to a real tag and wait longer for npm ([#347](https://github.com/fruggr/zendesk-mcp-server/issues/347)) ([aeb304d](https://github.com/fruggr/zendesk-mcp-server/commit/aeb304de76aed91e57ed98406599781b4e3f06c0)), references [#346](https://github.com/fruggr/zendesk-mcp-server/issues/346) [#340](https://github.com/fruggr/zendesk-mcp-server/issues/340)

## [3.1.0](https://github.com/fruggr/zendesk-mcp-server/compare/v3.0.3...v3.1.0) (2026-10-03)

### Features

* publish a HTTP container image ([#346](https://github.com/fruggr/zendesk-mcp-server/issues/346)) ([0059a17](https://github.com/fruggr/zendesk-mcp-server/commit/0059a179e1ef5a1815a8b097428cc8d3515b7220)), closes [#340](https://github.com/fruggr/zendesk-mcp-server/issues/340), references [#344](https://github.com/fruggr/zendesk-mcp-server/issues/344) [#345](https://github.com/fruggr/zendesk-mcp-server/issues/345)

## [3.0.3](https://github.com/fruggr/zendesk-mcp-server/compare/v3.0.2...v3.0.3) (2026-10-03)

### Bug Fixes

* **routing:** give proxies per-operation parameter names, keep their description under the client cap ([#343](https://github.com/fruggr/zendesk-mcp-server/issues/343)) ([b1bffa0](https://github.com/fruggr/zendesk-mcp-server/commit/b1bffa03343e743e2cf1180c78fbdb4de781c2b9)), closes [#329](https://github.com/fruggr/zendesk-mcp-server/issues/329), references [#333](https://github.com/fruggr/zendesk-mcp-server/issues/333) [#339](https://github.com/fruggr/zendesk-mcp-server/issues/339)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** replace the pnpm <12.6.0 Renovate cap with >=12.9.0 ([#342](https://github.com/fruggr/zendesk-mcp-server/issues/342)) ([b0b07d1](https://github.com/fruggr/zendesk-mcp-server/commit/b0b07d1ad3db6c80da56735cd341f8dd404888c9)), references [pnpm/pnpm#16508](https://github.com/pnpm/pnpm/issues/16508)
</details>

## [3.0.2](https://github.com/fruggr/zendesk-mcp-server/compare/v3.0.1...v3.0.2) (2026-10-02)

### Bug Fixes

* **help-center:** keep heading markup when update_article_section rewrites a body ([#334](https://github.com/fruggr/zendesk-mcp-server/issues/334)) ([9e5921e](https://github.com/fruggr/zendesk-mcp-server/commit/9e5921e5863e1b1b9c273f297850a4009815a5c8)), closes [#331](https://github.com/fruggr/zendesk-mcp-server/issues/331), references [#332](https://github.com/fruggr/zendesk-mcp-server/issues/332) [#331](https://github.com/fruggr/zendesk-mcp-server/issues/331) [#332](https://github.com/fruggr/zendesk-mcp-server/issues/332) [#328](https://github.com/fruggr/zendesk-mcp-server/issues/328) [#331](https://github.com/fruggr/zendesk-mcp-server/issues/331)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#336](https://github.com/fruggr/zendesk-mcp-server/issues/336)) ([26b60a2](https://github.com/fruggr/zendesk-mcp-server/commit/26b60a2094b37e519e125345240bd43b6508a024))
* **deps:** lock file maintenance ([#337](https://github.com/fruggr/zendesk-mcp-server/issues/337)) ([1a2306b](https://github.com/fruggr/zendesk-mcp-server/commit/1a2306bb1d35e4e7de5268b6abf9fe51cce92559))
* **deps:** temporarily pin pnpm to 12.5.1 ([#338](https://github.com/fruggr/zendesk-mcp-server/issues/338)) ([8c91638](https://github.com/fruggr/zendesk-mcp-server/commit/8c91638cfda5c077e346e8d936f982ac1c83a134)), references [#312](https://github.com/fruggr/zendesk-mcp-server/issues/312)
* **deps:** update pnpm to v12.7.0 ([#335](https://github.com/fruggr/zendesk-mcp-server/issues/335)) ([a3e3ce5](https://github.com/fruggr/zendesk-mcp-server/commit/a3e3ce5e4513d7fdc1a1cac9f21311f6e953da69))
</details>

## [3.0.1](https://github.com/fruggr/zendesk-mcp-server/compare/v3.0.0...v3.0.1) (2026-09-30)

### Bug Fixes

* **help-center:** stop update_article_section duplicating a repeated heading ([#332](https://github.com/fruggr/zendesk-mcp-server/issues/332)) ([1f86928](https://github.com/fruggr/zendesk-mcp-server/commit/1f869286806a1b9a6a10fb31d92a6a4e41a28b74)), closes [#328](https://github.com/fruggr/zendesk-mcp-server/issues/328), references [#331](https://github.com/fruggr/zendesk-mcp-server/issues/331)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update mcp sdk to v2.1.0 ([ebc1dfa](https://github.com/fruggr/zendesk-mcp-server/commit/ebc1dfa731394f92624148d7118cd3a942968d94))
</details>

## [3.0.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.24.0...v3.0.0) (2026-09-29)

### ⚠ BREAKING CHANGES

* **http:** allow to run this server as HTTP thanks to its own OAuth authorization server ([#317](https://github.com/fruggr/zendesk-mcp-server/issues/317))
* require Node.js 22 or later ([#321](https://github.com/fruggr/zendesk-mcp-server/issues/321))
* **config:** the legacy environment variable names are no longer read.
  Rename them, or stay on 2.24 (accepts both old and new names).

  | Removed | Use instead |
  |---|---|
  | ZENDESK_OAUTH_CALLBACK_PORT | OAUTH_CALLBACK_PORT |
  | ZENDESK_TOKEN_FILE | OAUTH_TOKEN_FILE |
  | HOST | LISTEN_HOST |
  | ZENDESK_CHARACTER_LIMIT | RESPONSE_CHARACTER_LIMIT |
  | ZENDESK_MAX_RESPONSE_BYTES | RESPONSE_MAX_BYTES |
  | ZENDESK_MAX_ATTACHMENT_BYTES | ATTACHMENT_MAX_BYTES |
  | ZENDESK_MAX_EMBEDDED_IMAGES | EMBEDDED_IMAGES_MAX |
  | ZENDESK_MAX_COMMENT_PAGES | COMMENT_MAX_PAGES |
  | ZENDESK_TICKET_FIELD_SCAN_MAX_PAGES | TICKET_FIELD_SCAN_MAX_PAGES |
  | ZENDESK_ARTICLE_RESOURCES_SCAN_MAX_PAGES | ARTICLE_RESOURCES_SCAN_MAX_PAGES |
  | ZENDESK_REORDER_CONFIRM_THRESHOLD | REORDER_CONFIRM_THRESHOLD |

### Features

* **config:** remove legacy environment variable names ([#327](https://github.com/fruggr/zendesk-mcp-server/issues/327)) ([ccf03f7](https://github.com/fruggr/zendesk-mcp-server/commit/ccf03f75d4b905a869f8af7b91d8dcb655ac1c04)), closes [#319](https://github.com/fruggr/zendesk-mcp-server/issues/319)
* **http:** allow to run this server as HTTP thanks to its own OAuth authorization server ([#317](https://github.com/fruggr/zendesk-mcp-server/issues/317)) ([a920fe6](https://github.com/fruggr/zendesk-mcp-server/commit/a920fe6fa9604294c6ebf7d33c71c870376cc1ec))
* require Node.js 22 or later ([#321](https://github.com/fruggr/zendesk-mcp-server/issues/321)) ([4b9054b](https://github.com/fruggr/zendesk-mcp-server/commit/4b9054b6bf8ab622e736df8c390cf1d7f3805380))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#326](https://github.com/fruggr/zendesk-mcp-server/issues/326)) ([7703ddd](https://github.com/fruggr/zendesk-mcp-server/commit/7703ddd0c7e0425556c74972046a9c0653a3c4f7))
* **deps:** update dependency @biomejs/biome to v2.5.14 ([#323](https://github.com/fruggr/zendesk-mcp-server/issues/323)) ([acfb9c4](https://github.com/fruggr/zendesk-mcp-server/commit/acfb9c4cefa5e15b75d234d39937187fcab945e7))
* **deps:** update pnpm to v12.6.0 ([#322](https://github.com/fruggr/zendesk-mcp-server/issues/322)) ([6d481a8](https://github.com/fruggr/zendesk-mcp-server/commit/6d481a81a0c0863d635e36582d62207cb210de92))
</details>

## [2.24.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.23.0...v2.24.0) (2026-09-26)

### Features

* **config:** reserve ZENDESK_* for Zendesk-side settings, rename server knobs ([#318](https://github.com/fruggr/zendesk-mcp-server/issues/318)) ([1c30930](https://github.com/fruggr/zendesk-mcp-server/commit/1c30930613cea1f3064f14def14879666b672cbb))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* **decisions:** record the remote OAuth authorization-server design ([#127](https://github.com/fruggr/zendesk-mcp-server/issues/127)) ([#313](https://github.com/fruggr/zendesk-mcp-server/issues/313)) ([5808bdd](https://github.com/fruggr/zendesk-mcp-server/commit/5808bdd4fedc4150677c797f671cbb3990a9e406))

### Chores

* **deps:** lock file maintenance ([#314](https://github.com/fruggr/zendesk-mcp-server/issues/314)) ([d47195b](https://github.com/fruggr/zendesk-mcp-server/commit/d47195b0e49e3d5f212cd9ca778f5f314425bde4))
* **deps:** migrate to MCP SDK v2 packages ([#315](https://github.com/fruggr/zendesk-mcp-server/issues/315)) ([896fbe3](https://github.com/fruggr/zendesk-mcp-server/commit/896fbe36ccbdbaa8f83822ac4c0b8e0f78b942f4))
* **deps:** update pnpm to v12.5.0 ([#311](https://github.com/fruggr/zendesk-mcp-server/issues/311)) ([30add66](https://github.com/fruggr/zendesk-mcp-server/commit/30add663f370428a5f481f96334a495f2dd10479))
* **deps:** update pnpm to v12.5.1 ([#312](https://github.com/fruggr/zendesk-mcp-server/issues/312)) ([792d6a1](https://github.com/fruggr/zendesk-mcp-server/commit/792d6a180f50334c3ee00bf285435dd8adc37ce3))

### Tests

* **auth:** assert the PKCE, protocol and escaping contract of the browser flow ([#310](https://github.com/fruggr/zendesk-mcp-server/issues/310)) ([5552612](https://github.com/fruggr/zendesk-mcp-server/commit/5552612338113c1d81ad1c72fdf086849a7aba09))
</details>

## [2.23.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.22.3...v2.23.0) (2026-09-23)

### Features

* **tickets:** read and manage ticket followers and email CCs ([#289](https://github.com/fruggr/zendesk-mcp-server/issues/289)) ([404a87b](https://github.com/fruggr/zendesk-mcp-server/commit/404a87bf17bfca9a46f0e33383a52c217fe60bc7)), closes [#278](https://github.com/fruggr/zendesk-mcp-server/issues/278)

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#308](https://github.com/fruggr/zendesk-mcp-server/issues/308)) ([ff39654](https://github.com/fruggr/zendesk-mcp-server/commit/ff39654a2b29eb9f3fb683be24d06e77ba06f91a))
* **deps:** update dependency @biomejs/biome to v2.5.13 ([#306](https://github.com/fruggr/zendesk-mcp-server/issues/306)) ([ca64063](https://github.com/fruggr/zendesk-mcp-server/commit/ca640630879c2dfb58a32277bdfd1521673aea3f))
* **deps:** update prod dependencies ([#307](https://github.com/fruggr/zendesk-mcp-server/issues/307)) ([930fcb1](https://github.com/fruggr/zendesk-mcp-server/commit/930fcb1d9204bdbbccd8cdc0eb4dd6bdffb6542c))

### Tests

* close the long tail's real test gaps, and stop treating the score as a target ([#304](https://github.com/fruggr/zendesk-mcp-server/issues/304)) ([c6ea307](https://github.com/fruggr/zendesk-mcp-server/commit/c6ea30792557fc9a257802d3ce02cf7a3ded06d0))
</details>

## [2.22.3](https://github.com/fruggr/zendesk-mcp-server/compare/v2.22.2...v2.22.3) (2026-09-19)

### Bug Fixes

* **auth:** key the persisted token by OAuth client and scope ([#301](https://github.com/fruggr/zendesk-mcp-server/issues/301)) ([8eb660f](https://github.com/fruggr/zendesk-mcp-server/commit/8eb660fc45fc8a2c57c63af3fe47849630735843))

## [2.22.2](https://github.com/fruggr/zendesk-mcp-server/compare/v2.22.1...v2.22.2) (2026-09-19)

### Bug Fixes

* **formatting:** make the SLA "Next breach" header agree with the lines below it ([#295](https://github.com/fruggr/zendesk-mcp-server/issues/295)) ([133713b](https://github.com/fruggr/zendesk-mcp-server/commit/133713b050aa7f47e5d6e48cc40ae5acd85088b3))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **worktrunk:** sequence the switch hooks and block on them ([#299](https://github.com/fruggr/zendesk-mcp-server/issues/299)) ([c8d9616](https://github.com/fruggr/zendesk-mcp-server/commit/c8d9616ad9ced82279a6d073d95cf1ab796f1b7c))
</details>

## [2.22.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.22.0...v2.22.1) (2026-09-18)

### Bug Fixes

* **mutation:** patch the vitest 5 incompatibility and add a canary that notices when the gate stops measuring ([#298](https://github.com/fruggr/zendesk-mcp-server/issues/298)) ([aedfdc9](https://github.com/fruggr/zendesk-mcp-server/commit/aedfdc986f5d360b7053e4443f122b04ece47f8f))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#294](https://github.com/fruggr/zendesk-mcp-server/issues/294)) ([3f3facc](https://github.com/fruggr/zendesk-mcp-server/commit/3f3facc64309014583df9d4e8e41476a6cfaa0c0))
* **deps:** update vitest monorepo to v5 ([#292](https://github.com/fruggr/zendesk-mcp-server/issues/292)) ([79759d0](https://github.com/fruggr/zendesk-mcp-server/commit/79759d0e7a76ab4fdef4b0df5d29592876672c8d))
* **renovate:** drop the dead pnpm.overrides rule and correct what it documented ([#293](https://github.com/fruggr/zendesk-mcp-server/issues/293)) ([729ff03](https://github.com/fruggr/zendesk-mcp-server/commit/729ff035976934a93a825bf28448d5cf3e161a06))
</details>

## [2.22.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.21.0...v2.22.0) (2026-09-17)

### Features

* **requests:** serve end users their own tickets ([#264](https://github.com/fruggr/zendesk-mcp-server/issues/264)) ([23b3a5f](https://github.com/fruggr/zendesk-mcp-server/commit/23b3a5f2f7c8c7791ba9262a6a6fd539708fdd2c))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* cap comment volume, and bring existing comments under it ([#287](https://github.com/fruggr/zendesk-mcp-server/issues/287)) ([00340bf](https://github.com/fruggr/zendesk-mcp-server/commit/00340bfc759240e802daab2e713b5a552579bed7))

### Chores

* **deps:** lock file maintenance ([#291](https://github.com/fruggr/zendesk-mcp-server/issues/291)) ([81627c3](https://github.com/fruggr/zendesk-mcp-server/commit/81627c3bd3aaa0573be501433d6523f01aaafaa0))
* **deps:** update dependency open to v11.0.2 ([#290](https://github.com/fruggr/zendesk-mcp-server/issues/290)) ([bbb586f](https://github.com/fruggr/zendesk-mcp-server/commit/bbb586f97b5885173d0325ab231a5d38dcdba8a6))
* **deps:** update dependency zod to v4.6.2 ([#263](https://github.com/fruggr/zendesk-mcp-server/issues/263)) ([2560320](https://github.com/fruggr/zendesk-mcp-server/commit/2560320d22bbac0c30927d0a1586d6c3b09b1231))
* **deps:** update pnpm to 12.4.2 ([#281](https://github.com/fruggr/zendesk-mcp-server/issues/281)) ([bf16a7b](https://github.com/fruggr/zendesk-mcp-server/commit/bf16a7bda3d6b4a3083f93cd36d778efebc1feaf))
* **deps:** update pnpm to v11.26.0 ([#288](https://github.com/fruggr/zendesk-mcp-server/issues/288)) ([94a17e5](https://github.com/fruggr/zendesk-mcp-server/commit/94a17e52e818415885b31b070e5e4fe8de75b536))
</details>

## [2.21.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.20.2...v2.21.0) (2026-09-11)

### Features

* **auth:** request the read scope alone under --read-only ([#285](https://github.com/fruggr/zendesk-mcp-server/issues/285)) ([485c38e](https://github.com/fruggr/zendesk-mcp-server/commit/485c38eb18550c6cb2b933f76c20410a9b69470d))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#286](https://github.com/fruggr/zendesk-mcp-server/issues/286)) ([9107c02](https://github.com/fruggr/zendesk-mcp-server/commit/9107c02111f76f74ba1e635badf7400755977770))
</details>

## [2.20.2](https://github.com/fruggr/zendesk-mcp-server/compare/v2.20.1...v2.20.2) (2026-09-10)

### Bug Fixes

* cap attachment payloads so an oversized message cannot drop the session ([#282](https://github.com/fruggr/zendesk-mcp-server/issues/282)) ([e6bac49](https://github.com/fruggr/zendesk-mcp-server/commit/e6bac498df90e3938ea853968dc963ffa75b88aa))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **renovate:** batch non-major updates, gate the MCP-surface deps, quarantine security fixes ([#276](https://github.com/fruggr/zendesk-mcp-server/issues/276)) ([48b2f5b](https://github.com/fruggr/zendesk-mcp-server/commit/48b2f5b7f5842f0ef84998fed8a7b10995e3affa))
</details>

## [2.20.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.20.0...v2.20.1) (2026-09-09)

### Performance Improvements

* **zod:** compile schemas at runtime ([#273](https://github.com/fruggr/zendesk-mcp-server/issues/273)) ([9dfb1e5](https://github.com/fruggr/zendesk-mcp-server/commit/9dfb1e5b1de644933612ea5818537487d42121a4))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#272](https://github.com/fruggr/zendesk-mcp-server/issues/272)) ([172dd82](https://github.com/fruggr/zendesk-mcp-server/commit/172dd82c3202017b02b1438d0c3b2b97db92b240))
* **deps:** update dependency @biomejs/biome to v2.5.12 ([#274](https://github.com/fruggr/zendesk-mcp-server/issues/274)) ([2fe3b9c](https://github.com/fruggr/zendesk-mcp-server/commit/2fe3b9c9e5f7ed981bde09b6f1e05be7bd7fe712))
* **deps:** update dependency tsdown to ^0.23.0 ([#275](https://github.com/fruggr/zendesk-mcp-server/issues/275)) ([d445638](https://github.com/fruggr/zendesk-mcp-server/commit/d4456388b2375d22e4c82c0599a002f96af214d9))
</details>

## [2.20.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.19.0...v2.20.0) (2026-09-04)

### Features

* **tickets:** add list_ticket_comments and make truncation advice tool-aware ([#268](https://github.com/fruggr/zendesk-mcp-server/issues/268)) ([f5a062a](https://github.com/fruggr/zendesk-mcp-server/commit/f5a062ad3bad41d02c66738eaa9ecfd071c4ec91))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#252](https://github.com/fruggr/zendesk-mcp-server/issues/252)) ([4c9320a](https://github.com/fruggr/zendesk-mcp-server/commit/4c9320a6e7d2f37317aca0b50d2976d1ee460412))
* **deps:** lock file maintenance ([#254](https://github.com/fruggr/zendesk-mcp-server/issues/254)) ([23e2a1b](https://github.com/fruggr/zendesk-mcp-server/commit/23e2a1b47aaeb030d683ffdb7ae4ac0fd58c2711))
* **deps:** lock file maintenance ([#255](https://github.com/fruggr/zendesk-mcp-server/issues/255)) ([7b5ee94](https://github.com/fruggr/zendesk-mcp-server/commit/7b5ee946df61a79e488033c70af7a7d6ca69b1f4))
* **deps:** lock file maintenance ([#261](https://github.com/fruggr/zendesk-mcp-server/issues/261)) ([07be788](https://github.com/fruggr/zendesk-mcp-server/commit/07be788fa7c8184146aee33ce91c877b76530014))
* **deps:** lock file maintenance ([#269](https://github.com/fruggr/zendesk-mcp-server/issues/269)) ([a41c9e1](https://github.com/fruggr/zendesk-mcp-server/commit/a41c9e1996cf28a198d282b86f88404f58d49590))
* **deps:** lock file maintenance ([#270](https://github.com/fruggr/zendesk-mcp-server/issues/270)) ([dfdc16a](https://github.com/fruggr/zendesk-mcp-server/commit/dfdc16aac37888b1b1356a8179f1ea253a5767ef))
* **deps:** update dependency @biomejs/biome to v2.5.10 ([#253](https://github.com/fruggr/zendesk-mcp-server/issues/253)) ([6488e88](https://github.com/fruggr/zendesk-mcp-server/commit/6488e8801f2c0efc2542fe301c4aa76643f5e156))
* **deps:** update dependency @biomejs/biome to v2.5.11 ([#262](https://github.com/fruggr/zendesk-mcp-server/issues/262)) ([1115e9e](https://github.com/fruggr/zendesk-mcp-server/commit/1115e9e04e0537bdad3402e519a04786426720c6))
* **deps:** update dependency @biomejs/biome to v2.5.9 ([#251](https://github.com/fruggr/zendesk-mcp-server/issues/251)) ([5958501](https://github.com/fruggr/zendesk-mcp-server/commit/595850135be1876019323b43dc054cb24a8f6e89))
* **deps:** update pnpm to v11.23.0 ([#256](https://github.com/fruggr/zendesk-mcp-server/issues/256)) ([0cd550e](https://github.com/fruggr/zendesk-mcp-server/commit/0cd550e5b036ef43fbb1eae3fae992e440c30c65))
* **deps:** update pnpm to v11.24.0 ([#257](https://github.com/fruggr/zendesk-mcp-server/issues/257)) ([9470d62](https://github.com/fruggr/zendesk-mcp-server/commit/9470d62690bc559c966389e1d11684f51e4443bc))
* **deps:** update pnpm to v11.25.0 ([#267](https://github.com/fruggr/zendesk-mcp-server/issues/267)) ([7e08105](https://github.com/fruggr/zendesk-mcp-server/commit/7e08105a73e2e3af2c1a3f88f1af91f954f8cd91))

### Tests

* **utils:** raise src/utils/formatting.ts to zero escaped mutants and put it back under the gate ([#259](https://github.com/fruggr/zendesk-mcp-server/issues/259)) ([bee6b57](https://github.com/fruggr/zendesk-mcp-server/commit/bee6b57d1293035922fa4523746d06ae6df008b4))
</details>

## [2.19.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.18.0...v2.19.0) (2026-08-22)

### Features

* exit when the client disconnects instead of leaking a process ([#249](https://github.com/fruggr/zendesk-mcp-server/issues/249)) ([581c958](https://github.com/fruggr/zendesk-mcp-server/commit/581c958f39d39ecedbe8270b873971e57342def3))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#244](https://github.com/fruggr/zendesk-mcp-server/issues/244)) ([9ff84e4](https://github.com/fruggr/zendesk-mcp-server/commit/9ff84e4dfb618d2cd6d110f19649f0aeda2f8924))
* **deps:** lock file maintenance ([#248](https://github.com/fruggr/zendesk-mcp-server/issues/248)) ([fe65574](https://github.com/fruggr/zendesk-mcp-server/commit/fe655743055444d664615cffb920ccbaa1ab11d7))
* **deps:** update dependency @biomejs/biome to v2.5.8 ([#239](https://github.com/fruggr/zendesk-mcp-server/issues/239)) ([bddd84c](https://github.com/fruggr/zendesk-mcp-server/commit/bddd84c7c15c6a8957ddfff0161c2df5f5475ae8))
* **deps:** update dependency open to v11.0.1 ([#245](https://github.com/fruggr/zendesk-mcp-server/issues/245)) ([e7724f0](https://github.com/fruggr/zendesk-mcp-server/commit/e7724f0f204c894103cee242e1fd9219d86200a5))
* **deps:** update pnpm to v11.22.0 ([#247](https://github.com/fruggr/zendesk-mcp-server/issues/247)) ([840564f](https://github.com/fruggr/zendesk-mcp-server/commit/840564f261abc738db008e29a8a6d993c935a068))
* **deps:** update stryker-js monorepo to v10, and act on what it finds ([#243](https://github.com/fruggr/zendesk-mcp-server/issues/243)) ([abd01bc](https://github.com/fruggr/zendesk-mcp-server/commit/abd01bc730650b9c2d4cc69f49dad39754f7121c)), references [#209](https://github.com/fruggr/zendesk-mcp-server/issues/209)

### Continuous Integration

* correct the cold-run cost, measured instead of extrapolated ([#242](https://github.com/fruggr/zendesk-mcp-server/issues/242)) ([4f86d35](https://github.com/fruggr/zendesk-mcp-server/commit/4f86d3529e838994c7d404e996204a9d1f194d21))
* publish the mutation score to the Stryker dashboard ([#241](https://github.com/fruggr/zendesk-mcp-server/issues/241)) ([ca28fad](https://github.com/fruggr/zendesk-mcp-server/commit/ca28fad04d4288c32d177469f8489fa3692d73fc)), closes [#214](https://github.com/fruggr/zendesk-mcp-server/issues/214)
</details>

## [2.18.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.17.2...v2.18.0) (2026-08-15)

### Features

* **client:** retry transient failures and name network errors ([#236](https://github.com/fruggr/zendesk-mcp-server/issues/236)) ([e9a9331](https://github.com/fruggr/zendesk-mcp-server/commit/e9a9331af1c44d007ede2bd8d2dda2e679525b69))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* **http:** document SSE keep-alive, anti-buffering and session eviction ([#234](https://github.com/fruggr/zendesk-mcp-server/issues/234)) ([21aaa80](https://github.com/fruggr/zendesk-mcp-server/commit/21aaa804b835846d24c10008833b83d12fb0b1da))

### Chores

* **deps:** lock file maintenance ([#237](https://github.com/fruggr/zendesk-mcp-server/issues/237)) ([d2977e0](https://github.com/fruggr/zendesk-mcp-server/commit/d2977e06262b2e1946a81e305e9d8c72ba01a253))
* **deps:** update pnpm to v11.21.0 ([#238](https://github.com/fruggr/zendesk-mcp-server/issues/238)) ([1e317c3](https://github.com/fruggr/zendesk-mcp-server/commit/1e317c375d91ba3473a7787fa3b98daf1c60f669))
* **deps:** update semantic-release monorepo (major) ([#235](https://github.com/fruggr/zendesk-mcp-server/issues/235)) ([bdae569](https://github.com/fruggr/zendesk-mcp-server/commit/bdae5699c0a3f573d967fb2f416cc395a4455683))
* **scripts:** drop the one-shot ground-truth probes now that they have run ([#232](https://github.com/fruggr/zendesk-mcp-server/issues/232)) ([be8cc98](https://github.com/fruggr/zendesk-mcp-server/commit/be8cc982d7a5f7414a1135ab63b58ea03b9503b1))
</details>

## [2.17.2](https://github.com/fruggr/zendesk-mcp-server/compare/v2.17.1...v2.17.2) (2026-08-12)

### Performance Improvements

* **help-center:** classify translation gaps from the listing sideload ([#226](https://github.com/fruggr/zendesk-mcp-server/issues/226)) ([f5b9ce2](https://github.com/fruggr/zendesk-mcp-server/commit/f5b9ce2ce838a35e8629f37c45d0b2b4d5b5589b))

## [2.17.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.17.0...v2.17.1) (2026-08-12)

### Bug Fixes

* **config:** fail loudly on flags and env vars with a missing or empty value ([#218](https://github.com/fruggr/zendesk-mcp-server/issues/218)) ([2813f55](https://github.com/fruggr/zendesk-mcp-server/commit/2813f558ac558f223f34a77961d6d3b7ea0f94ac))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** cut transitive remediation from 14 to 9 days ([#230](https://github.com/fruggr/zendesk-mcp-server/issues/230)) ([828c5de](https://github.com/fruggr/zendesk-mcp-server/commit/828c5ded2fd3376acc732cab4aa1d34c71fdfea5))
</details>

## [2.17.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.16.1...v2.17.0) (2026-08-11)

### Features

* **help-center:** section & category translation tools ([#224](https://github.com/fruggr/zendesk-mcp-server/issues/224)) ([#225](https://github.com/fruggr/zendesk-mcp-server/issues/225)) ([6bbed8e](https://github.com/fruggr/zendesk-mcp-server/commit/6bbed8e2db1e3aa99a2fbc0c20c5aefc72377598))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* humanize the README and its companion docs ([#217](https://github.com/fruggr/zendesk-mcp-server/issues/217)) ([193e8f6](https://github.com/fruggr/zendesk-mcp-server/commit/193e8f6677b7a020fb66c9a439f9d57e5add2a6f))
* refocus the README on why/what and cut the internal redundancy ([#200](https://github.com/fruggr/zendesk-mcp-server/issues/200)) ([b04e642](https://github.com/fruggr/zendesk-mcp-server/commit/b04e64202991cc02b44fb80d2e242606802850b4))

### Chores

* **deps:** lock file maintenance ([#219](https://github.com/fruggr/zendesk-mcp-server/issues/219)) ([25b49da](https://github.com/fruggr/zendesk-mcp-server/commit/25b49dae41f906c1be16143854b5092a501f6e7e))
* **deps:** lock file maintenance ([#220](https://github.com/fruggr/zendesk-mcp-server/issues/220)) ([e238355](https://github.com/fruggr/zendesk-mcp-server/commit/e2383550e274d424a519f5c339effcf17625eaee))
* **deps:** update dependency @biomejs/biome to v2.5.6 ([#204](https://github.com/fruggr/zendesk-mcp-server/issues/204)) ([482e75d](https://github.com/fruggr/zendesk-mcp-server/commit/482e75da064fbd6d16e0aff10e4e133343d8cb0b))
* **deps:** update dependency @biomejs/biome to v2.5.7 ([#227](https://github.com/fruggr/zendesk-mcp-server/issues/227)) ([ce0bdb7](https://github.com/fruggr/zendesk-mcp-server/commit/ce0bdb78ba5e4188e4e1dbb60ad1b38832981a25))
* **deps:** update dependency @modelcontextprotocol/sdk to v1.30.0 ([#201](https://github.com/fruggr/zendesk-mcp-server/issues/201)) ([5689315](https://github.com/fruggr/zendesk-mcp-server/commit/5689315b90db1075bb4bc0a3fa7e6551a89cbdc7))
* **deps:** update pnpm to v11.18.0 ([#216](https://github.com/fruggr/zendesk-mcp-server/issues/216)) ([98ada0d](https://github.com/fruggr/zendesk-mcp-server/commit/98ada0dfa620b10770ae13681567aa2eb473356c))
* **deps:** update pnpm to v11.19.0 ([#221](https://github.com/fruggr/zendesk-mcp-server/issues/221)) ([854fef9](https://github.com/fruggr/zendesk-mcp-server/commit/854fef986156ded7d65248758475df48002c0e2e))
* **deps:** update pnpm to v11.20.0 ([#222](https://github.com/fruggr/zendesk-mcp-server/issues/222)) ([c92be3a](https://github.com/fruggr/zendesk-mcp-server/commit/c92be3abddd0a99e4f1ae9608c21d2ecd98311fb))
* **lint:** check the whole repository, and gate Biome config drift ([#215](https://github.com/fruggr/zendesk-mcp-server/issues/215)) ([1b669c4](https://github.com/fruggr/zendesk-mcp-server/commit/1b669c4084a4771114e2dcedcaf6151a58876e54))

### Tests

* **utils:** add mutation testing, gate PRs on it, and close the assertion gaps it found ([#197](https://github.com/fruggr/zendesk-mcp-server/issues/197)) ([31df70c](https://github.com/fruggr/zendesk-mcp-server/commit/31df70c74cd124a0dab90cb15f272385722aa478))

### Continuous Integration

* push the release commit with a GitHub App token ([#229](https://github.com/fruggr/zendesk-mcp-server/issues/229)) ([e98acd4](https://github.com/fruggr/zendesk-mcp-server/commit/e98acd47eb872e23b9c3bd1e06532d62f1b06c94))
</details>

## [2.16.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.16.0...v2.16.1) (2026-08-03)

### Bug Fixes

* **logger:** stop a circular field from crashing the caller ([#199](https://github.com/fruggr/zendesk-mcp-server/issues/199)) ([9ffa008](https://github.com/fruggr/zendesk-mcp-server/commit/9ffa00897187b3109075f8f9cdbeb6d36ee01f49))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **build:** trim build dependencies and drop the empty d.ts ([#196](https://github.com/fruggr/zendesk-mcp-server/issues/196)) ([1302fcc](https://github.com/fruggr/zendesk-mcp-server/commit/1302fcc486651dec97b4de66e15128f2b94a22df))
* **deps:** lock file maintenance ([#195](https://github.com/fruggr/zendesk-mcp-server/issues/195)) ([6a085d9](https://github.com/fruggr/zendesk-mcp-server/commit/6a085d97f0613b36fa0fd8f9d485a1f7ef66748e))
* **deps:** update pnpm to v11.17.0 ([#194](https://github.com/fruggr/zendesk-mcp-server/issues/194)) ([8951c29](https://github.com/fruggr/zendesk-mcp-server/commit/8951c293a7acdfe1619ded5c7a965f2176c0ae27))
* **lint:** widen the Biome rule set, and clear what stood in the way ([#188](https://github.com/fruggr/zendesk-mcp-server/issues/188)) ([a44a48e](https://github.com/fruggr/zendesk-mcp-server/commit/a44a48e09556fbbc8dad40de2f918a8a21b76b75))
</details>

## [2.16.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.15.0...v2.16.0) (2026-07-30)

### Features

* **help-center:** expose promoted articles as pull-only MCP resources ([#170](https://github.com/fruggr/zendesk-mcp-server/issues/170)) ([b676695](https://github.com/fruggr/zendesk-mcp-server/commit/b67669512023257df4702ee8e9750d8b5240b06b))

## [2.15.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.14.2...v2.15.0) (2026-07-30)

### Features

* make the Help Center resource URI scheme configurable (param --hc-resource-scheme) ([#173](https://github.com/fruggr/zendesk-mcp-server/issues/173)) ([25d8fbb](https://github.com/fruggr/zendesk-mcp-server/commit/25d8fbbb283debc73696d8033f3d8467e424284a))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* fix a stale harness pointer and drop AGENTS.md's directory tour ([#184](https://github.com/fruggr/zendesk-mcp-server/issues/184)) ([137fe0f](https://github.com/fruggr/zendesk-mcp-server/commit/137fe0f973e521921821e4ddd52387121df55f02))

### Chores

* **build:** make install and build work on Android/Termux ([#189](https://github.com/fruggr/zendesk-mcp-server/issues/189)) ([3157d04](https://github.com/fruggr/zendesk-mcp-server/commit/3157d04f78b60ac823530e1179fd076f28a88127))
* **deps:** lock file maintenance ([#179](https://github.com/fruggr/zendesk-mcp-server/issues/179)) ([aecfca0](https://github.com/fruggr/zendesk-mcp-server/commit/aecfca0c02bababc6455caee49207b022dab95b1))
* **deps:** update actions/setup-node action to v7 ([#182](https://github.com/fruggr/zendesk-mcp-server/issues/182)) ([113ee6b](https://github.com/fruggr/zendesk-mcp-server/commit/113ee6b5925cec0c2b1faa97cd05699aac58db06))
* **deps:** update conventional-changelog-conventionalcommits to v10 with a writer 9 override ([#181](https://github.com/fruggr/zendesk-mcp-server/issues/181)) ([5683dc9](https://github.com/fruggr/zendesk-mcp-server/commit/5683dc9ea323f69284a5529690bec4ec9a631a4f))
* **deps:** update dependency @biomejs/biome to v2.5.5 ([#190](https://github.com/fruggr/zendesk-mcp-server/issues/190)) ([988026b](https://github.com/fruggr/zendesk-mcp-server/commit/988026b9c60cd37f5ae4be1e329207470fe0acf5))
* **deps:** update pnpm to v11.13.1 ([#178](https://github.com/fruggr/zendesk-mcp-server/issues/178)) ([239602a](https://github.com/fruggr/zendesk-mcp-server/commit/239602a187ba6eedd334a86004064384423a674c))
* **deps:** update pnpm to v11.14.0 ([#180](https://github.com/fruggr/zendesk-mcp-server/issues/180)) ([c82b709](https://github.com/fruggr/zendesk-mcp-server/commit/c82b70920f8b7b88453a030bd48aaaf42820a223))
* **deps:** update pnpm to v11.15.0 ([#185](https://github.com/fruggr/zendesk-mcp-server/issues/185)) ([36c398d](https://github.com/fruggr/zendesk-mcp-server/commit/36c398d10fe798975c41b8bc63e55f247e0bc8af))
* **deps:** update pnpm to v11.15.1 ([#187](https://github.com/fruggr/zendesk-mcp-server/issues/187)) ([3219b1c](https://github.com/fruggr/zendesk-mcp-server/commit/3219b1cf0655c6761eef7b9e47311e341c359467))
* **deps:** update pnpm to v11.16.0 ([#192](https://github.com/fruggr/zendesk-mcp-server/issues/192)) ([f2523a4](https://github.com/fruggr/zendesk-mcp-server/commit/f2523a4694976f75e5dcad97ea08e78237ad29be))
* **lint:** improve Biome check on Android/Proot plateform ([#183](https://github.com/fruggr/zendesk-mcp-server/issues/183)) ([eb35571](https://github.com/fruggr/zendesk-mcp-server/commit/eb35571f5666869be86cea131aff1153c03ec783))
* **lint:** lint on edit, format at pre-commit ([#186](https://github.com/fruggr/zendesk-mcp-server/issues/186)) ([ea78dd5](https://github.com/fruggr/zendesk-mcp-server/commit/ea78dd51ebc8ea0009b2239dd6a3c2c2ca87555f))
* **lint:** run Biome through a shim so it works on Android/Termux ([#191](https://github.com/fruggr/zendesk-mcp-server/issues/191)) ([15abae9](https://github.com/fruggr/zendesk-mcp-server/commit/15abae94a438344d288b801b7ff1f95d3f5089ef))
</details>

## [2.14.2](https://github.com/fruggr/zendesk-mcp-server/compare/v2.14.1...v2.14.2) (2026-07-22)

### Bug Fixes

* **typecheck:** run native TS 7 under PRoot by un-hardlinking its inputs ([#176](https://github.com/fruggr/zendesk-mcp-server/issues/176)) ([093651d](https://github.com/fruggr/zendesk-mcp-server/commit/093651d64c81b503202cb808f84e9fce715a190a))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update actions/github-script action to v9 ([#175](https://github.com/fruggr/zendesk-mcp-server/issues/175)) ([db735ff](https://github.com/fruggr/zendesk-mcp-server/commit/db735ff44b75f4916751ecf488381ea28c83e74d))
* **deps:** update dependency @biomejs/biome to v2.5.4 ([#177](https://github.com/fruggr/zendesk-mcp-server/issues/177)) ([6e242ba](https://github.com/fruggr/zendesk-mcp-server/commit/6e242bae9387d050ade879abd1347fdb445bbea3))
* **renovate:** constrain the typescript-legacy alias to the 6.x line ([#172](https://github.com/fruggr/zendesk-mcp-server/issues/172)) ([f0e5553](https://github.com/fruggr/zendesk-mcp-server/commit/f0e55531dbbfba53c7237d49a371ff0ae0f9f6d6))
</details>

## [2.14.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.14.0...v2.14.1) (2026-07-19)

### Bug Fixes

* **typecheck:** fall back to JS TypeScript 6 where native tsgo can't run ([#171](https://github.com/fruggr/zendesk-mcp-server/issues/171)) ([7dc1195](https://github.com/fruggr/zendesk-mcp-server/commit/7dc11956e19c89ee157e993da6d451434c19f38b))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#168](https://github.com/fruggr/zendesk-mcp-server/issues/168)) ([6fafc94](https://github.com/fruggr/zendesk-mcp-server/commit/6fafc94460edb0b30985fa559fcb5c7b18333eb6))
* **deps:** update dependency typescript to v7 ([#151](https://github.com/fruggr/zendesk-mcp-server/issues/151)) ([2086d17](https://github.com/fruggr/zendesk-mcp-server/commit/2086d1727ba4ef65cff45f33a726fb0605f9ec17))
* **deps:** update pnpm to v11.11.0 ([#167](https://github.com/fruggr/zendesk-mcp-server/issues/167)) ([cb06bad](https://github.com/fruggr/zendesk-mcp-server/commit/cb06bad1d174ffd5ac5451d8a50185e01c139838))
</details>

## [2.14.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.13.0...v2.14.0) (2026-07-17)

### Features

* **help-center:** disambiguate compare_translations status ([#135](https://github.com/fruggr/zendesk-mcp-server/issues/135)) ([#166](https://github.com/fruggr/zendesk-mcp-server/issues/166)) ([5aab8dd](https://github.com/fruggr/zendesk-mcp-server/commit/5aab8dd7a9b78a5cb965ec44527aeaab51c35d0e))

## [2.13.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.12.2...v2.13.0) (2026-07-16)

### Features

* **help_center:** add reorder_article tool ([#159](https://github.com/fruggr/zendesk-mcp-server/issues/159)) ([9b019bf](https://github.com/fruggr/zendesk-mcp-server/commit/9b019bf7c19fc296e5020666cbae21cee47d392a))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update @biomejs/biome to v2.5.3 and fix new lint errors ([#165](https://github.com/fruggr/zendesk-mcp-server/issues/165)) ([177362e](https://github.com/fruggr/zendesk-mcp-server/commit/177362e3e0e9ee1cc8a6903c8e12529c4bfcd6f0))
</details>

## [2.12.2](https://github.com/fruggr/zendesk-mcp-server/compare/v2.12.1...v2.12.2) (2026-07-15)

### Bug Fixes

* **help-center:** cap list_content_tags page size at the endpoint limit of 30 ([#164](https://github.com/fruggr/zendesk-mcp-server/issues/164)) ([c999dfd](https://github.com/fruggr/zendesk-mcp-server/commit/c999dfd651b22feefe0045a6bdb51fdd49937c81))

## [2.12.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.12.0...v2.12.1) (2026-07-15)

### Bug Fixes

* **help-center:** degrade topology gracefully when Guide-admin endpoints 403 ([#163](https://github.com/fruggr/zendesk-mcp-server/issues/163)) ([eb172f2](https://github.com/fruggr/zendesk-mcp-server/commit/eb172f273223511a8bb330f423da08d246929184))

## [2.12.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.11.0...v2.12.0) (2026-07-13)

### Features

* **tickets:** add get_ticket_history for a ticket's change timeline ([#157](https://github.com/fruggr/zendesk-mcp-server/issues/157)) ([69cd8cd](https://github.com/fruggr/zendesk-mcp-server/commit/69cd8cd29fa8605ae3e266dcdca3e06b89e160aa))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* require closing keyword to auto-close issues on merge ([#153](https://github.com/fruggr/zendesk-mcp-server/issues/153)) ([ad94712](https://github.com/fruggr/zendesk-mcp-server/commit/ad94712de76a0dc3027c9418e1b2581a62fb9ef7))

### Chores

* add guardrails against duplicate issue work ([#149](https://github.com/fruggr/zendesk-mcp-server/issues/149)) ([b711de2](https://github.com/fruggr/zendesk-mcp-server/commit/b711de27828c93c493d7eb812ee7e9f16216c20f))
* allow in-session tool hot-reload with --dev mode ([#154](https://github.com/fruggr/zendesk-mcp-server/issues/154)) ([99a1cac](https://github.com/fruggr/zendesk-mcp-server/commit/99a1caca61886eaaa0863c15b0586bcf75727ed9))
* **deps:** update pnpm to v11.10.0 ([#148](https://github.com/fruggr/zendesk-mcp-server/issues/148)) ([5cc107a](https://github.com/fruggr/zendesk-mcp-server/commit/5cc107af97becb89802523db5eff4a489560dc7c))
</details>

## [2.11.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.10.0...v2.11.0) (2026-07-11)

### Features

* **tickets:** Views access — list_views + get_view_tickets ([#121](https://github.com/fruggr/zendesk-mcp-server/issues/121)) ([#146](https://github.com/fruggr/zendesk-mcp-server/issues/146)) ([4db7405](https://github.com/fruggr/zendesk-mcp-server/commit/4db7405dea883dc0332fb57e1d747cc0e763c63e))

## [2.10.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.9.0...v2.10.0) (2026-07-11)

### Features

* **tickets:** add list_macros and apply_macro tools ([#120](https://github.com/fruggr/zendesk-mcp-server/issues/120)) ([#145](https://github.com/fruggr/zendesk-mcp-server/issues/145)) ([bd40dc6](https://github.com/fruggr/zendesk-mcp-server/commit/bd40dc640eb33c06ebe944ed69ada31be305e69b))

## [2.9.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.8.0...v2.9.0) (2026-07-10)

### Features

* **tickets:** add read-only list_ticket_fields tool ([#143](https://github.com/fruggr/zendesk-mcp-server/issues/143)) ([4c9563f](https://github.com/fruggr/zendesk-mcp-server/commit/4c9563f836f30f1a5887bb7476261397b8578342))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* lead npm description with the differentiator, fit npm snippet budget ([#139](https://github.com/fruggr/zendesk-mcp-server/issues/139)) ([b1673c9](https://github.com/fruggr/zendesk-mcp-server/commit/b1673c99f5c85c2b823c64c074ee5a360b11faf5))

### Chores

* **deps:** lock file maintenance ([#144](https://github.com/fruggr/zendesk-mcp-server/issues/144)) ([86e4660](https://github.com/fruggr/zendesk-mcp-server/commit/86e46609e2e2788d81b0496fa09bee9a651f8053))

### Continuous Integration

* version-control server.json, sync its version at release ([#142](https://github.com/fruggr/zendesk-mcp-server/issues/142)) ([71fd510](https://github.com/fruggr/zendesk-mcp-server/commit/71fd5107a6850e9ae5fa077f04d508af8e1d8e09))
</details>

## [2.8.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.7.0...v2.8.0) (2026-07-08)

### Features

* **help-center:** add archive_article tool ([#133](https://github.com/fruggr/zendesk-mcp-server/issues/133)) ([#136](https://github.com/fruggr/zendesk-mcp-server/issues/136)) ([a23d36e](https://github.com/fruggr/zendesk-mcp-server/commit/a23d36ef9a24945d68c7c1115743bdec37fca995))

## [2.7.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.6.1...v2.7.0) (2026-07-08)

### Features

* **help-center:** paginate and filter list_content_tags ([#132](https://github.com/fruggr/zendesk-mcp-server/issues/132)) ([#137](https://github.com/fruggr/zendesk-mcp-server/issues/137)) ([ae5c7bb](https://github.com/fruggr/zendesk-mcp-server/commit/ae5c7bb6eec8515f1c352eb805a7ee06c65fabb5))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* restructure README + extract reference docs + surface multimodal attachments ([#131](https://github.com/fruggr/zendesk-mcp-server/issues/131)) ([d2e17a9](https://github.com/fruggr/zendesk-mcp-server/commit/d2e17a9e6ad0d1bd7ef1bc2f4ab30dbd0c80fda1))

### Chores

* **deps:** update dependency @biomejs/biome to v2.5.2 ([#138](https://github.com/fruggr/zendesk-mcp-server/issues/138)) ([d120906](https://github.com/fruggr/zendesk-mcp-server/commit/d1209066fb7939c44db580bc340370ce260bf782))
</details>

## [2.6.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.6.0...v2.6.1) (2026-07-05)

### Bug Fixes

* **tools:** state outcomes on article write tools and harden the quality gate ([#130](https://github.com/fruggr/zendesk-mcp-server/issues/130)) ([8e75dfd](https://github.com/fruggr/zendesk-mcp-server/commit/8e75dfd238dc9cc874d1b045e817ff2508fbcc84))

## [2.6.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.5.0...v2.6.0) (2026-07-05)

### Features

* **tools:** sharpen 28 tool definitions so agents call them correctly first time ([#117](https://github.com/fruggr/zendesk-mcp-server/issues/117)) ([40a0c70](https://github.com/fruggr/zendesk-mcp-server/commit/40a0c70cb2e316d737a2a539bf6398a17419c6fb))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **coderabbit:** align tool-review rubric with Glama's published TDQS ([#129](https://github.com/fruggr/zendesk-mcp-server/issues/129)) ([e7ab3dd](https://github.com/fruggr/zendesk-mcp-server/commit/e7ab3dd6274e4c4ed9a4dc39bee107b7b8317962))
* **coderabbit:** review src/tools against the Glama quality rubric ([#128](https://github.com/fruggr/zendesk-mcp-server/issues/128)) ([5ae6b40](https://github.com/fruggr/zendesk-mcp-server/commit/5ae6b40ace1e44520fd5bb63224b44b3e93d130b))
* **deps:** lock file maintenance ([#112](https://github.com/fruggr/zendesk-mcp-server/issues/112)) ([b2a4db3](https://github.com/fruggr/zendesk-mcp-server/commit/b2a4db3d785019df09dce7219a03ec1948b945c4))
</details>

## [2.5.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.4.0...v2.5.0) (2026-07-02)

### Features

* **tickets:** attach files to comments and notes via the Uploads API ([#110](https://github.com/fruggr/zendesk-mcp-server/issues/110)) ([5865835](https://github.com/fruggr/zendesk-mcp-server/commit/586583559123dee2d3c3639e174e06a33246e0d1))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* **agents:** spell out the Glama criteria and no-regression rule for tools ([#111](https://github.com/fruggr/zendesk-mcp-server/issues/111)) ([aa8164c](https://github.com/fruggr/zendesk-mcp-server/commit/aa8164c8293fab79466e02ddf23399092f9284f2))
* feature-oriented descriptions (registry, npm, README) ([#109](https://github.com/fruggr/zendesk-mcp-server/issues/109)) ([0354afc](https://github.com/fruggr/zendesk-mcp-server/commit/0354afc42f3808b4131cb5139a3fb5d5ac090133))

### Chores

* **deps:** update pnpm to v11.9.0 ([#108](https://github.com/fruggr/zendesk-mcp-server/issues/108)) ([41e69aa](https://github.com/fruggr/zendesk-mcp-server/commit/41e69aaaf1607a8d76f16fb3aba2e0f0ff848910))
</details>

## [2.4.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.3.1...v2.4.0) (2026-06-30)

### Features

* publish to the official MCP registry on release ([#105](https://github.com/fruggr/zendesk-mcp-server/issues/105)) ([eb08049](https://github.com/fruggr/zendesk-mcp-server/commit/eb080494a1212aace5369e39ddcfa80324961e59))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update dependency @biomejs/biome to v2.5.1 ([#107](https://github.com/fruggr/zendesk-mcp-server/issues/107)) ([dbab4ff](https://github.com/fruggr/zendesk-mcp-server/commit/dbab4ffaf25a883aaba0cf67d3f488644bc9f7fc))

### Tests

* **release:** guard conventionalcommits preset rendering against breaking majors ([#104](https://github.com/fruggr/zendesk-mcp-server/issues/104)) ([a61f143](https://github.com/fruggr/zendesk-mcp-server/commit/a61f1438895140963d1e08e5a5c28bf08c73ba99))
</details>

## [2.3.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.3.0...v2.3.1) (2026-06-27)

### Bug Fixes

* reject unknown tool params and fix list pagination footer ([#100](https://github.com/fruggr/zendesk-mcp-server/issues/100)) ([#102](https://github.com/fruggr/zendesk-mcp-server/issues/102)) ([b5c7aa9](https://github.com/fruggr/zendesk-mcp-server/commit/b5c7aa970655cc2c87cfc5eb39629aceb0b935e2))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#99](https://github.com/fruggr/zendesk-mcp-server/issues/99)) ([97849fe](https://github.com/fruggr/zendesk-mcp-server/commit/97849feb202da7c2c075210ba45eb989877ad45a))
* **deps:** update actions/checkout action to v7 ([#101](https://github.com/fruggr/zendesk-mcp-server/issues/101)) ([d805dd5](https://github.com/fruggr/zendesk-mcp-server/commit/d805dd5382eeddb8d40f253dc7ba868b5e65f39d))
* **deps:** update dependency @biomejs/biome to v2.5.0 ([#95](https://github.com/fruggr/zendesk-mcp-server/issues/95)) ([7d17d32](https://github.com/fruggr/zendesk-mcp-server/commit/7d17d3253454ee54c3ae761ff7492b959c083974))
* **deps:** update pnpm to v11.7.0 ([#96](https://github.com/fruggr/zendesk-mcp-server/issues/96)) ([3be769b](https://github.com/fruggr/zendesk-mcp-server/commit/3be769b572158dfecbc1341df4d3cb472bdaafa3))
* **deps:** update pnpm to v11.8.0 ([#98](https://github.com/fruggr/zendesk-mcp-server/issues/98)) ([75726ad](https://github.com/fruggr/zendesk-mcp-server/commit/75726ad2a798e24ca319ae94b7c5bb92a13b7a5c))
* **lint:** enable a conservative set of new Biome 2.5 rules ([#97](https://github.com/fruggr/zendesk-mcp-server/issues/97)) ([ec8789e](https://github.com/fruggr/zendesk-mcp-server/commit/ec8789e3b2f064786490f72e602ad5a3ea6eea5b))
</details>

## [2.3.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.2.0...v2.3.0) (2026-06-19)

### Features

* surface live SLA state on tickets and add list_sla_policies ([#93](https://github.com/fruggr/zendesk-mcp-server/issues/93)) ([e428b2b](https://github.com/fruggr/zendesk-mcp-server/commit/e428b2b62f9b0bc3f237e82c5f99c1bc60efebda))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* lead README with the assistant experience (M365 Copilot vocabulary) ([#90](https://github.com/fruggr/zendesk-mcp-server/issues/90)) ([19b98e6](https://github.com/fruggr/zendesk-mcp-server/commit/19b98e6560f698635810587b6fe795e83e213537))

### Chores

* **deps:** update pnpm to v11.5.3 ([#91](https://github.com/fruggr/zendesk-mcp-server/issues/91)) ([62f058c](https://github.com/fruggr/zendesk-mcp-server/commit/62f058c3f7d4827e28016df55ef4f70afe1527dd))
* **deps:** update pnpm to v11.6.0 ([#94](https://github.com/fruggr/zendesk-mcp-server/issues/94)) ([9b7f8c6](https://github.com/fruggr/zendesk-mcp-server/commit/9b7f8c6f1f2ef355baa05c9dc06adccb80b98c7e))
</details>

## [2.2.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.1.0...v2.2.0) (2026-06-14)

### Features

* **auth:** refresh OAuth tokens proactively and in the background ([#88](https://github.com/fruggr/zendesk-mcp-server/issues/88)) ([72859a3](https://github.com/fruggr/zendesk-mcp-server/commit/72859a3b5bd6160eed9c1e91899b1f1126297b8f))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* fix language hook false positives on typographic chars ([#87](https://github.com/fruggr/zendesk-mcp-server/issues/87)) ([1db8a07](https://github.com/fruggr/zendesk-mcp-server/commit/1db8a077276dce57631cb4632fcbb3f7543f39fe))
* generalize AI assistant wording on OAuth success page ([#89](https://github.com/fruggr/zendesk-mcp-server/issues/89)) ([0fccac1](https://github.com/fruggr/zendesk-mcp-server/commit/0fccac1d8b39558a7aea052c3d6c570f5963003c))
</details>

## [2.1.0](https://github.com/fruggr/zendesk-mcp-server/compare/v2.0.1...v2.1.0) (2026-06-13)

### Features

* **help-center:** expose structural topology via instructions + resource ([#83](https://github.com/fruggr/zendesk-mcp-server/issues/83)) ([9aad9a9](https://github.com/fruggr/zendesk-mcp-server/commit/9aad9a979366785b45332b51a2efedace4c666c2))

## [2.0.1](https://github.com/fruggr/zendesk-mcp-server/compare/v2.0.0...v2.0.1) (2026-06-13)

### Bug Fixes

* **tools:** enrich descriptions and parameters of low-scoring tools ([#85](https://github.com/fruggr/zendesk-mcp-server/issues/85)) ([7e63159](https://github.com/fruggr/zendesk-mcp-server/commit/7e6315970a4e4f170952717d5698cca42a876cbc))

## [2.0.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.9.1...v2.0.0) (2026-06-13)

### ⚠ BREAKING CHANGES

* OAuth-only (local + remote), drop static API-token auth (#84)

### Features

* OAuth-only (local + remote), drop static API-token auth ([#84](https://github.com/fruggr/zendesk-mcp-server/issues/84)) ([486c15a](https://github.com/fruggr/zendesk-mcp-server/commit/486c15a2056ca7cab32d1ae74199e218cea98e31))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* disable Claude co-author attribution in commits and PRs ([#82](https://github.com/fruggr/zendesk-mcp-server/issues/82)) ([0342f34](https://github.com/fruggr/zendesk-mcp-server/commit/0342f346dd4bbde84a10d6c04c14a55767d61f6f))
</details>

## [1.9.1](https://github.com/fruggr/zendesk-mcp-server/compare/v1.9.0...v1.9.1) (2026-06-12)

### Bug Fixes

* send content_tag wrapper when creating Guide content tags ([#81](https://github.com/fruggr/zendesk-mcp-server/issues/81)) ([db38a80](https://github.com/fruggr/zendesk-mcp-server/commit/db38a80f4ac3b677db4f892774b3a3db77587232))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#78](https://github.com/fruggr/zendesk-mcp-server/issues/78)) ([f9a3d36](https://github.com/fruggr/zendesk-mcp-server/commit/f9a3d36a1389647fbc874bd370ed329bdef06d2e))
* **deps:** update pnpm to v11.5.2 ([#80](https://github.com/fruggr/zendesk-mcp-server/issues/80)) ([9ddd3b1](https://github.com/fruggr/zendesk-mcp-server/commit/9ddd3b172662356b095b3efc2f002ceda5bd9630))
</details>

## [1.9.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.8.0...v1.9.0) (2026-06-10)

### Features

* remote MCP deployment with per-user OAuth 2.1 PKCE ([#40](https://github.com/fruggr/zendesk-mcp-server/issues/40)) ([5de1dfe](https://github.com/fruggr/zendesk-mcp-server/commit/5de1dfe50eb0a5bb0519392aafdfd7f334f31976))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** update pnpm to v11.5.1 ([#76](https://github.com/fruggr/zendesk-mcp-server/issues/76)) ([c085dfa](https://github.com/fruggr/zendesk-mcp-server/commit/c085dfa8817a86de2d4585a97e5026d2306729a1))
</details>

## [1.8.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.7.0...v1.8.0) (2026-06-08)

### Features

* **auth:** persist OAuth token to disk, refresh, and make callback port configurable ([#75](https://github.com/fruggr/zendesk-mcp-server/issues/75)) ([0c2ca18](https://github.com/fruggr/zendesk-mcp-server/commit/0c2ca18b021146df9ac945281a2ec41b97475daf))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* add worktrunk hook to pull and install deps on worktree switch ([6a207b8](https://github.com/fruggr/zendesk-mcp-server/commit/6a207b87be631b51b67f4609408314e86ebdb397))
</details>

## [1.7.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.6.0...v1.7.0) (2026-06-07)

### Features

* **auth:** show countdown on OAuth success page before auto-close ([#74](https://github.com/fruggr/zendesk-mcp-server/issues/74)) ([f3caf03](https://github.com/fruggr/zendesk-mcp-server/commit/f3caf034e715ebd86a9a1878475fd1dc374fb977))

## [1.6.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.5.0...v1.6.0) (2026-06-07)

### Features

* **annotations:** expose accurate hints to MCP clients ([#53](https://github.com/fruggr/zendesk-mcp-server/issues/53)) ([566d6af](https://github.com/fruggr/zendesk-mcp-server/commit/566d6afc1237999d125b14e7f61674b2de87bf3b))

## [1.5.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.4.1...v1.5.0) (2026-06-06)

### Features

* **auth:** non-blocking OAuth with the sign-in URL surfaced in the tool response ([#63](https://github.com/fruggr/zendesk-mcp-server/issues/63)) ([2b9ea03](https://github.com/fruggr/zendesk-mcp-server/commit/2b9ea0351d60af41ab15e08a6fce36f3c7bb2d69))

## [1.4.1](https://github.com/fruggr/zendesk-mcp-server/compare/v1.4.0...v1.4.1) (2026-06-06)

### Bug Fixes

* **auth:** escape reflected values in OAuth callback HTML responses ([#73](https://github.com/fruggr/zendesk-mcp-server/issues/73)) ([6432d8f](https://github.com/fruggr/zendesk-mcp-server/commit/6432d8fe40414ec344804fb13390dc217dc68fec))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Documentation

* add trust badges to README ([#70](https://github.com/fruggr/zendesk-mcp-server/issues/70)) ([73e859f](https://github.com/fruggr/zendesk-mcp-server/commit/73e859f7e08a2fd587426dc1e5120eb042135e3d))
* harden marketing & discoverability surface ([#71](https://github.com/fruggr/zendesk-mcp-server/issues/71)) ([8009392](https://github.com/fruggr/zendesk-mcp-server/commit/800939216922f868de71bf642fde387f09df5c91))
* slim AGENTS.md down to an agent-focused guide ([#68](https://github.com/fruggr/zendesk-mcp-server/issues/68)) ([29064f8](https://github.com/fruggr/zendesk-mcp-server/commit/29064f82c40298f827586908bbf4071805ae7585))

### Chores

* add glama.json to claim MCP server maintainership ([#69](https://github.com/fruggr/zendesk-mcp-server/issues/69)) ([c47ab27](https://github.com/fruggr/zendesk-mcp-server/commit/c47ab273e546634f6f38b8885cf726bd12b1bd89))
* **deps:** lock file maintenance ([#64](https://github.com/fruggr/zendesk-mcp-server/issues/64)) ([5bfb1d3](https://github.com/fruggr/zendesk-mcp-server/commit/5bfb1d3f7bdde885f772ca6a0a9769d631af83e1))
* **deps:** update pnpm to v11.5.0 ([#67](https://github.com/fruggr/zendesk-mcp-server/issues/67)) ([637c90b](https://github.com/fruggr/zendesk-mcp-server/commit/637c90b4d95476e287b03a0219bcc53e6b740bc2))
* **renovate:** clear lockFileMaintenance minimumReleaseAge dashboard warning ([#65](https://github.com/fruggr/zendesk-mcp-server/issues/65)) ([3b42309](https://github.com/fruggr/zendesk-mcp-server/commit/3b42309e543625204886756504fad9dc26eb9894))
* resolve Biome warnings and harden lint setup ([#66](https://github.com/fruggr/zendesk-mcp-server/issues/66)) ([c0612c3](https://github.com/fruggr/zendesk-mcp-server/commit/c0612c3f41513446a3150f2b7e32dfb2edf0cfc8))
</details>

## [1.4.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.3.0...v1.4.0) (2026-06-04)

### Features

* **auth:** add structured logging to diagnose the OAuth browser flow ([#62](https://github.com/fruggr/zendesk-mcp-server/issues/62)) ([797292c](https://github.com/fruggr/zendesk-mcp-server/commit/797292cc0a33705ea1fd6636ccf68e68c3b6e8e6))

## [1.3.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.2.0...v1.3.0) (2026-06-04)

### Features

* **dev:** enable live testing of the MCP server on a branch ([#54](https://github.com/fruggr/zendesk-mcp-server/issues/54)) ([a19a531](https://github.com/fruggr/zendesk-mcp-server/commit/a19a53162da359a769bab6dc8f34951ac59588e0))

## [1.2.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.1.3...v1.2.0) (2026-06-04)

### Features

* **help-center:** expose article sort position on update_article ([#61](https://github.com/fruggr/zendesk-mcp-server/issues/61)) ([04f899c](https://github.com/fruggr/zendesk-mcp-server/commit/04f899cbb4cbb78ba7f8139f5abcc1ef607a02b5))

<details>
<summary>🔧 Internal changes (chore, ci, build, refactor, tests, docs…)</summary>

### Chores

* **deps:** lock file maintenance ([#49](https://github.com/fruggr/zendesk-mcp-server/issues/49)) ([c5145d0](https://github.com/fruggr/zendesk-mcp-server/commit/c5145d02332c315a9f4a222f7fd72251dcd30ed9))
* **deps:** update pnpm to v11.4.0 ([#59](https://github.com/fruggr/zendesk-mcp-server/issues/59)) ([138d8eb](https://github.com/fruggr/zendesk-mcp-server/commit/138d8ebbe01b32ea89f18fff53f3537be9ca61d6))

### Continuous Integration

* **release:** fold non-triggering commit types into a collapsed notes section ([#58](https://github.com/fruggr/zendesk-mcp-server/issues/58)) ([5050510](https://github.com/fruggr/zendesk-mcp-server/commit/5050510b6c7ec83e98b3e5bab8aba43934682d38))
</details>

## [1.1.3](https://github.com/fruggr/zendesk-mcp-server/compare/v1.1.2...v1.1.3) (2026-05-31)

### Bug Fixes

* **renovate:** make the supply-chain delay policy coherent (lockfile + security) ([#55](https://github.com/fruggr/zendesk-mcp-server/issues/55)) ([f54d7b2](https://github.com/fruggr/zendesk-mcp-server/commit/f54d7b2847439851deb32e354a7a0f00caca1a36))

## [1.1.2](https://github.com/fruggr/zendesk-mcp-server/compare/v1.1.1...v1.1.2) (2026-05-24)

### Bug Fixes

* **security:** patch transitive vulns + enable Renovate lockfile maintenance ([#26](https://github.com/fruggr/zendesk-mcp-server/issues/26)) ([cd49c00](https://github.com/fruggr/zendesk-mcp-server/commit/cd49c0069a5f6a1df37d5613db99eb6986a965f5))

## [1.1.1](https://github.com/fruggr/zendesk-mcp-server/compare/v1.1.0...v1.1.1) (2026-05-21)

### Bug Fixes

* **ci:** upgrade npm to support OIDC Trusted Publishing + recover v1.1.0 ([#16](https://github.com/fruggr/zendesk-mcp-server/issues/16)) ([5314cfd](https://github.com/fruggr/zendesk-mcp-server/commit/5314cfd31d4c2d561e2c533e4d58342894c8d4a1)), closes [#10](https://github.com/fruggr/zendesk-mcp-server/issues/10)

## [1.1.0](https://github.com/fruggr/zendesk-mcp-server/compare/v1.0.0...v1.1.0) (2026-05-18)

### Features

* **tickets:** add get_ticket_attachments tool ([#13](https://github.com/fruggr/zendesk-mcp-server/issues/13)) ([3eef08c](https://github.com/fruggr/zendesk-mcp-server/commit/3eef08c29da601eba2bb7e34f9f314ce4a872b79))

## 1.0.0 (2026-04-24)

### ⚠ BREAKING CHANGES

* package name changed from
`@digital4better/zendesk-mcp-server` to `@fruggr/zendesk-mcp-server`.
Install paths that used the GitHub source
(`github:fruggr/zendesk-mcp-server`) must switch to
`@fruggr/zendesk-mcp-server` on npm. The `prepare` script was removed;
builds on install are no longer triggered — use `pnpm build`
explicitly in development workflows.

### Features

* add content tags, labels, user segments, attachments tools and enrich article create/update ([285e45d](https://github.com/fruggr/zendesk-mcp-server/commit/285e45d5fe464047bf2cc6598c8cd520fcbd223e))
* add permission_group_id to create_article and list_permission_groups tool ([df89569](https://github.com/fruggr/zendesk-mcp-server/commit/df895696affdcf965dfeb6957d105f68b84e1cc0))
* **help-center:** add section-based article editing ([fd66f9c](https://github.com/fruggr/zendesk-mcp-server/commit/fd66f9c7a0de57a510fa22f58b25885c5318b43a))
* **help-center:** nudge LLMs toward section-scoped article tools ([7abf308](https://github.com/fruggr/zendesk-mcp-server/commit/7abf308093b75b74ebbb2af980b2d22298b35819))
* publish to npm under [@fruggr](https://github.com/fruggr) with automated semantic-release ([972ae68](https://github.com/fruggr/zendesk-mcp-server/commit/972ae68ca7d3ade1700da6496082673cb53da1fd))

### Bug Fixes

* **auth:** use `open` package for cross-platform browser launch ([65ca70f](https://github.com/fruggr/zendesk-mcp-server/commit/65ca70f968f3b8efa80a20f3f7e00822a6891fa2))
* **ci:** bump release workflow to node 22 for semantic-release ([85ecadc](https://github.com/fruggr/zendesk-mcp-server/commit/85ecadcd6e485c65c00b838e4eb638f71714ba71))
* **ci:** wire NODE_AUTH_TOKEN so .npmrc resolves to the real token ([723ccb0](https://github.com/fruggr/zendesk-mcp-server/commit/723ccb0ac5e2367b01b0a7e08373c8919bb2ba29))
* **help-center:** make section reads/writes round-trip safe by default ([8bba517](https://github.com/fruggr/zendesk-mcp-server/commit/8bba5174ada6fcc90e96118336d55a11d40be077))
* **help-center:** replace turndown + marked with unified ESM pipeline ([4a8ea31](https://github.com/fruggr/zendesk-mcp-server/commit/4a8ea318379fabc479900978fe8433585343cf38))
* remove title/body from update_article, improve tool descriptions ([5339648](https://github.com/fruggr/zendesk-mcp-server/commit/53396487125a7cd78db172b33361d7b9557e42a3))

### Performance Improvements

* **server:** shorten proxy tool descriptions to first sentence only ([0090596](https://github.com/fruggr/zendesk-mcp-server/commit/0090596e9b4b4ba0af7662a08a286e5c56e62cd5))
