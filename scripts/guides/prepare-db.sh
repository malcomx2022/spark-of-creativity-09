#!/bin/sh
# Recrée la base LOCALE des captures des guides utilisateurs et y charge le schéma natif
# (même ordre que la CI, .github/workflows/api-ci.yml). Refuse toute base non locale.
#   GUIDES_DATABASE_URL=postgresql://domicares_app:<mdp>@127.0.0.1:5432/domicares_guides \
#   GUIDES_ADMIN_URL=postgresql://postgres:<mdp>@127.0.0.1:5432/postgres sh scripts/guides/prepare-db.sh
set -eu
: "${GUIDES_DATABASE_URL:?GUIDES_DATABASE_URL requis (base de développement locale)}"
: "${GUIDES_ADMIN_URL:?GUIDES_ADMIN_URL requis (superutilisateur PostgreSQL local, base postgres)}"
host=$(node -e 'console.log(new URL(process.argv[1]).hostname)' "$GUIDES_DATABASE_URL")
case "$host" in localhost|127.0.0.1|'[::1]'|postgres) ;; *) echo "Base non locale refusée : $host" >&2; exit 1 ;; esac
db=$(node -e 'console.log(new URL(process.argv[1]).pathname.slice(1))' "$GUIDES_DATABASE_URL")
app_password=$(node -e 'console.log(decodeURIComponent(new URL(process.argv[1]).password))' "$GUIDES_DATABASE_URL")
case "$db" in *guides*) ;; *) echo "Le nom de la base doit contenir « guides » (base jetable) : $db" >&2; exit 1 ;; esac
target=$(node -e 'const u = new URL(process.argv[1]); u.pathname = "/" + process.argv[2]; console.log(u.toString())' "$GUIDES_ADMIN_URL" "$db")
psql "$GUIDES_ADMIN_URL" -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS \"$db\" WITH (FORCE)" -c "CREATE DATABASE \"$db\""
dir=$(dirname "$0")/../../db/native
for f in 010_roles.sql schema.native.sql 120_drop_rls_optional.sql 130_fixes_heritage.sql 140_academy.sql 150_session_limits.sql 020_grants.sql; do
  psql "$target" -v ON_ERROR_STOP=1 -q -f "$dir/$f" > /dev/null
done
psql "$target" -v ON_ERROR_STOP=1 -q -c "ALTER ROLE domicares_app PASSWORD '$app_password'"
echo "Base $db prête."
