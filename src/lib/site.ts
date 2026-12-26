/**
 * L'ADRESSE DU SITE — écrite ici et nulle part ailleurs.
 *
 * Le courrier a son propre domaine : laplacelocale.app vérifié chez Resend
 * le 15/12/2026 (DNS posés chez Vercel). Un domaine non vérifié = envois
 * refusés ou en spam.
 */

export const DOMAINE = 'laplacelocale.app'
export const SITE = `https://${DOMAINE}`

/**
 * Adresse de retour après un passage chez Stripe (paiement, portail) : on
 * revient sur le domaine d'où la personne est partie (avec ou sans www).
 * Seuls nos domaines sont acceptés ; sinon (localhost, aperçus Vercel) on
 * garde l'adresse configurée.
 */
export function origineDeRetour(hote: string): string {
  if ([DOMAINE, `www.${DOMAINE}`].includes(hote)) return `https://${hote}`
  return process.env.NEXT_PUBLIC_APP_URL ?? SITE
}

/** Domaine des adresses e-mail (expéditeur, désabonnement, contact push). */
export const DOMAINE_COURRIER = DOMAINE
export const COURRIER_LETTRE = `lettre@${DOMAINE_COURRIER}`
/** Adresse de réponse des envois : les réponses arrivent dans la Gmail de Gaëtan (transfert ImprovMX, MX chez Vercel). */
export const COURRIER_CONTACT = `contact@${DOMAINE_COURRIER}`
