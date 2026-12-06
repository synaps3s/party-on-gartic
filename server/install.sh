#!/bin/bash
# The Party server on a Linux machine with nginx and certbot: a systemd service on 127.0.0.1,
# nginx in front of it on the given name, with HTTPS. Run it again any time: it only rewrites
# its own files.
#   sudo bash install.sh party.example.org                    open to everyone
#   sudo bash install.sh party.example.org --cloudflare-only  only Cloudflare (the worker) gets in
set -euo pipefail

DOMAIN="${1:-}"
LOCK="${2:-}"
if [[ ! "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]]; then
  echo "usage: sudo bash install.sh your.domain [--cloudflare-only]" >&2
  exit 1
fi
[[ $EUID -eq 0 ]] || { echo "run it with sudo" >&2; exit 1; }

DIR="$(cd "$(dirname "$0")" && pwd)"
OWNER="$(stat -c %U "$DIR")"
NODE="$(command -v node)"
PORT=8790
SITE=/etc/nginx/sites-available/party-on-gartic
LIVE=/etc/letsencrypt/live/$DOMAIN

[[ -d "$DIR/node_modules/ws" ]] || sudo -u "$OWNER" bash -c "cd '$DIR' && npm ci --omit=dev"

cat > /etc/systemd/system/party-on-gartic.service <<EOF
[Unit]
Description=Party on Gartic server
After=network.target

[Service]
User=$OWNER
WorkingDirectory=$DIR
Environment=PORT=$PORT
Environment=HOST=127.0.0.1
Environment=LINKS_FILE=$DIR/links.json
ExecStart=$NODE $DIR/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$DIR
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable party-on-gartic >/dev/null
systemctl restart party-on-gartic

allow=""
if [[ "$LOCK" == "--cloudflare-only" ]]; then
  for ip in $(curl -fsS https://www.cloudflare.com/ips-v4) $(curl -fsS https://www.cloudflare.com/ips-v6); do
    allow+="        allow $ip;"$'\n'
  done
  allow="        allow 127.0.0.1;"$'\n'"        allow ::1;"$'\n'"$allow        deny all;"$'\n'
fi

proxy="    location / {
$allow        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection \$party_connection;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_read_timeout 1h;
        proxy_send_timeout 1h;
    }"

head="map \$http_upgrade \$party_connection {
    default upgrade;
    ''      close;
}"

# plain http first: certbot needs it for the first certificate
if [[ ! -f "$LIVE/fullchain.pem" ]]; then
  cat > "$SITE" <<EOF
$head

server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
$proxy
}
EOF
  ln -sf "$SITE" /etc/nginx/sites-enabled/party-on-gartic
  nginx -t
  systemctl reload nginx
  certbot certonly --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email \
    --deploy-hook "systemctl reload nginx"
fi

ssl_extra=""
[[ -f /etc/letsencrypt/options-ssl-nginx.conf ]] && ssl_extra+="    include /etc/letsencrypt/options-ssl-nginx.conf;"$'\n'
[[ -f /etc/letsencrypt/ssl-dhparams.pem ]] && ssl_extra+="    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;"$'\n'

cat > "$SITE" <<EOF
$head

server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    location / { return 301 https://\$host\$request_uri; }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name $DOMAIN;
    ssl_certificate $LIVE/fullchain.pem;
    ssl_certificate_key $LIVE/privkey.pem;
$ssl_extra
$proxy
}
EOF
ln -sf "$SITE" /etc/nginx/sites-enabled/party-on-gartic
nginx -t
systemctl reload nginx

sleep 1
systemctl is-active --quiet party-on-gartic && echo "Party server up: wss://$DOMAIN" || { echo "the service did not start:" >&2; journalctl -u party-on-gartic -n 20 --no-pager >&2; exit 1; }
