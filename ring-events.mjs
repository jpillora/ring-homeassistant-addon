const eventTypes = new Map([
  ['com.ring.pn.live-event.motion', 'motion'],
  ['com.ring.push.handle_new_motion', 'motion'],
  ['com.ring.pn.live-event.ding', 'ding'],
  ['com.ring.push.handle_new_ding', 'ding'],
  ['com.ring.pn.live-event.intercom', 'intercom_ding'],
  ['com.ring.push.intercom_unlock_from_app', 'intercom_unlock'],
  ['com.ring.push.handle_new_security_panel_mode_none_notice', 'alarm_disarmed'],
  ['com.ring.push.handle_new_security_panel_mode_some_notice', 'alarm_armed_home'],
  ['com.ring.push.handle_new_security_panel_mode_all_notice', 'alarm_armed_away'],
  ['com.ring.push.handle_new_user_sound_siren', 'alarm_siren'],
  ['com.ring.push.handle_new_non_alarm_siren_silenced', 'alarm_silenced'],
])
const discoveryTopic = 'homeassistant/event/ring_push/config'
let publish

// Ring's decoder already preserves integers beyond JavaScript's safe range as strings.
function identifier(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return String(value)
  }
  return typeof value === 'string' && /^[0-9a-z_-]{1,128}$/i.test(value) ? value : undefined
}

function label(value) {
  return typeof value === 'string' && /^[0-9a-z_.-]{1,128}$/i.test(value) ? value : undefined
}

function timestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value)
    ? value : undefined
}

function encodeEvent(notification, descriptions) {
  const android = notification.android_config
  const data = notification.data
  const legacy = data?.gcmData ?? notification.gcmData
  const category = label(android?.category) ?? label(legacy?.action) ?? label(notification.action)
  const event = data?.event
  const ding = event?.ding ?? legacy?.ding
  const hasDescription = descriptions && typeof android?.body === 'string' &&
    typeof event?.description_provider === 'string' &&
    event.description_provider.split(',').some(provider => provider.trim() === 'llm')

  return JSON.stringify({
    schema_version: 1,
    event_type: eventTypes.get(category?.toLowerCase()) ?? 'other',
    category,
    received_at: new Date().toISOString(),
    device_id: identifier(data?.device?.id ?? legacy?.alarm_meta?.device_zid ?? ding?.doorbot_id),
    location_id: identifier(data?.location?.id ?? legacy?.alarm_meta?.location_id),
    event_id: identifier(ding?.id ?? event?.eventito?.timestamp),
    created_at: timestamp(ding?.created_at),
    device_kind: label(data?.device?.kind),
    subtype: label(ding?.subtype ?? legacy?.subtype),
    detection_type: label(ding?.detection_type ?? event?.eventito?.type),
    description: hasDescription ? android.body.slice(0, 2048) : undefined,
  })
}

export function attachRingEvents(client, config) {
  const enabled = config.publish_events !== false
  const topic = `${config.ring_topic ?? 'ring'}/events`
  const discovery = enabled ? JSON.stringify({
    name: 'Ring Push',
    default_entity_id: 'event.ring_push',
    unique_id: 'ring_mqtt_push_events',
    state_topic: topic,
    event_types: [...new Set(eventTypes.values()), 'other'],
  }) : ''

  const announce = () => client.publish(discoveryTopic, discovery, { qos: 1, retain: true })
  client.on('connect', announce)
  if (client.connected) announce()

  // This uses the same authenticated broker connection and account as the device bridge.
  publish = enabled ? notification => {
    if (client.connected) {
      client.publish(topic, encodeEvent(notification, config.include_event_descriptions === true), {
        qos: 1,
        retain: false,
      })
    }
  } : undefined
}

export function publishRingPush(notification) {
  try {
    publish?.(notification)
  } catch {
    // The upstream handler must still process the notification, even if publication fails.
    console.warn('Could not publish Ring push event over MQTT')
  }
}
