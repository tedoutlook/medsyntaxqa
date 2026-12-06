// Runs `playwright test` with the given arguments, on the remote Playwright
// server in PW_REMOTE_SERVER_IF_UP when it answers, and locally otherwise.
// The address is kept out of the repository, in .claude/settings.local.json:
//   {"env": {"PW_REMOTE_SERVER_IF_UP": "ws://<host>:<port>/"}}
// A remote run leaves out the screenshot specs (*-layout.spec.ts, see
// playwright.config.js): they run locally right after it, against the -darwin
// baselines, with their own HTML report in playwright-report-layout/.
// The exit code is 1 when either run fails.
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

/** Runs playwright test with extra environment variables; returns its exit code. */
function run(extraArgs, env) {
    const result = spawnSync('npx', ['playwright', 'test', ...args, ...extraArgs], {
        stdio: 'inherit',
        env: { ...process.env, ...env },
    });
    return result.status ?? 1;
}

if (address && await isUp(address)) {
    console.log(`Remote Playwright server ${address} answers: running remotely, screenshot specs locally after.`);
    const remote = run(['--pass-with-no-tests'], { PW_REMOTE_SERVER: address });
    console.log('Screenshot specs (*-layout.spec.ts), locally:');
    const layout = run(['--pass-with-no-tests'], {
        PW_LAYOUT_ONLY: '1',
        PLAYWRIGHT_HTML_OUTPUT_DIR: 'playwright-report-layout',
    });
    process.exit(remote || layout ? 1 : 0);
} else {
    console.log(address
        ? `Remote Playwright server ${address} does not answer: running locally.`
        : 'No PW_REMOTE_SERVER_IF_UP set: running locally.');
    process.exit(run([], {}));
}
