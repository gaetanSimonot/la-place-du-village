/**
 * BASCULE DE L'ANCIEN DOMAINE — préparée, ÉTEINTE tant que la variable
 * d'environnement NEXT_PUBLIC_BASCULE_DOMAINE ne vaut pas « 1 » (Vercel,
 * Production, puis redéploiement : la valeur est figée au build).
 *
 * Une fois allumée :
 *  - navigateurs sur laplaceduvillage.app → 301 vers la même page sur
 *    laplacelocale.app, avec ?demenage=1 (src/middleware.ts) ;
 *  - l'app Android v10 (TWA liée à l'ancien domaine) n'est PAS redirigée :
 *    elle affiche « Mettez à jour l'app » (bouton Play Store + lien
 *    navigateur pour les téléphones Android 6 qui ne recevront pas la v11) ;
 *  - l'app iPhone (écran d'accueil) suit la 301 et, arrivée sur le nouveau
 *    domaine avec ?demenage=1, affiche l'invitation à la réinstaller.
 *
 * Aperçu sans rien allumer : ?apercu-bascule=android ou ?apercu-bascule=iphone
 */
export const BASCULE_ACTIVE = process.env.NEXT_PUBLIC_BASCULE_DOMAINE === '1'

/** Posé par le middleware sur l'ancien domaine quand c'est l'app Android. */
export const COOKIE_APP_ANDROID = 'lp-app-android'

/** Paquet de l'app Android (inchangé : le changer créerait une autre app). */
export const PAQUET_ANDROID = 'app.laplaceduvillage'

/** Referer envoyé par Chrome à l'ouverture de l'app Android (TWA). */
export const REFERER_APP_ANDROID = `android-app://${PAQUET_ANDROID}`

/** Paramètre ajouté par la 301, lu par l'écran iPhone sur le nouveau domaine. */
export const PARAM_DEMENAGE = 'demenage'
