-- stripe_events : événements Stripe déjà traités par /api/stripe/webhook.
--
-- Stripe peut livrer le même événement plusieurs fois (renvois après échec,
-- deux webhooks pendant le changement de domaine de décembre 2026). Le
-- webhook insère event.id avant de traiter : si la ligne existe déjà, il
-- répond 200 sans rien refaire. Si le traitement échoue, il retire la ligne
-- pour que le renvoi de Stripe soit traité.
--
-- RLS activée sans policy : seul le service role (supabaseAdmin) y accède.

CREATE TABLE IF NOT EXISTS stripe_events (
  id          text PRIMARY KEY,
  type        text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE stripe_events ENABLE ROW LEVEL SECURITY;
