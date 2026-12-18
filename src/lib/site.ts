/**
 * L'ADRESSE DU SITE — écrite ici et nulle part ailleurs.
 *
 * Décembre 2026 : laplaceduvillage.app → laplacelocale.app (demande du
 * titulaire de la marque « Place du village »). L'ancien domaine reste
 * à nous et redirige vers le nouveau ; il figure dans ANCIENS_DOMAINES
 * pour que ses vieux liens (posts, page Village) restent reconnus comme
 * internes.
 *
 * Le courrier a son propre domaine : laplacelocale.app vérifié chez Resend
 * le 15/12/2026 (DNS posés chez Vercel). Un domaine non vérifié = envois
 * refusés ou en spam.
 */

export const DOMAINE = 'laplacelocale.app'
export const SITE = `https://${DOMAINE}`

export const ANCIENS_DOMAINES = ['laplaceduvillage.app', 'www.laplaceduvillage.app']

/**
 * Adresse de retour après un passage chez Stripe (paiement, portail) : on
 * revient sur le domaine d'où la personne est partie. Indispensable tant que
 * l'app Android v10 vit sur l'ancien domaine : un retour vers laplacelocale.app
 * l'ouvrirait avec une barre d'adresse et sans la session. Seuls nos domaines
 * sont acceptés ; sinon (localhost, aperçus Vercel) on garde l'adresse configurée.
 */
export function origineDeRetour(hote: string): string {
  if ([DOMAINE, `www.${DOMAINE}`, ...ANCIENS_DOMAINES].includes(hote)) return `https://${hote}`
  return process.env.NEXT_PUBLIC_APP_URL ?? SITE
}

/**
 * Remplace l'ancien domaine par le nouveau dans un texte figé : les gabarits
 * de mails fournis tels quels par Gaëtan, qu'on ne réécrit pas à la main.
 */
export function versDomaineActuel(texte: string): string {
  return texte.split('laplaceduvillage.app').join(DOMAINE)
}

/** Domaine des adresses e-mail (expéditeur, désabonnement, contact push). */
export const DOMAINE_COURRIER = DOMAINE
export const COURRIER_LETTRE = `lettre@${DOMAINE_COURRIER}`
/** Adresse de réponse des envois : les réponses arrivent dans la Gmail de Gaëtan (transfert ImprovMX, MX chez Vercel). */
export const COURRIER_CONTACT = `contact@${DOMAINE_COURRIER}`
