#!/bin/sh
# Runs from the nginx image's /docker-entrypoint.d before nginx starts.
#
# Points nginx's /api/ and /uploads/ at API_UPSTREAM (host:port). nginx looks the
# host up through Docker's DNS, which answers from every network the web
# container is on. If it also joins a shared network (a reverse proxy's), another
# stack's service called `api` can answer there, and this site would show that
# event's data. Set API_UPSTREAM to a name only this stack has, such as the API's
# container name. A malformed value stops the container instead of falling back
# to `api`, because the fallback is what reaches the wrong event.
set -eu

upstream="${API_UPSTREAM:-api:3001}"
conf=/etc/nginx/conf.d/default.conf

if ! printf '%s' "$upstream" | grep -Eq '^[A-Za-z0-9._-]+:[0-9]{1,5}$'; then
  echo "api-upstream: API_UPSTREAM must be host:port, got '$upstream'" >&2
  exit 1
fi

sed -i "s#set \$api_upstream http://[^;]*;#set \$api_upstream http://$upstream;#" "$conf"
echo "api-upstream: proxying /api/ and /uploads/ to $upstream"
