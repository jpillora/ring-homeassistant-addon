# The patched JavaScript is platform-independent. Run the patch on the builder's native CPU.
ARG RING_MQTT_BASE=docker.io/tsightler/ring-mqtt:5.9.3@sha256:4a4e0db460d7023aa5851ff25491401fd23b2fd153b7269af481f0953cd6f00a
FROM --platform=$BUILDPLATFORM ${RING_MQTT_BASE} AS patch
WORKDIR /app/ring-mqtt
COPY ring-events.mjs ./lib/ring-events.mjs
COPY patch-upstream.mjs /tmp/patch-upstream.mjs
RUN node /tmp/patch-upstream.mjs

FROM ${RING_MQTT_BASE}
COPY --from=patch /app/ring-mqtt/lib/ring-events.mjs /app/ring-mqtt/lib/ring-events.mjs
COPY --from=patch /app/ring-mqtt/lib/mqtt.js /app/ring-mqtt/lib/mqtt.js
COPY --from=patch /app/ring-mqtt/node_modules/@tsightler/ring-client-api/lib/api.js /app/ring-mqtt/node_modules/@tsightler/ring-client-api/lib/api.js
ARG VERSION
LABEL io.hass.name="Ring with Video Streaming and Push Events" \
      io.hass.description="Ring devices, RTSP video, and a Ring push event stream over MQTT" \
      io.hass.version=$VERSION \
      org.opencontainers.image.title="Ring Home Assistant Add-on" \
      org.opencontainers.image.description="Ring-MQTT with a generic Ring push event stream" \
      org.opencontainers.image.source="https://github.com/jpillora/ring-homeassistant-addon" \
      org.opencontainers.image.documentation="https://github.com/jpillora/ring-homeassistant-addon" \
      org.opencontainers.image.version=$VERSION
