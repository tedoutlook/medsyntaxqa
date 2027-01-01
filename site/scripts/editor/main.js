// The EDITOR's entry module: the only one its page loads. The browser runs it once every module it imports, directly or
// not, has loaded and the page has been parsed. If one of them doesn't load, nothing runs at all.
//
// Importing a module starts nothing; this file starts everything, in this order and in one go (no await, no timers).
// So the order in which the files arrive makes no difference, no click, key or message comes in between, and the
// start-up is done before the page's load event.

import {setUpOffline} from '../infra/offline.js';
import {MedsyntaxUsage} from '../infra/usage.js';
import {setUpColorMode} from './color-mode.js';
import {editorHost, scopeEditor, setUpEditor, startEditor} from './editor.js';
import {setUpHelpImage} from './help-image.js';
import {drawDatabaseFindings, itemHalfWidth, itemOperators, setUpItemDatabase} from './item-database.js';
import {
    cancelPendingScopeEdit, emptyInputMayFocus, followRender, rebuildTree, resumeScopeEdit, scopeEditMayStart,
    setEditedPath, setUpItemKeyboard, settleScopeEdit, updateTreeLabel,
} from './item-keyboard.js';
import {drawReferences, renumberItemReferences, setUpItemReferences} from './item-references.js';
import {setUpItem, updateQueryView} from './item.js';
import {setUpMenu} from './menu.js';
import {setUpUnfinishedEdit} from './unfinished-edit.js';

setUpOffline();
setUpMenu();
setUpColorMode();
setUpHelpImage();
// What follows each render of the visualisation, in this order. Only in an item: opened directly, nothing.
/** @type {Array<() => void>} */
const afterRender = [];
editorHost.setUpItem(() => afterRender.push(updateQueryView, followRender, drawReferences, drawDatabaseFindings));
setUpEditor({scopeEditMayStart, afterRender, operators: itemOperators, halfWidth: itemHalfWidth});
setUpUnfinishedEdit();

// Only for items of the WORKSPACE: without ws these do nothing.
setUpItem({
    afterLabelChange: updateTreeLabel,
    emptyInput: {onFocus: () => setEditedPath([]), mayFocus: emptyInputMayFocus},
});
setUpItemKeyboard();
setUpItemReferences();
setUpItemDatabase({afterDatabaseChange: drawReferences});

startEditor();
// Not for an item: the WORKSPACE counts its own visit.
editorHost.setUpStandalone(() => MedsyntaxUsage.setUp(window, 'EDITOR'));

editorHost.setUpItem(() => {
    // Also for an item without a query, which startEditor doesn't render
    updateQueryView();
    rebuildTree();

    // Last: with these calls (infra/direct-calls.js) the item is ready. The WORKSPACE loads an item without them again
    // (repairItem in workspace.js).
    editorHost.offerItemCalls({
        hasOpenScopeEdit: () => scopeEditor.input() !== null && !scopeEditor.isBlank(),
        settleScopeEdit, resumeScopeEdit, cancelPendingScopeEdit, renumberItemReferences,
    });
});
