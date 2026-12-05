#!/usr/bin/env bash
# The only way to push migrations to the PRODUCTION Supabase project. Everything else (npx supabase
# db push --remote, npm run test:live, npm run dev) targets the dev project the CLI is linked to.
# It links production for one command and always relinks dev afterwards, even after an error.
#
#   ./scripts/supabase-prod.sh dry-run                                 # show what would change
#   CONFIRM_PROD=yuzgsoemkvbowikkomsw ./scripts/supabase-prod.sh apply  # push, after a person approved the dry-run
#
# Add --include-seed after the mode to include supabase/seed.sql.
set -euo pipefail

PROD_REF="yuzgsoemkvbowikkomsw"
DEV_REF="ygacqgvdesbteppeulnq"
MODE="${1:-}"
SEED_FLAG="${2:-}"

if [[ "$MODE" != "dry-run" && "$MODE" != "apply" ]]; then
  echo "Usage: $0 dry-run|apply [--include-seed]" >&2
  exit 2
fi
if [[ -n "$SEED_FLAG" && "$SEED_FLAG" != "--include-seed" ]]; then
  echo "Unknown option: $SEED_FLAG" >&2
  exit 2
fi
# Why a typed ref: an approval has to name the project it changes, so a copied command or a
# shell history entry can't push to production by accident.
if [[ "$MODE" == "apply" && "${CONFIRM_PROD:-}" != "$PROD_REF" ]]; then
  echo "Refusing to push to production: set CONFIRM_PROD=$PROD_REF after the dry-run was approved." >&2
  exit 1
fi

relink_dev() {
  echo "Relinking the CLI to dev ($DEV_REF)."
  npx supabase link --project-ref "$DEV_REF" >/dev/null
}
trap relink_dev EXIT

echo "Linking the CLI to PRODUCTION ($PROD_REF) for this command only."
npx supabase link --project-ref "$PROD_REF" >/dev/null

echo "Dry run against production:"
npx supabase db push --remote --dry-run ${SEED_FLAG:+"$SEED_FLAG"}

if [[ "$MODE" == "apply" ]]; then
  echo "Pushing to production."
  npx supabase db push --remote --yes ${SEED_FLAG:+"$SEED_FLAG"}
fi
