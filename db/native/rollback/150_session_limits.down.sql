-- rollback/150_session_limits.down.sql — Retour arrière de db/native/150_session_limits.sql.
-- À n'exécuter qu'après le retour à une API qui ne lit pas `family_started_at` :
--     psql -U postgres -d domicares -v ON_ERROR_STOP=1 -f - < db/native/rollback/150_session_limits.down.sql
BEGIN;
ALTER TABLE public.refresh_tokens DROP COLUMN IF EXISTS family_started_at;
COMMIT;
