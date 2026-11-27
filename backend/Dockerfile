# Build-context = repo-root (zie docker-compose.yml). Eén image bevat PocketBase + de PWA.
#
# Stage 1: test en bouw de web-app. Een falende test of typefout laat de hele image-build falen.
FROM node:24-alpine AS web
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
# GEEN EXPO_PUBLIC_API_URL: de webversie gebruikt dezelfde origin als waar ze geserveerd wordt.
RUN node --test src/core/model.test.ts \
 && npx tsc --noEmit \
 && npx expo export --platform web

# Stage 2: PocketBase (vastgepind, met checksum-controle)
FROM alpine:3.20
ARG PB_VERSION=0.40.6
ARG TARGETARCH=amd64
RUN apk add --no-cache ca-certificates unzip wget \
 && cd /tmp \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" \
 && grep "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" checksums.txt | sha256sum -c - \
 && unzip -q "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" -d /pb \
 && rm -f /tmp/* && chmod +x /pb/pocketbase
COPY backend/pb_migrations /pb/pb_migrations
COPY backend/pb_hooks /pb/pb_hooks
COPY --from=web /app/dist /pb/pb_public
EXPOSE 8090
CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb_data", "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks"]
