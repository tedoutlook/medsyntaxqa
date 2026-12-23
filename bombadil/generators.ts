// What the actions of both Bombadil specs share: the queries they type, and the older links they open. Patterns for
// TypeText, which puts the text in the field with the focus at once and without key events, as pasting or dictating does.

import links from '../unit/cases/links.json' with {type: 'json'};

const term = '([a-z]{3,8}(\\[tiab\\]|\\*)?|"[a-z]{3,6} [a-z]{3,6}"(\\[mh\\])?)';
const group = `\\(${term}( OR ${term}){1,2}\\)`;

// Pieces of a query: terms, operators, brackets, quotes and field tags, in any order, so mostly with mistakes. Only
// straight quotes: curly quotes make the EDITOR show an alert (pastedQuery has them).
const fragments = '[a-z]{1,8}|AND|OR|NOT|\\(|\\)|"|\\[tiab\\]|\\[mh\\]|\\*';
export const queryFragment = `(${fragments}| ){1,4}`;
// The same with references to other items
export const itemQueryFragment = `(${fragments}|#[1-9]| ){1,4}`;

// A whole query without mistakes, with groups in groups: its parts can be edited (a query with a bracket or quote
// mistake can't).
export const wellFormedQuery = `(\\(${group} AND (${group}|${term})\\)|${group})( (AND|NOT) (${group}|${term})){0,2}`;
export const wellFormedItemQuery = `(${group}|#[1-9])( AND (${group}|${term}|#[1-9])){1,2}`;

// As copied from a document: lines, and quotes that aren't straight
export const pastedQuery = '(\u201c[a-z]{3,6} [a-z]{3,6}\u201d|\u2018[a-z]{3,6}\u2019|[a-z]{3,8})'
    + '((\n| |\u00a0)(AND|OR)(\n| )(\u201c[a-z]{3,6}\u201d|[a-z]{3,8})){1,3}\n?';

// The frozen links of every older format (unit/cases/links.json), as the part of the address after the page. Not those
// of an item (?ws=1): that is no page of its own.
export const oldEditorLinks = links.editor.map(({link}) => link).filter((link) => !link.includes('ws='));
export const oldWorkspaceLinks = links.workspace.map(({link}) => link);

// Opens such a link in the same tab, as a bookmark does. Its name counts as a navigation in liveness.ts. A moment
// later, so this action has ended before its page goes.
export const openOldLinkName = 'openOldLink';
export async function openOldLink(document: Document, window: Window, link: string) {
    window.setTimeout(() => window.location.assign(window.location.pathname + link), 0);
}
