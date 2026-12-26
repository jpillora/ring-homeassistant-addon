## Setup

Start the add-on with the Home Assistant MQTT integration and Mosquitto Broker running. Open **Web UI** and sign in to Ring with two-factor authentication. MQTT credentials are discovered from Supervisor by default.

## Settings

| Option | Purpose |
|---|---|
| `publish_events` | Publish the stream on `ring/events` and discover the Ring Push event entity. Enabled by default. |
| `include_event_descriptions` | Include AI-generated event descriptions when Ring provides them. Disabled by default. |
| `mqtt_url` | Override the Supervisor MQTT broker and credentials. |
| `mqtt_options` | Advanced MQTT connection options such as a certificate path. |
| `livestream_user`, `livestream_pass` | Protect the RTSP server with credentials. Configure these before exposing port 8554. |
| `disarm_code` | Require a code to disarm the Home Assistant alarm control panel. |
| `enable_cameras` | Discover camera and chime MQTT entities. |
| `enable_modes` | Discover location modes for compatible sites. |
| `enable_panic` | Expose Ring Alarm panic controls. |
| `location_ids` | Limit Ring-MQTT device discovery to selected locations. The event stream follows the push notifications Ring sends to the account. |
| `debug` | Select upstream logging namespaces. |
| `branch` | Use the bundled and tested Ring-MQTT release. |

[Event format and examples](https://github.com/jpillora/ring-homeassistant-addon#push-events) · [Ring-MQTT configuration](https://github.com/tsightler/ring-mqtt/wiki/Configuration-Details) · [Video streaming](https://github.com/tsightler/ring-mqtt/wiki/Video-Streaming)
