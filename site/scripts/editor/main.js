// The EDITOR's entry module: the only one its page loads. The browser runs it once every module it imports, directly or
// not, has loaded and the page has been parsed. If one of them doesn't load, nothing runs at all.
//
// Importing a module starts nothing; this file starts everything, in this order and in one go (no await, no timers).
// So the order in which the files arrive makes no difference, no click, key or message comes in between, and the
// start-up is done before the page's load event.

import {setUpColorMode} from './color-mode.js';
import {editorHost, setUpEditor, startEditor} from './editor.js';
import {setUpHelpImage} from './help-image.js';
import {setUpItemDatabase} from './item-database.js';
import {cancelPendingScopeEdit, rebuildTree, resumeScopeEdit, setUpItemKeyboard, settleScopeEdit}
    from './item-keyboard.js';
import {renumberItemReferences, setUpItemReferences} from './item-references.js';
import {setUpItem, updateQueryView} from './item.js';
import {setUpMenu} from './menu.js';
import {setUpUnfinishedEdit} from './unfinished-edit.js';

setUpMenu();
setUpColorMode();
setUpHelpImage();
setUpEditor();
setUpUnfinishedEdit();

// Only for items of the WORKSPACE: without ws these do nothing.
setUpItem();
setUpItemKeyboard();
setUpItemReferences();
setUpItemDatabase();

startEditor();

editorHost.setUpItem(() => {
    // Also for an item without a query, which startEditor doesn't render
    updateQueryView();
    rebuildTree();

    // What the WORKSPACE calls on an item's window (it also reads itemQueryString: hosts/workspace-host.js).
    Object.assign(window, {settleScopeEdit, resumeScopeEdit, cancelPendingScopeEdit, renumberItemReferences});
    // Last: the WORKSPACE loads an item without it again (repairItem in workspace.js).
    window.itemIsReady = true;
});
