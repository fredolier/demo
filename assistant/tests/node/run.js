// The tests of what the interface computes: `node tests/node/run.js`, from the folder assistant/. Each *.test.js beside it is run.
'use strict';
const fs = require('fs'), path = require('path');
let done = 0, failed = 0;
global.check = (what, ok, seen = '') => { done++; if (!ok) { failed++; console.log('FAILED ' + what + (seen === '' ? '' : ': ' + seen)); } };
global.same = (what, seen, wanted) => check(what, JSON.stringify(seen) === JSON.stringify(wanted), `${JSON.stringify(seen)} instead of ${JSON.stringify(wanted)}`);
process.on('exit', code => { if (!code && failed) process.exitCode = 1; console.log(failed ? `${failed} of ${done} failed` : `all passed (${done})`); });
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort()) require(path.join(__dirname, f));
