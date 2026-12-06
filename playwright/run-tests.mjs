// Runs `playwright test` with the given arguments, on the remote Playwright
// server in PW_REMOTE_SERVER_IF_UP when it answers, and locally otherwise.
// The address is kept out of the repository, in .claude/settings.local.json:
//   {"env": {"PW_REMOTE_SERVER_IF_UP": "ws://<host>:<port>/"}}
// A remote run compares screenshots with the -remote baselines, a local run
// with the -darwin ones (see playwright.config.js).
import { spawnSync } from 'node:child_process';
import { connect } from 'node:net';

const args = process.argv.slice(2);
const address = process.env.PW_REMOTE_SERVER_IF_UP;

/** True when something answers on the server's host and port within 2 s. */
function isUp(url) {
    let host, port;
    try {
        ({ hostname: host, port } = new URL(url));
    } catch {
        return Promise.resolve(false);
    }
    return new Promise((resolve) => {
        const socket = connect({ host, port: Number(port) || 80, timeout: 2000 });
        const done = (up) => { socket.destroy(); resolve(up); };
        socket.once('connect', () => done(true));
        socket.once('timeout', () => done(false));
        socket.once('error', () => done(false));
    });
}

const remote = Boolean(address) && await isUp(address);
console.log(remote
    ? `Remote Playwright server ${address} answers: running remotely.`
    : address
        ? `Remote Playwright server ${address} does not answer: running locally.`
        : 'No PW_REMOTE_SERVER_IF_UP set: running locally.');
const result = spawnSync('npx', ['playwright', 'test', ...args], {
    stdio: 'inherit',
    env: remote ? { ...process.env, PW_REMOTE_SERVER: address } : process.env,
});
process.exit(result.status ?? 1);
