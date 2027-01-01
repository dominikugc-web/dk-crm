#!/bin/bash
# Meldedienst hochladen. Vorher einmal anmelden: ~/Projects/stempeluhr/push/node_modules/.bin/wrangler login
set -euo pipefail
cd "$(dirname "$0")"
W="$HOME/Projects/stempeluhr/push/node_modules/.bin/wrangler"
"$W" deploy
sed -E 's/^VAPID_PRIVATE="(.*)"$/\1/' .dev.vars | tr -d '\n' | "$W" secret put VAPID_PRIVATE
