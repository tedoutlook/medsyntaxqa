export const MedsyntaxDirectCalls = (() => {
    const itemCalls = ['answer'];
    const workspaceCalls = [];

    function offerItem(ownWindow, calls) {
        ownWindow.itemCalls = calls;
    }

    function ofItem(itemWindow) {
        return itemWindow.itemCalls || null;
    }

    return {itemCalls, workspaceCalls, offerItem, ofItem};
})();
