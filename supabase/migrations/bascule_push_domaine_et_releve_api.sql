-- Bascule de l'ancien domaine vers laplacelocale.app (décembre 2026).
-- (Table appels_ancien_domaine supprimée le 26/12/2026, à la coupure.)
--
-- 1. push_subscriptions.domaine : le domaine sur lequel l'appareil s'est
--    abonné. Un abonnement push est lié au domaine : celui pris sur l'ancien
--    ne vaut plus rien le jour où l'ancien domaine est coupé. NULL = abonnement
--    antérieur à cette colonne, donc pris sur l'ancien domaine (les 18 lignes
--    existantes datent de juin à novembre 2026). Sert au bandeau
--    « Réactivez vos notifications ».
--
-- 2. appels_ancien_domaine : relevé temporaire des appels /api reçus sur
--    l'ancien domaine (collecteurs, webhooks, vieilles apps), pour savoir qui
--    reste à migrer avant de couper. Ni IP ni paramètres d'URL. À supprimer
--    après la coupure. RLS sans policy : service role seulement.

ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS domaine text;

CREATE TABLE IF NOT EXISTS appels_ancien_domaine (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recu_le    timestamptz NOT NULL DEFAULT now(),
  methode    text NOT NULL,
  chemin     text NOT NULL,
  user_agent text,
  referer    text
);

ALTER TABLE appels_ancien_domaine ENABLE ROW LEVEL SECURITY;
