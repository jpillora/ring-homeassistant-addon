import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { createRequire, registerHooks } from 'node:module'
import { createServer } from 'node:net'
import { test } from 'node:test'
import { attachRingEvents, publishRingPush } from '/app/ring-mqtt/lib/ring-events.mjs'
import { Aedes } from '/app/ring-mqtt/node_modules/aedes/aedes.js'

const require = createRequire('/app/ring-mqtt/package.json')
const mqtt = require('mqtt')

class FakeMqttClient extends EventEmitter {
  connected = false
  messages = []

  publish(topic, payload, options) {
    this.messages.push({ topic, payload, options })
  }

  connect() {
    this.connected = true
    this.emit('connect')
  }
}

test('republishes discovery after reconnect and drops pushes while offline', () => {
  const client = new FakeMqttClient()
  attachRingEvents(client, { ring_topic: 'example/ring' })
  publishRingPush({})
  assert.equal(client.messages.length, 0)
  client.connect()
  const [discovery] = client.messages
  assert.equal(discovery.topic, 'homeassistant/event/ring_push/config')
  assert.equal(discovery.options.retain, true)
  const config = JSON.parse(discovery.payload)
  assert.equal(config.state_topic, 'example/ring/events')
  assert.ok(config.event_types.includes('other'))

  client.connected = false
  publishRingPush({})
  assert.equal(client.messages.length, 1)
  client.connect()
  assert.deepEqual(client.messages[1], discovery)
  publishRingPush({ data: null, unexpected: 'fixture' })
  assert.equal(client.messages[2].topic, 'example/ring/events')
  assert.deepEqual(client.messages[2].options, { qos: 1, retain: false })
  assert.equal(JSON.parse(client.messages[2].payload).event_type, 'other')
})

test('disabling the bus removes retained discovery', () => {
  const client = new FakeMqttClient()
  attachRingEvents(client, { publish_events: false })
  client.connect()
  publishRingPush({})
  assert.deepEqual(client.messages, [{
    topic: 'homeassistant/event/ring_push/config', payload: '', options: { qos: 1, retain: true },
  }])
})

test('descriptions require opt-in and an AI description provider', () => {
  const client = new FakeMqttClient()
  client.connect()
  attachRingEvents(client, { include_event_descriptions: true })
  const notification = {
    android_config: { category: 'com.ring.pn.live-event.motion', body: 'A parcel is visible.' },
    data: { event: { description_provider: 'motion, llm' } },
  }
  publishRingPush(notification)
  assert.equal(JSON.parse(client.messages[1].payload).description, 'A parcel is visible.')
  notification.data.event.description_provider = 'motion'
  publishRingPush(notification)
  assert.equal(JSON.parse(client.messages[2].payload).description, undefined)
})

test('the patched Ring receiver publishes to a broker and still routes devices', { timeout: 10000 }, async t => {
  const broker = await Aedes.createBroker()
  const server = createServer(broker.handle)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = `mqtt://127.0.0.1:${server.address().port}`
  const publisher = mqtt.connect(url)
  const subscriber = mqtt.connect(url)
  t.after(async () => {
    await Promise.all([publisher.endAsync(true), subscriber.endAsync(true)])
    await new Promise(resolve => broker.close(resolve))
    await new Promise(resolve => server.close(resolve))
  })
  attachRingEvents(publisher, {})
  await subscriber.subscribeAsync(['ring/events', 'homeassistant/event/ring_push/config'], { qos: 1 })

  const mockReceiver = `data:text/javascript,${encodeURIComponent(`
    export let notify
    export class PushReceiver {
      onCredentialsChanged() {}
      on() {}
      async connect() {}
      onNotification(callback) { notify = callback }
    }
  `)}`
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@eneris/push-receiver') return { url: mockReceiver, shortCircuit: true }
      return nextResolve(specifier, context)
    },
  })
  t.after(() => hook.deregister())
  const { RingApi } = await import('/app/ring-mqtt/node_modules/@tsightler/ring-client-api/lib/api.js')
  const receiver = await import(mockReceiver)
  const ring = new RingApi({ systemId: 'example-test-system' })
  t.after(() => ring.unsubscribe())
  const routed = []
  const device = id => ({ id, processPushNotification: notification => routed.push(notification) })
  const clock = t.mock.method(Date, 'now', () => 100_000)
  await ring.registerPushReceiver([device(17)], [device(18)])
  clock.mock.mockImplementation(() => 103_000)

  async function send(data) {
    const received = new Promise(resolve => {
      function onMessage(topic, payload, packet) {
        if (topic === 'ring/events') {
          subscriber.off('message', onMessage)
          resolve({ event: JSON.parse(payload.toString()), packet })
        }
      }
      subscriber.on('message', onMessage)
    })
    receiver.notify({ message: { data } })
    const { event, packet } = await received
    assert.equal(packet.qos, 1)
    assert.equal(packet.retain, false)
    assert.equal(event.schema_version, 1)
    assert.ok(event.received_at.endsWith('Z'))
    return event
  }

  const modern = await send({
    android_config: '{"category":"com.ring.pn.live-event.motion","body":"A parcel is visible."}',
    data: '{"device":{"id":17,"name":"Fixture Camera"},"event":{"ding":{"id":12345678901234567890,"detection_type":"package"},"description_provider":"llm","live_session":{"streaming_data_hash":"sensitive"}},"location":{"id":"fixture-location"}}',
    img: '{"snapshot_url":"https://example.invalid/signed"}',
  })
  assert.equal(modern.event_type, 'motion')
  assert.equal(modern.event_id, '12345678901234567890')
  assert.equal(modern.device_id, '17')
  assert.equal(modern.location_id, 'fixture-location')
  assert.equal(modern.detection_type, 'package')
  assert.doesNotMatch(JSON.stringify(modern), /Fixture Camera|parcel|snapshot|sensitive/)
  assert.equal(routed[0].data.device.id, 17)

  const legacy = await send({ data: '{"gcmData":{"action":"com.ring.push.INTERCOM_UNLOCK_FROM_APP","alarm_meta":{"device_zid":18}}}' })
  assert.equal(legacy.event_type, 'intercom_unlock')
  assert.equal(legacy.device_id, '18')
  assert.equal(routed[1].data.gcmData.alarm_meta.device_zid, 18)

  const unknown = await send({ android_config: '{"category":"com.ring.pn.future-event"}', data: '{}' })
  assert.equal(unknown.event_type, 'other')
  assert.equal(unknown.category, 'com.ring.pn.future-event')
  assert.equal(routed.length, 2)
})
