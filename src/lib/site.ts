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
 * Remplace l'ancien domaine par le nouveau dans un texte figé : les gabarits
 * de mails fournis tels quels par Gaëtan, qu'on ne réécrit pas à la main.
 */
export function versDomaineActuel(texte: string): string {
  return texte.split('laplaceduvillage.app').join(DOMAINE)
}

/** Domaine des adresses e-mail (expéditeur, désabonnement, contact push). */
export const DOMAINE_COURRIER = DOMAINE
export const COURRIER_LETTRE = `lettre@${DOMAINE_COURRIER}`
