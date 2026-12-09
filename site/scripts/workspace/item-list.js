// The WORKSPACE's list as data: the order of its items, the references (#3) that follow them when the order
// changes, and Undo of a removal. Loaded by the WORKSPACE after references.js and infra/url-state.js, before
// workspace.js. No DOM: an item is any object (workspace.js gives it its element and iframe), and an item's state is
// its EDITOR query string. In Node, tests load it with vm.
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

const MedsyntaxItemList = (() => {
    function withItemAt(list, position, item) {
        return [...list.slice(0, position), item, ...list.slice(position)];
    }

    function without(list, item) {
        return list.filter((other) => other !== item);
    }

    function moved(list, item, direction) {
        const position = list.indexOf(item) + (direction === 'up' ? -1 : 1);
        return {list: withItemAt(without(list, item), position, item), position};
    }

    function referenceMapping(before, after) {
        const mapping = {};
        before.forEach((item, position) => {
            const newPosition = after.indexOf(item);
            if (newPosition !== position) {
                mapping[position + 1] = newPosition === -1 ? (position + 1) + '?' : String(newPosition + 1);
            }
        });
        return mapping;
    }

    function changeItems(before, after, renumber, {more = {}, moved: movedItem = null, except = null} = {}) {
        const mapping = Object.assign(referenceMapping(before, after), more);
        if (Object.keys(mapping).length) {
            after.filter((item) => item !== except).forEach((item) => renumber(item, mapping, item === movedItem));
        }
        return mapping;
    }

    function renumberedQueryString(queryString, mapping, prefix = '#', newPrefix = prefix) {
        const query = MedsyntaxUrlState.param(queryString, 'query');
        const renumbered = renumberText(query, mapping, [], prefix, newPrefix).text;
        return renumbered === query ? queryString : MedsyntaxUrlState.withParam(queryString, 'query', renumbered);
    }

    function storedTitle(queryString) {
        return MedsyntaxUrlState.param(queryString, 'querytitle');
    }

    function title(queryString) {
        return storedTitle(queryString).trim();
    }

    function query(queryString) {
        return MedsyntaxUrlState.param(queryString, 'query').trim();
    }

    function isClear(queryString) {
        return title(queryString) === '' && query(queryString) === '';
    }

    // The positions are the items here: references to a dropped item become '<number>?'.
    function keptOnLoad(queryStrings, prefix = '#') {
        const positions = queryStrings.map((queryString, position) => position);
        const kept = positions.filter((position) => !isClear(queryStrings[position]));
        const mapping = referenceMapping(positions, kept);
        return kept.map((position) => renumberedQueryString(queryStrings[position], mapping, prefix));
    }

    const removalMapping = Object.freeze({'*?': '?'});

    function restoreMapping(position) {
        return {[(position + 1) + '?']: String(position + 1)};
    }

    function createUndo() {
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
