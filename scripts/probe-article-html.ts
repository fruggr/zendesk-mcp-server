#!/usr/bin/env tsx
/**
 * Read-only check that the article section code writes the same HTML as an
 * older checkout of it (#506), on every real Help Center article body.
 *
 * An update rewrites the whole article, so any difference here would alter
 * sections nobody edited. Every article is read in every translation, then
 * split, updated section by section, renamed and converted to Markdown by both
 * versions, in memory.
 *
 * GETs only. It prints counts and article ids, never a title or a body.
 *
 * Usage (credentials resolved by `live-auth.ts`, never by the caller):
 *   pnpm tsx scripts/probe-article-html.ts <path to the older checkout, installed>
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { zendeskGet } from '../src/client/zendesk-api';
import * as current from '../src/utils/article-sections';
import { missingTokenHelp, resolveLiveSubdomain, resolveLiveToken } from './live-auth';

type Sections = typeof current;
interface Body {
  id: number;
  locale: string;
  html: string;
}

const REPLACEMENT = '<p>replacement &amp; <b>x</b></p>';
const NEW_HEADING = 'New & <title>';
const PARALLEL_READS = 4;

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const outcome = (run: () => unknown): string => {
  try {
    return JSON.stringify(run()) ?? 'undefined';
  } catch (error) {
    return `threw ${error instanceof Error ? error.message : String(error)}`;
  }
};

const readBodies = async (get: <T>(path: string) => Promise<T>): Promise<Body[]> => {
  const { locales } = await get<{ locales: string[] }>('/help_center/locales');
  const ids = new Set<number>();
  for (const locale of locales) {
    let read = 0;
    for (let page = 1; ; page++) {
      const list = await get<{
        count: number;
        next_page: string | null;
        articles: { id: number }[];
      }>(`/help_center/${locale}/articles?per_page=100&page=${page}`);
      for (const { id } of list.articles) ids.add(id);
      read += list.articles.length;
      if (!list.next_page) {
        console.log(`${locale}: ${read} articles read, ${list.count} announced`);
        break;
      }
    }
  }
  const pending = [...ids];
  const bodies: Body[] = [];
  const worker = async (): Promise<void> => {
    for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
      const { translations } = await get<{
        translations: { locale: string; body: string | null }[];
      }>(`/help_center/articles/${id}/translations?per_page=100`);
      for (const { locale, body } of translations) bodies.push({ id, locale, html: body ?? '' });
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_READS }, worker));
  console.log(`${ids.size} distinct articles, ${bodies.length} bodies`);
  return bodies;
};

const compare = (older: Sections, bodies: Body[]): boolean => {
  const compared: Record<string, number> = {};
  const different: Record<string, number> = {};
  const where: string[] = [];
  const check = (what: string, body: Body, section: number, run: (code: Sections) => unknown) => {
    compared[what] = (compared[what] ?? 0) + 1;
    const [before, after] = [outcome(() => run(older)), outcome(() => run(current))];
    if (before === after) return;
    different[what] = (different[what] ?? 0) + 1;
    where.push(`${what}: article ${body.id} ${body.locale} section ${section}`);
  };
  for (const body of bodies) {
    const { html } = body;
    check('split', body, -1, (code) =>
      code
        .parseSections(html)
        .map((s) => [s.index, s.level, s.headingTag, s.heading, s.headingHtml, s.html]),
    );
    check('word count', body, -1, (code) => code.parseSections(html).map((s) => s.wordCount));
    check('markdown', body, -1, (code) => code.htmlToMarkdown(html));
    older.parseSections(html).forEach(({ headingHtml, level }, i) => {
      check('replace', body, i, (code) => code.replaceSectionContent(html, i, REPLACEMENT));
      check('update', body, i, (code) =>
        code.applySectionUpdate(html, i, `${headingHtml}${REPLACEMENT}`),
      );
      if (level) {
        check('rename', body, i, (code) => code.renameHeading(headingHtml, NEW_HEADING));
      }
    });
  }
  console.log('compared', compared);
  console.log('different', different);
  for (const line of where.slice(0, 50)) console.log(`  ${line}`);
  return where.length === 0;
};

const main = async (): Promise<void> => {
  const checkout = process.argv[2] ?? fail('Usage: probe-article-html.ts <older checkout>');
  const olderFile = resolve(checkout, 'src/utils/article-sections.ts');
  const older = (await import(pathToFileURL(olderFile).href)) as Sections;
  const subdomain = resolveLiveSubdomain() ?? fail('No subdomain: set ZENDESK_SUBDOMAIN.');
  const source = resolveLiveToken(subdomain) ?? fail(missingTokenHelp(subdomain));
  const bodies = await readBodies(async (path) =>
    zendeskGet(subdomain, await source.getToken(), path),
  );
  source.dispose();
  if (bodies.length === 0) fail('No article body read: nothing was compared.');
  const same = compare(older, bodies);
  console.log(same ? 'RESULT: identical' : 'RESULT: differences found');
  process.exitCode = same ? 0 : 1;
};

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
