import type { Element } from 'hast';
import { toHtml } from 'hast-util-to-html';
import type { Handle } from 'hast-util-to-mdast';
import {
  type DefaultTreeAdapterTypes,
  defaultTreeAdapter,
  parseFragment,
  serialize,
  serializeOuter,
} from 'parse5';
import rehypeParse from 'rehype-parse';
import rehypeRaw from 'rehype-raw';
import rehypeRemark from 'rehype-remark';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkStringify from 'remark-stringify';
import { unified } from 'unified';

export interface Section {
  index: number;
  heading: string;
  headingTag: string;
  headingHtml: string;
  level: number;
  html: string;
  wordCount: number;
}

const HEADING_LEVELS = new Set(['h1', 'h2', 'h3']);

const WHITESPACE_RUN = /\s+/;

const countWords = (text: string): number => {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(WHITESPACE_RUN).length;
};

type HtmlNode = DefaultTreeAdapterTypes.Node;
type HtmlChild = DefaultTreeAdapterTypes.ChildNode;
type HtmlElement = DefaultTreeAdapterTypes.Element;

const isElement = (node: HtmlNode): node is HtmlElement => defaultTreeAdapter.isElementNode(node);

// In document order, and with a stack of its own: a deeply nested body must not
// overflow the call stack.
function* withDescendants(root: HtmlNode): Generator<HtmlNode> {
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    yield node;
    if ('childNodes' in node) {
      for (const child of node.childNodes.toReversed()) pending.push(child);
    }
  }
}

const textOf = (node: HtmlNode): string =>
  [...withDescendants(node)].map((n) => (defaultTreeAdapter.isTextNode(n) ? n.value : '')).join('');

const anchorTargets = (element: HtmlElement): string[] =>
  ['id', 'name'].flatMap((name) =>
    element.attrs.filter((attr) => attr.name === name).map((attr) => attr.value),
  );

const anchorsIn = (node: HtmlNode): HtmlElement[] =>
  [...withDescendants(node)]
    .filter(isElement)
    .filter((element) => anchorTargets(element).length > 0);

type SectionDraft = Omit<Section, 'index' | 'wordCount'> & { text: string };

export const parseSections = (html: string): Section[] => {
  if (!html?.trim()) return [];

  const intro: SectionDraft = {
    heading: 'intro',
    headingTag: '',
    headingHtml: '',
    level: 0,
    html: '',
    text: '',
  };
  const drafts = [intro];
  let current = intro;

  for (const node of parseFragment(html).childNodes) {
    if (isElement(node) && HEADING_LEVELS.has(node.tagName)) {
      current = {
        heading: textOf(node).trim(),
        headingTag: node.tagName,
        headingHtml: serializeOuter(node),
        level: Number.parseInt(node.tagName.slice(1), 10),
        html: '',
        text: '',
      };
      drafts.push(current);
      continue;
    }
    current.html += serializeOuter(node);
    current.text += textOf(node);
  }

  return drafts
    .filter((draft) => draft !== intro || draft.html !== '')
    .map(({ text, ...section }, index) => ({ ...section, index, wordCount: countWords(text) }));
};

export const replaceSectionContent = (
  html: string,
  sectionIndex: number,
  newHtml: string,
  newHeadingHtml?: string,
): string => {
  const sections = parseSections(html);
  if (sectionIndex < 0 || sectionIndex >= sections.length) {
    throw new Error(
      `Section index ${sectionIndex} out of range (valid: 0-${Math.max(0, sections.length - 1)})`,
    );
  }

  return sections
    .map((section, idx) =>
      idx === sectionIndex
        ? `${newHeadingHtml ?? section.headingHtml}${newHtml}`
        : `${section.headingHtml}${section.html}`,
    )
    .join('');
};

// A rename keeps the tag (so the level), its attributes, text-less children in place
// (a legacy `<a name>`, a trailing permalink icon) and every `id` / `name` anchor, even one
// on an element that wrapped the old text: links to the heading keep their target. The new
// text takes the place of the first text-bearing node, as a text node, so markup is escaped.
export const renameHeading = (
  headingHtml: string,
  text: string,
): { html: string; from: string; inlineMarkupLost: boolean; anchors: string[] } => {
  const fragment = parseFragment(headingHtml);
  const heading = fragment.childNodes.find(isElement);
  if (!heading) throw new Error('renameHeading expects the outer HTML of a heading');
  const from = normalizeText(textOf(heading));
  const newText: HtmlChild = { nodeName: '#text', value: text, parentNode: heading };
  const rebuilt: HtmlChild[] = [];
  let placed = false;
  let inlineMarkupLost = false;
  for (const node of heading.childNodes) {
    if (textOf(node).trim() === '') {
      rebuilt.push(node);
      continue;
    }
    if (isElement(node)) {
      inlineMarkupLost = true;
      // Each anchor-bearing element survives empty: its target, without the old text.
      rebuilt.push(...anchorsIn(node).map((element) => ({ ...element, childNodes: [] })));
    }
    if (!placed) {
      rebuilt.push(newText);
      placed = true;
    }
  }
  if (!placed) rebuilt.push(newText);
  heading.childNodes = rebuilt;
  // An element may carry both an id and a name: each is a link target of its own.
  // An empty value targets nothing, so it is no anchor to report.
  const targets = anchorsIn(heading).flatMap(anchorTargets);
  const anchors = [...new Set(targets.filter((target) => target !== ''))];
  return { html: serialize(fragment), from, inlineMarkupLost, anchors };
};

export interface StrippedHeading {
  tag: string;
  text: string;
}

const LEADING_HEADING = /^\s*<(h[1-3])(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/i;

const normalizeText = (text: string): string => text.trim().split(WHITESPACE_RUN).join(' ');

// The section heading is re-emitted around whatever `content` a caller sends, so a
// caller that echoes the heading back (#328) would end up with it twice and split
// the section in two. Sliced on the string, not re-serialised, to leave the rest
// of the content byte for byte as sent.
export const stripLeadingDuplicateHeading = (
  html: string,
  target: Pick<Section, 'heading' | 'headingTag'>,
): { html: string; stripped: StrippedHeading | null } => {
  const match = LEADING_HEADING.exec(html);
  const tag = match?.[1];
  // Stryker disable next-line LogicalOperator: `tag` is undefined exactly when `match` is
  // null, so `!tag` only narrows the type for noUncheckedIndexedAccess.
  if (!match || !tag) return { html, stripped: null };
  // Stryker disable next-line StringLiteral: group 2 always takes part in a match, so the
  // fallback is unreachable and only satisfies noUncheckedIndexedAccess.
  const text = normalizeText(textOf(parseFragment(match[2] ?? '')));
  // A same-titled heading of another level reads as a sub-heading, not an echo.
  if (tag.toLowerCase() !== target.headingTag || text !== normalizeText(target.heading)) {
    return { html, stripped: null };
  }
  return {
    html: html.slice(match[0].length).trimStart(),
    stripped: { tag: target.headingTag, text },
  };
};

export type IntroLoss = 'empty' | 'heading-led' | null;

// The intro exists only while text precedes the first heading. Emptying it drops section
// 0 and moves every later index down; heading-led content turns it into a heading
// section, so the count can stay the same while index 0 changes meaning.
const introLoss = (target: Section | undefined, contentSections: Section[]): IntroLoss => {
  // Stryker disable next-line OptionalChaining: replaceSectionContent already threw for an
  // out-of-range index before this runs, so `target` is defined; `?.` only satisfies the types.
  if (target?.level !== 0) return null;
  const first = contentSections[0];
  if (!first) return 'empty';
  return first.level > 0 ? 'heading-led' : null;
};

export interface RenamedHeading {
  tag: string;
  from: string;
  to: string;
  changed: boolean;
  inlineMarkupLost: boolean;
  anchors: string[];
}

const renameTarget = (
  target: Section,
  heading: string,
): { html: string; renamed: RenamedHeading } => {
  const to = normalizeText(heading);
  if (to === normalizeText(target.heading)) {
    return {
      html: target.headingHtml,
      renamed: {
        tag: target.headingTag,
        from: to,
        to,
        changed: false,
        inlineMarkupLost: false,
        anchors: [],
      },
    };
  }
  const { html, ...renamed } = renameHeading(target.headingHtml, to);
  return { html, renamed: { tag: target.headingTag, to, changed: true, ...renamed } };
};

// Wraps `replaceSectionContent` with the guards a write needs. The intro has an empty
// `headingTag`, so it never matches a leading heading: there a heading is a structure change.
// Omitted `newHtml` keeps the section content as it is; `heading` renames the section.
export const applySectionUpdate = (
  html: string,
  sectionIndex: number,
  newHtml: string | undefined,
  heading?: string,
): {
  body: string;
  stripped: StrippedHeading | null;
  contentHeadings: number;
  introLost: IntroLoss;
  sectionsBefore: number;
  renamed: RenamedHeading | null;
} => {
  const sections = parseSections(html);
  const target = sections[sectionIndex];
  if (target?.level === 0 && heading !== undefined) {
    throw new Error(
      `Section [${sectionIndex}] is the heading-less intro: it has no heading to rename. Pass content only, or pick a heading section from get_article_outline.`,
    );
  }
  const rename = target && heading !== undefined ? renameTarget(target, heading) : null;
  // Stryker disable next-line StringLiteral: no target means an out-of-range index, which
  // replaceSectionContent throws for below, so the empty fallback is never written.
  const { html: content, stripped } = stripEcho(newHtml ?? target?.html ?? '', target, rename);
  const contentSections = parseSections(content);
  const body = replaceSectionContent(html, sectionIndex, content, rename?.html);
  return {
    body,
    stripped,
    contentHeadings: contentSections.filter((s) => s.level > 0).length,
    introLost: introLoss(target, contentSections),
    sectionsBefore: sections.length,
    renamed: rename?.renamed ?? null,
  };
};

// An echo of the old heading or, on a rename, of the new one: either would split the section.
const stripEcho = (
  content: string,
  target: Section | undefined,
  rename: { renamed: RenamedHeading } | null,
): { html: string; stripped: StrippedHeading | null } => {
  // Stryker disable next-line ObjectLiteral: no target means an out-of-range index, which
  // replaceSectionContent throws for, so this fallback is never read.
  if (!target) return { html: content, stripped: null };
  const old = stripLeadingDuplicateHeading(content, target);
  if (old.stripped || !rename) return old;
  return stripLeadingDuplicateHeading(content, {
    heading: rename.renamed.to,
    headingTag: target.headingTag,
  });
};

// Keep structural HTML that markdown flattens lossily: <pre> with inline <br>
// collapses to a single line, and <table> cells with multiple <p> break GFM
// pipe tables. Leaving them as raw HTML is safer for round-trip.
const keepAsHtml: Handle = (_state, node) => ({
  type: 'html',
  value: toHtml(node as Element),
});

// No `fences` option: `pre` is handled above, so rehype-remark emits no code node for
// remark-stringify to format. Reinstate it if that handler ever goes -- the fallback
// is the indented form, which is ambiguous inside a list.
const htmlToMdProcessor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark, { handlers: { table: keepAsHtml, pre: keepAsHtml } })
  .use(remarkGfm)
  .use(remarkStringify, { bullet: '-', emphasis: '_' });

const mdToHtmlProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeStringify);

export const htmlToMarkdown = (html: string): string => String(htmlToMdProcessor.processSync(html));

export const markdownToHtml = (markdown: string): string =>
  String(mdToHtmlProcessor.processSync(markdown));
