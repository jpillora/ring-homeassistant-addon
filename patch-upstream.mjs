import { readFileSync, writeFileSync } from 'node:fs'

const ringClient = 'node_modules/@tsightler/ring-client-api'
const version = path => JSON.parse(readFileSync(path, 'utf8')).version
if (version('package.json') !== '5.9.3' || version(`${ringClient}/package.json`) !== '14.3.1-beta.0') {
  throw new Error('Review the Ring push hooks against the new upstream versions before building')
}

function patch(path, edits) {
  let source = readFileSync(path, 'utf8')
  for (const [target, replacement] of edits) {
    const first = source.indexOf(target)
    if (first === -1 || first !== source.lastIndexOf(target)) {
      throw new Error(`Expected exactly one hook in ${path}: ${target.trim()}`)
    }
    source = source.replace(target, replacement)
  }
  writeFileSync(path, source)
}

patch(`${ringClient}/lib/api.js`, [
  ["import JSONbig from 'json-bigint';", `import JSONbig from 'json-bigint';
import { publishRingPush } from '../../../../lib/ring-events.mjs';`],
  ['                const notification = messageData;', `                const notification = messageData;
                publishRingPush(notification);`],
])

patch('lib/mqtt.js', [
  ["import utils from './utils.js'", `import utils from './utils.js'
import { attachRingEvents } from './ring-events.mjs'`],
  ["            // Connect to internal IPC broker", `            attachRingEvents(this.client, utils.config())

            // Connect to internal IPC broker`],
])
