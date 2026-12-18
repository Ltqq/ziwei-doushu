FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run build -- --webpack

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates zstd && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /app/data && chown node:node /app/data
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 ZIWEI_DATA_DIR=/app/data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build /app/scripts/import-readings.mjs ./scripts/
COPY --from=build /app/node_modules/opencc-js/LICENSE /app/node_modules/opencc-js/THIRD_PARTY_LICENSES.md ./licenses/opencc-js/
COPY --from=build /app/node_modules/opencc-js/LICENSES ./licenses/opencc-js/LICENSES/
COPY --from=build /app/LICENSE /app/DATASET-LICENSE ./
COPY --from=build /app/lib/reading/rules/LICENSE ./LICENSE-ziwei-research
USER node
EXPOSE 3000
CMD ["node","server.js"]
