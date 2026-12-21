import {count} from '../core/count.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';
import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';

export function showCount() {
    document.title = String(count('query', 2));
    MedsyntaxProtocol.post(window.parent, window.location.origin, 'ping', null);
}

function answer() {
    return 42;
}

window.addEventListener('message', (event) => {
    if (event.data.type === 'pong') {
        showCount();
    }
});
document.getElementById('button').addEventListener('click', showCount);
MedsyntaxDirectCalls.offerItem(window, {answer});
