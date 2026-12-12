-- =============================================================================
-- 150_session_limits.sql — Durée maximale des sessions (document 15 §102, lot C).
--
-- Le jeton de renouvellement repartait pour 30 jours à chaque rotation : une session utilisée
-- régulièrement (ou un jeton volé) ne s'arrêtait jamais. Chaque ligne de refresh_tokens porte
-- désormais le début de sa session (`family_started_at`, recopié de rotation en rotation) ; l'API
-- borne l'expiration de chaque nouveau jeton à ce début + la durée maximale du rôle
-- (SESSION_MAX_AGE_SECONDS, ADMIN_SESSION_MAX_AGE_SECONDS).
--
-- Idempotent ; à exécuter après 140_academy.sql et avant 020_grants.sql.
-- Base neuve : monté dans docker-entrypoint-initdb.d (29_session_limits.sql) et rejoué par la CI.
-- Base déjà installée : à appliquer AVANT de déployer l'API qui lit cette colonne (sinon le
-- renouvellement des sessions échoue), après sauvegarde, en lisant le fichier sur l'hôte :
--   docker compose --project-directory deploy/vps exec -T postgres \
--     psql -U postgres -d domicares -v ON_ERROR_STOP=1 < db/native/150_session_limits.sql
--   docker compose --project-directory deploy/vps exec -T postgres \
--     psql -U postgres -d domicares -v ON_ERROR_STOP=1 < db/native/020_grants.sql
-- Les sessions existantes reçoivent leur vrai début (plus ancienne ligne de leur famille) : une
-- session ouverte depuis plus longtemps que la durée maximale de son rôle se termine à son
-- prochain renouvellement (nouvelle connexion demandée une fois).
-- Retour arrière : db/native/rollback/150_session_limits.down.sql (après retour à l'API précédente).
-- =============================================================================
BEGIN;

ALTER TABLE public.refresh_tokens ADD COLUMN IF NOT EXISTS family_started_at timestamp with time zone;

UPDATE public.refresh_tokens r
   SET family_started_at = f.started_at
  FROM (SELECT family_id, min(created_at) AS started_at FROM public.refresh_tokens GROUP BY family_id) f
 WHERE r.family_id = f.family_id
   AND r.family_started_at IS NULL;

ALTER TABLE public.refresh_tokens ALTER COLUMN family_started_at SET DEFAULT now();
ALTER TABLE public.refresh_tokens ALTER COLUMN family_started_at SET NOT NULL;

COMMENT ON COLUMN public.refresh_tokens.family_started_at IS
  'Début de la session (connexion), recopié à chaque rotation ; borne la durée maximale de la session (document 15 §102).';

COMMIT;
