# Ring Home Assistant Add-on

Ring-MQTT with a generic MQTT stream of Ring push notifications. The add-on uses the same Ring sign-in, push receiver, and MQTT connection for the existing Ring-MQTT entities and the event stream.

## Install

1. Install and start Mosquitto Broker, and set up the MQTT integration in Home Assistant.
2. In **Settings → Add-ons → Add-on Store → Repositories**, add `https://github.com/jpillora/ring-homeassistant-addon`.
3. Install and start **Ring with Video Streaming and Push Events**.
4. Open the add-on Web UI and sign in to Ring. Complete Ring's two-factor authentication when prompted.
5. Open **Settings → Devices & services → MQTT** and look for **Ring Push**. Alternatively, listen to `ring/events` from the MQTT integration's configuration page, then press a doorbell or trigger camera motion.

[Open the repository in Home Assistant](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fjpillora%2Fring-homeassistant-addon)

## Devices and features

The image layers the event bridge over Ring-MQTT 5.9.3. It retains that release's MQTT entities and controls for compatible cameras, doorbells, chimes, intercom unlock, alarms, smart lighting, and paired devices. This includes snapshots, RTSP live view, recorded-event playback with an eligible Ring subscription, and supported device controls such as lights, sirens, motion settings, and chime volume. Cameras require a manually configured Generic Camera entity to display the RTSP stream in Home Assistant. [Supported devices and controls](https://github.com/tsightler/ring-mqtt/wiki#supported-devices-and-features) · [Video setup](https://github.com/tsightler/ring-mqtt/wiki/Video-Streaming)

The native Home Assistant Ring integration can run alongside this add-on and provides its own live-view camera entities, two-way talk on supported devices, and intercom volume controls. Ring-MQTT provides intercom ring and unlock through MQTT. Installing both can expose duplicate devices or entities. If migrating from the upstream Ring-MQTT add-on, stop it before starting this add-on to avoid publishing identical MQTT device IDs. Sign in to Ring again through this add-on's Web UI. [Native Ring integration features](https://www.home-assistant.io/integrations/ring/)

## Push events

Subscribe to `ring/events` for every Ring push notification accepted by the upstream receiver, including categories without a device handler. Home Assistant discovers `event.ring_push` over MQTT. An unrecognized category uses `event_type: other` and includes the original `category` when available.

```json
{
  "schema_version": 1,
  "event_type": "motion",
  "category": "com.ring.pn.live-event.motion",
  "received_at": "2026-01-01T00:00:00.000Z",
  "device_id": "17",
  "location_id": "fixture-location",
  "event_id": "12345678901234567890",
  "detection_type": "package"
}
```

Event types include `motion`, `ding`, `intercom_ding`, `intercom_unlock`, `alarm_disarmed`, `alarm_armed_home`, `alarm_armed_away`, `alarm_siren`, `alarm_silenced`, and `other`. `schema_version`, `event_type`, and `received_at` are always present. Ring's payload determines which other fields appear. IDs are strings. Optional fields include `created_at`, `device_kind`, `subtype`, and `detection_type`.

The stream represents notifications Ring sends to the signed-in account. MQTT device topics continue to carry equipment state changes. The upstream receiver skips likely replays in its initial two-second window. Event messages use MQTT QoS 1 without retention. Subscribers may see a duplicate on reconnect, and notifications received while the broker is disconnected are dropped. Use `event_id` for deduplication when Ring supplies it.

The stream includes selected event metadata. Raw notification payloads, device names, signed URLs, and credentials are excluded. Enable `include_event_descriptions` to include Ring's AI-generated `description` when available. The broker and Home Assistant can record that text.

For an automation that only triggers on package motion, use an MQTT trigger and inspect `trigger.payload_json`:

```yaml
triggers:
  - trigger: mqtt
    topic: ring/events
conditions:
  - condition: template
    value_template: >-
      {{ trigger.payload_json.get('event_type') == 'motion'
         and trigger.payload_json.get('detection_type') == 'package' }}
```

## Image publishing

GitHub Actions builds and tests the image on pull requests. Pushes to `main` publish the Supervisor version and `latest` to `ghcr.io/jpillora/ring-homeassistant-addon` for amd64, arm64, arm/v7, and arm/v6. Bump `version` in `ring/config.yaml` for changes you want Supervisor to offer as an update. The upstream image is pinned by digest, and the build checks the Ring-MQTT and Ring client versions and the injection points before applying the overlay.

The upstream Ring-MQTT software and add-on configuration are MIT licensed. [Ring-MQTT source](https://github.com/tsightler/ring-mqtt) · [Upstream add-on](https://github.com/tsightler/ring-mqtt-ha-addon)
