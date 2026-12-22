// The WORKSPACE's list as data: the order of its items, the references (#3) that follow them when the order
// changes, and Undo of a removal. No DOM: an item is any object (workspace.js gives it its element and
// iframe), and an item's state is its EDITOR query string.
//
//   withItemAt(list, position, item)    a new list with the item at that position
//   without(list, item)                 a new list without the item
//   moved(list, item, direction)        {list, position}: the item one place 'up' or 'down'
//   referenceMapping(before, after)     {old number: new number}, '<old number>?' for an item that is gone
//   changeItems(before, after, renumber, {more, moved, except})
//                                       calls renumber(item, mapping, item === moved) for every item of after but
//                                       except, if anything moved (more: changes to the mapping). Every change to
//                                       the order or number of items goes through this, before the change itself.
//   renumberedQueryString(queryString, mapping, prefix, newPrefix)
//                                       the query string with its references renumbered (and rewritten from prefix
//                                       to newPrefix: '#', '' for Ovid, 'S' for EBSCO)
//   storedTitle(queryString)            the title as stored; title(queryString) and query(queryString), trimmed
//   isClear(queryString)                no title and no query
//   keptOnLoad(queryStrings, prefix)    the query strings a link opens with: without the clear ones, renumbered
//                                       (references in the form of prefix, the chosen database's)
//   removalMapping                      the mapping of a removal: older missing references can't come back
//   restoreMapping(position)            the mapping of Undo for the item removed at that position
//   createUndo()                        {remember(removal), pending(), clear()}: the last removal, while Undo is
//                                       available. A removal is {queryString, position, replacement}.

import {MedsyntaxUrlState} from '../infra/url-state.js';
import {renumberText} from '../references.js';

/**
 * {old number: new number} of references, as for renumberText.
 * @typedef {Record<string, string>} Mapping
 */
/**
 * A removed item, while Undo is available. replacement: the clear item that took its place, if it was the last.
 * @template Item
 * @typedef {object} Removal
 * @property {string} queryString
 * @property {number} position
 * @property {Item | null} replacement
 */
/**
 * The last removal, while Undo is available.
 * @template Item
 * @typedef {object} Undo
 * @property {(removal: Removal<Item>) => void} remember
 * @property {() => Removal<Item> | null} pending
 * @property {() => void} clear
 */

export const MedsyntaxItemList = (() => {
    /**
     * A new list with the item at that position.
     * @template Item
     * @param {Item[]} list
     * @param {number} position
     * @param {Item} item
     * @returns {Item[]}
     */
    function withItemAt(list, position, item) {
        return [...list.slice(0, position), item, ...list.slice(position)];
    }

    /**
     * A new list without the item.
     * @template Item
     * @param {Item[]} list
     * @param {Item} item
     * @returns {Item[]}
     */
    function without(list, item) {
        return list.filter((other) => other !== item);
    }

    /**
     * The item one place up or down.
     * @template Item
     * @param {Item[]} list
     * @param {Item} item
     * @param {'up' | 'down'} direction
     * @returns {{list: Item[], position: number}}
     */
    function moved(list, item, direction) {
        const position = list.indexOf(item) + (direction === 'up' ? -1 : 1);
        return {list: withItemAt(without(list, item), position, item), position};
    }

    /**
     * {old number: new number}, '<old number>?' for an item that is gone.
     * @template Item
     * @param {Item[]} before
     * @param {Item[]} after
     * @returns {Mapping}
     */
    function referenceMapping(before, after) {
        /** @type {Mapping} */
        const mapping = {};
        before.forEach((item, position) => {
            const newPosition = after.indexOf(item);
            if (newPosition !== position) {
                mapping[position + 1] = newPosition === -1 ? (position + 1) + '?' : String(newPosition + 1);
            }
        });
        return mapping;
    }

    /**
     * Renumbers every item of after (but except) if anything moved; every change of order or number goes through it.
     * @template Item
     * @param {Item[]} before
     * @param {Item[]} after
     * @param {(item: Item, mapping: Mapping, isMoved: boolean) => void} renumber
     * @param {{more?: Mapping, moved?: Item | null, except?: Item | null}} [options]
     * @returns {Mapping}
     */
    function changeItems(before, after, renumber, {more = {}, moved: movedItem = null, except = null} = {}) {
        const mapping = Object.assign(referenceMapping(before, after), more);
        if (Object.keys(mapping).length) {
            after.filter((item) => item !== except).forEach((item) => renumber(item, mapping, item === movedItem));
        }
        return mapping;
    }

    /**
     * The query string with its references renumbered, and written from prefix to newPrefix.
     * @param {string} queryString
     * @param {Mapping} mapping
     * @param {string} [prefix]
     * @param {string} [newPrefix]
     * @returns {string}
     */
    function renumberedQueryString(queryString, mapping, prefix = '#', newPrefix = prefix) {
        const query = MedsyntaxUrlState.param(queryString, 'query');
        const renumbered = renumberText(query, mapping, [], prefix, newPrefix).text;
        return renumbered === query ? queryString : MedsyntaxUrlState.withParam(queryString, 'query', renumbered);
    }

    /**
     * The title as stored.
     * @param {string} queryString
     * @returns {string}
     */
    function storedTitle(queryString) {
        return MedsyntaxUrlState.param(queryString, 'querytitle');
    }

    /**
     * The title, trimmed.
     * @param {string} queryString
     * @returns {string}
     */
    function title(queryString) {
        return storedTitle(queryString).trim();
    }

    /**
     * The query, trimmed.
     * @param {string} queryString
     * @returns {string}
     */
    function query(queryString) {
        return MedsyntaxUrlState.param(queryString, 'query').trim();
    }

    /**
     * No title and no query.
     * @param {string} queryString
     * @returns {boolean}
     */
    function isClear(queryString) {
        return title(queryString) === '' && query(queryString) === '';
    }

    /**
     * The query strings a link opens with: without the clear ones, renumbered.
     * The positions are the items here: references to a dropped item become '<number>?'.
     * @param {string[]} queryStrings
     * @param {string} [prefix]
     * @returns {string[]}
     */
    function keptOnLoad(queryStrings, prefix = '#') {
        const positions = queryStrings.map((queryString, position) => position);
        const kept = positions.filter((position) => !isClear(queryStrings[position]));
        const mapping = referenceMapping(positions, kept);
        return kept.map((position) => renumberedQueryString(queryStrings[position], mapping, prefix));
    }

    /** The mapping of a removal: older missing references can't come back. */
    const removalMapping = Object.freeze({'*?': '?'});

    /**
     * The mapping of Undo for the item removed at that position.
     * @param {number} position
     * @returns {Mapping}
     */
    function restoreMapping(position) {
        return {[(position + 1) + '?']: String(position + 1)};
    }

    /**
     * Keeps the last removal, while Undo is available.
     * @template Item
     * @returns {Undo<Item>}
     */
    function createUndo() {
        /** @type {Removal<Item> | null} */
        let removal = null;
        return {
            remember(newRemoval) {
                removal = newRemoval;
            },
            pending() {
                return removal;
            },
            clear() {
                removal = null;
            },
        };
    }

    return {withItemAt, without, moved, referenceMapping, changeItems, renumberedQueryString, storedTitle, title,
        query, isClear, keptOnLoad, removalMapping, restoreMapping, createUndo};
})();
