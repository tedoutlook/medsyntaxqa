// The WORKSPACE's entry module: the only one its page loads (color-mode.js and view-mode.js are classic scripts in the
// head, so the page never shows in the wrong look first). The browser runs it once every module it imports, directly or
// not, has loaded and the page has been parsed. If one of them doesn't load, nothing runs at all.
//
// The items are made last: everything they can call or send a message to is there before the first one loads.

import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';
import {setUpOffline} from '../infra/offline.js';
import {MedsyntaxUsage} from '../infra/usage.js';
import {importExportDialogIsOpen, setUpImportExport} from './import-export.js';
import {askBeforeScopeEdit, otherScopeEditIsOpen, setUpUnfinishedEdit, unfinishedEditIsOpen}
    from './unfinished-edit.js';
import {setUpWipNotice, wipNoticeIsOpen} from './wip-notice.js';
import {startWorkspace} from './workspace.js';

setUpOffline();
setUpWipNotice();
setUpUnfinishedEdit();
setUpImportExport();
MedsyntaxUsage.setUp(window, 'WORKSPACE');

// What an item calls directly (hosts/workspace-host.js)
MedsyntaxDirectCalls.offerWorkspace(window, {otherScopeEditIsOpen, askBeforeScopeEdit});

startWorkspace({dialogIsOpen: () => wipNoticeIsOpen() || unfinishedEditIsOpen() || importExportDialogIsOpen()});
