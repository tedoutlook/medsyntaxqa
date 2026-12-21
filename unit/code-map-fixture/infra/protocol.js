export const MedsyntaxProtocol = (() => {
    const toWorkspace = {ping: 'ping'};
    const toItem = {pong: 'pong'};

    function post(target, origin, type, payload) {
        target.postMessage({type, payload}, origin);
    }

    return {toWorkspace, toItem, post};
})();
