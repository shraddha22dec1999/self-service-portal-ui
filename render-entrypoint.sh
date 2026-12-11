#!/bin/sh
set -eu

: "${BFF_URL:?BFF_URL is required}"
: "${PORTAL_ACCESS_USERNAME:?PORTAL_ACCESS_USERNAME is required}"
: "${PORTAL_ACCESS_PASSWORD:?PORTAL_ACCESS_PASSWORD is required}"

htpasswd -Bbc /etc/nginx/.htpasswd "$PORTAL_ACCESS_USERNAME" "$PORTAL_ACCESS_PASSWORD"
envsubst '$BFF_URL' < /etc/nginx/render-nginx.conf.template > /etc/nginx/conf.d/default.conf
exec nginx -g 'daemon off;'
