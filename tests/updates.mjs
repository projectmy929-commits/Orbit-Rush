import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const manager = read('update-manager.js');
const sw = read('sw.js');
const version = JSON.parse(read('app-version.json'));
const pkg = JSON.parse(read('package.json'));

assert.equal(version.version, pkg.version, 'App metadata and package semantic versions must stay in sync');
assert.match(version.build, /^r\d+-[a-z0-9-]+$/, 'Every app update must identify its build');
assert.ok(html.includes('id="updateBanner"') && html.includes('id="applyUpdateBtn"') && html.includes('id="dismissUpdateBtn"'), 'The update notice needs apply and defer actions');
assert.ok(html.includes('id="checkUpdatesBtn"') && html.includes('id="appVersion"'), 'The menu needs a manual update check and visible version');
assert.ok(manager.includes("fetch('./app-version.json', { cache: 'no-store' })"), 'Version metadata must bypass stale browser caches');
assert.ok(manager.includes('registration.update()') && manager.includes("addEventListener('focus'") && manager.includes("addEventListener('visibilitychange'"), 'The app must check for updates at launch and on return to foreground');
assert.ok(manager.includes("type: 'SKIP_WAITING'") && manager.includes("addEventListener('controllerchange'"), 'Applying an update must activate the waiting worker and reload once');
assert.ok(manager.includes('showUpdateNotice()') && manager.includes('hideUpdateNotice()'), 'Players must be able to see and defer an available update');
assert.ok(sw.includes("event.data?.type === 'SKIP_WAITING'"), 'The service worker must accept explicit player approval');
assert.ok(!sw.slice(0, sw.indexOf("self.addEventListener('message'")).includes('self.skipWaiting()'), 'A new worker must not replace the active game automatically');
assert.ok(sw.includes("url.pathname.endsWith('/app-version.json')"), 'Version metadata must use a network-first service-worker strategy');
assert.ok(sw.includes("'./update-manager.js'") && sw.includes("'./app-version.json'"), 'Offline precache must include update logic and version metadata');
console.log('Update system QA PASS: version sync, network-first metadata, manual checks, player-approved activation, defer action and one-time reload.');
