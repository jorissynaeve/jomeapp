#!/bin/bash
# Deploy van JomeApp op de Docker-host. Installatie (als root, eenmalig):
#   install -m 0750 -o root -g root deploy/jomeapp-deploy.sh /usr/local/bin/jomeapp-deploy
#   echo 'jenkins ALL=(root) NOPASSWD: /usr/local/bin/jomeapp-deploy *' > /etc/sudoers.d/jomeapp-deploy
#   chmod 440 /etc/sudoers.d/jomeapp-deploy && visudo -cf /etc/sudoers.d/jomeapp-deploy
#
# Gebruik (door Jenkins):  sudo -n /usr/local/bin/jomeapp-deploy <commit-sha>
#
# Bewust ENKEL dit script voor Jenkins (geen docker-groep): het haalt zelf de gevraagde commit uit de
# vaste GitHub-repo en bouwt die; Jenkins levert dus geen paden of compose-bestanden aan.
set -euo pipefail

REPO="https://github.com/jorissynaeve/jomeapp.git"
DIR="/opt/jomeapp"
SHA="${1:-}"

[[ "$SHA" =~ ^[0-9a-f]{7,40}$ ]] || { echo "Gebruik: $0 <commit-sha>" >&2; exit 2; }

if [ ! -d "$DIR/.git" ]; then
  git clone --quiet "$REPO" "$DIR"
fi
cd "$DIR"
git fetch --quiet origin main
git checkout --quiet --detach "$SHA"
echo "Deploy commit: $(git rev-parse --short HEAD)"

cd "$DIR/backend"
docker compose -p jomeapp up -d --build

for i in $(seq 1 30); do
  if docker exec jomeapp-pocketbase wget -q --spider http://127.0.0.1:8090/api/health; then
    echo "jomeapp healthy"
    docker image prune -f >/dev/null   # oude, niet meer gebruikte image-lagen opruimen (schijf is krap)
    exit 0
  fi
  sleep 2
done
echo "PocketBase werd niet healthy" >&2
docker logs --tail 50 jomeapp-pocketbase >&2 || true
exit 1
