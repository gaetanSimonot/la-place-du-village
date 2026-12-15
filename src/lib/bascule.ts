/**
 * BASCULE DE L'ANCIEN DOMAINE — préparée, ÉTEINTE. Deux interrupteurs
 * indépendants (variables d'environnement Vercel, Production, puis
 * redéploiement : les valeurs sont figées au build) :
 *
 *  NEXT_PUBLIC_BASCULE_REDIRECTION=1
 *    - navigateurs sur laplaceduvillage.app → 301 vers la même page sur
 *      laplacelocale.app, avec ?demenage=1 (src/middleware.ts) ;
 *    - l'app iPhone (écran d'accueil) suit la 301 et, arrivée sur le
 *      nouveau domaine avec ?demenage=1, affiche l'invitation à la
 *      réinstaller ;
 *    - l'app Android v10 (TWA liée à l'ancien domaine) n'est JAMAIS
 *      redirigée : elle continue de marcher sur l'ancien domaine, avec le
 *      bandeau « La Place déménage ». On peut donc allumer la redirection
 *      avant que Google ait validé la v11.
 *
 *  NEXT_PUBLIC_BASCULE_ECRAN_ANDROID=1
 *    - l'app Android v10 affiche « Mettez à jour l'app » (bouton Play Store
 *      + lien navigateur pour les téléphones Android 6 qui ne recevront pas
 *      la v11). À allumer une fois la v11 publiée.
 *
 * Aperçu sans rien allumer : ?apercu-bascule=android ou ?apercu-bascule=iphone
 */
export const REDIRECTION_ACTIVE = process.env.NEXT_PUBLIC_BASCULE_REDIRECTION === '1'
export const ECRAN_ANDROID_ACTIF = process.env.NEXT_PUBLIC_BASCULE_ECRAN_ANDROID === '1'

/** Posé par le middleware sur l'ancien domaine quand c'est l'app Android
 *  (dès que la redirection est allumée, pour l'en exempter). */
export const COOKIE_APP_ANDROID = 'lp-app-android'

/** Paquet de l'app Android (inchangé : le changer créerait une autre app). */
export const PAQUET_ANDROID = 'app.laplaceduvillage'

/** Referer envoyé par Chrome à l'ouverture de l'app Android (TWA). */
export const REFERER_APP_ANDROID = `android-app://${PAQUET_ANDROID}`

/** Paramètre ajouté par la 301, lu par l'écran iPhone sur le nouveau domaine. */
export const PARAM_DEMENAGE = 'demenage'
