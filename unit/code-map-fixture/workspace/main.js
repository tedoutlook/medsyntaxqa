import {MedsyntaxDirectCalls} from '../infra/direct-calls.js';
import {MedsyntaxProtocol} from '../infra/protocol.js';

function askItem(frame) {
    return MedsyntaxDirectCalls.ofItem(frame.contentWindow).answer();
}

function onPing(frame) {
    MedsyntaxProtocol.post(frame.contentWindow, window.location.origin, 'pong', askItem(frame));
}

window.addEventListener('message', (event) => {
    switch (event.data.type) {
        case 'ping':
            onPing(event.source.frameElement);
            break;
    }
});
