#!/usr/bin/env bash
# Builds the production image and checks its startup contract (issue #60):
# - missing or unsafe endpoints stop the container;
# - runtime endpoints reach the served /config.js, uncached, over build defaults;
# - the served code contains no browser credential or localhost endpoint;
# - build arguments and a local .env file never reach the served code.
# Usage: scripts/test-docker-image.sh  (needs Docker, curl and tar)
set -euo pipefail

for tool in docker curl tar; do
    command -v "$tool" >/dev/null || { echo "$tool is required" >&2; exit 2; }
done

root=$(cd "$(dirname "$0")/.." && pwd)
image=asi-explorer-config-test:$$
label=asi-explorer-config-test=$$
failures=0
work=$(mktemp -d)
last_id_file="$work/last-container-id"

cleanup() {
    for id in $(docker ps -aq --filter "label=$label"); do
        docker rm -f "$id" >/dev/null 2>&1 || true
    done
    docker image rm -f "$image" "$image-defaults" >/dev/null 2>&1 || true
    rm -rf "$work"
}
trap cleanup EXIT

pass() { echo "ok   $1"; }
fail() { echo "FAIL $1" >&2; failures=$((failures + 1)); }

HTTP_URL=https://hasura.example.test/v1/graphql
WS_URL=wss://hasura.example.test/v1/graphql
NODE_URL=https://node.example.test:40453

docker build -q --target production -t "$image" "$root" >/dev/null

# The second image is built from a copy of the context with a developer .env
# file. .dockerignore must keep it out of the build.
context="$work/context"
mkdir "$context"
tar -C "$root" --exclude=./node_modules --exclude=./build --exclude=./.git -cf - . | tar -C "$context" -xf -
printf '%s\n' REACT_APP_GRAPHQL_URL=https://dotenv.example.test/v1/graphql \
    REACT_APP_GRAPHQL_WS_URL=wss://dotenv.example.test/v1/graphql > "$context/.env"
docker build -q --target production -t "$image-defaults" \
    --build-arg REACT_APP_GRAPHQL_URL=https://build-default.example.test/v1/graphql \
    --build-arg REACT_APP_GRAPHQL_WS_URL=wss://build-default.example.test/v1/graphql \
    "$context" >/dev/null

# shellcheck source=scripts/lib/served-js.sh
. "$root/scripts/lib/served-js.sh"

# Docker can return from `wait` a moment before the last log lines are
# readable, so poll briefly instead of failing a valid exit-code check.
wait_for_log() {
    local id=$1 message=$2 attempt
    for attempt in $(seq 1 20); do
        if docker logs "$id" 2>&1 | grep -q -- "$message"; then
            return 0
        fi
        sleep 0.25
    done
    return 1
}

# expect_exit NAME MESSAGE IMAGE [ENV...]: the container must stop with MESSAGE in its log.
expect_exit() {
    local name=$1 message=$2 tag=$3
    shift 3
    local args=() id code
    for pair in "$@"; do args+=(-e "$pair"); done
    id=$(docker run -d --label "$label" "${args[@]}" "$tag")
    code=$(timeout 30 docker wait "$id" || echo running)
    if [ "$code" != running ] && [ "$code" != 0 ] && wait_for_log "$id" "$message"; then
        pass "$name (exit $code)"
    else
        fail "$name (exit $code)"; docker logs "$id" 2>&1 | tail -5 >&2
    fi
}

# serve IMAGE [ENV...]: starts the container and prints its base URL.
serve() {
    local tag=$1 args=() id port
    shift
    for pair in "$@"; do args+=(-e "$pair"); done
    # Same host alias as docker-compose.standalone.yml: nginx resolves the indexer
    # status upstream at startup.
    id=$(docker run -d --label "$label" --add-host host.docker.internal:host-gateway \
        -p 127.0.0.1::80 "${args[@]}" "$tag")
    printf '%s' "$id" > "$last_id_file"
    port=$(docker port "$id" 80/tcp | head -1 | sed 's/.*://')
    for _ in $(seq 1 30); do
        curl -fsS "http://127.0.0.1:$port/" >/dev/null 2>&1 && break
        sleep 1
    done
    echo "http://127.0.0.1:$port"
}

expect_exit "rejects a container without endpoints" "REACT_APP_GRAPHQL_URL is required" "$image"
expect_exit "rejects a container without a WebSocket endpoint" "REACT_APP_GRAPHQL_WS_URL is required" \
    "$image" REACT_APP_GRAPHQL_URL=$HTTP_URL
expect_exit "rejects an unsafe endpoint" "REACT_APP_GRAPHQL_URL must be" \
    "$image" 'REACT_APP_GRAPHQL_URL=https://x.example.test/"});alert(1);//' REACT_APP_GRAPHQL_WS_URL=$WS_URL
expect_exit "rejects an address upstream without HTTP(S)" "INDEXER_ADDRESS_URL must be" \
    "$image" REACT_APP_GRAPHQL_URL=$HTTP_URL REACT_APP_GRAPHQL_WS_URL=$WS_URL \
    INDEXER_ADDRESS_URL=ftp://x.example.test/address/
expect_exit "rejects an address upstream without a trailing slash" "INDEXER_ADDRESS_URL must be" \
    "$image" REACT_APP_GRAPHQL_URL=$HTTP_URL REACT_APP_GRAPHQL_WS_URL=$WS_URL \
    INDEXER_ADDRESS_URL=https://x.example.test/api/address

base=$(serve "$image" REACT_APP_GRAPHQL_URL=$HTTP_URL REACT_APP_GRAPHQL_WS_URL=$WS_URL REACT_APP_RCHAIN_NODE_URL=$NODE_URL)
config=$(curl -fsS -D "$work/config-headers" "$base/config.js")
expected="window.__ASI_EXPLORER_CONFIG__ = Object.freeze({\"REACT_APP_GRAPHQL_URL\":\"$HTTP_URL\",\"REACT_APP_GRAPHQL_WS_URL\":\"$WS_URL\",\"REACT_APP_INDEXER_API_URL\":\"/api/indexer\",\"REACT_APP_RCHAIN_NODE_URL\":\"$NODE_URL\"});"
[ "$config" = "$expected" ] && pass "serves runtime endpoints in /config.js" || { fail "served /config.js"; echo "$config" >&2; }
grep -qi '^cache-control: no-store' "$work/config-headers" && pass "/config.js is not cached" || fail "/config.js cache headers"
curl -fsS -D "$work/index-headers" -o /dev/null "$base/"
grep -qi '^cache-control: no-cache' "$work/index-headers" \
    && pass "index.html revalidates in the browser" \
    || fail "index.html cache headers"
curl -fsS -D "$work/route-headers" -o "$work/route-body" "$base/pending"
grep -qi '^cache-control: no-cache' "$work/route-headers" \
    && pass "SPA routes revalidate in the browser" \
    || fail "SPA route cache headers"
grep -q 'src="/config.js"' "$work/route-body" \
    && pass "SPA routes serve the entry HTML" \
    || fail "SPA route body"
for headers in "$work/index-headers" "$work/config-headers"; do
    grep -qiE "^content-security-policy:.*connect-src 'self' http: https: ws: wss:" "$headers" \
        && pass "browser CSP permits HTTP and WebSocket endpoints ($(basename "$headers"))" \
        || fail "browser CSP blocks cross-origin WebSocket endpoints ($(basename "$headers"))"
done
curl -fsS "$base/" | grep -q 'src="/config.js"' && pass "index.html loads /config.js" || fail "index.html does not load /config.js"
last_id=$(cat "$last_id_file")
docker exec "$last_id" grep -q 'proxy_pass http://host.docker.internal:9090/api/address/;' \
    /etc/nginx/conf.d/default.conf \
    && pass "default address upstream is derived from the status URL" \
    || fail "default address upstream"

base=$(serve "$image" REACT_APP_GRAPHQL_URL=$HTTP_URL REACT_APP_GRAPHQL_WS_URL=$WS_URL \
    INDEXER_ADDRESS_URL=http://host.docker.internal:9090/api/indexer/address/)
last_id=$(cat "$last_id_file")
docker exec "$last_id" grep -q 'proxy_pass http://host.docker.internal:9090/api/indexer/address/;' \
    /etc/nginx/conf.d/default.conf \
    && pass "INDEXER_ADDRESS_URL overrides the address upstream" \
    || fail "INDEXER_ADDRESS_URL override"

served_js_absent "served JavaScript has no credential or localhost endpoint" "$base" \
    'x-hasura-admin-secret|REACT_APP_(HASURA_ADMIN_SECRET|AUTH_TOKEN)|localhost:(8080|40453)'

base=$(serve "$image-defaults")
curl -fsS "$base/config.js" | grep -q '"REACT_APP_GRAPHQL_URL":"https://build-default.example.test/v1/graphql"' \
    && pass "build arguments act as defaults" || fail "build-argument defaults"
served_js_absent "build arguments and .env stay out of the served JavaScript" "$base" '(build-default|dotenv)\.example\.test'
base=$(serve "$image-defaults" REACT_APP_GRAPHQL_URL=$HTTP_URL REACT_APP_GRAPHQL_WS_URL=$WS_URL)
curl -fsS "$base/config.js" | grep -q "\"REACT_APP_GRAPHQL_URL\":\"$HTTP_URL\"" \
    && pass "runtime variables override build defaults" || fail "runtime override of build defaults"

if [ "$failures" -ne 0 ]; then
    echo "$failures image check(s) failed" >&2
    exit 1
fi
echo "all image checks passed"
