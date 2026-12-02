'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/hooks/useAuth'
import { useHerosVillage } from '@/hooks/useHerosVillage'
import { lienHeros, herosExterne } from '@/lib/villageHero'

/**
 * COLONNE DE DROITE DU FIL — version ordinateur (maquette « accueil-pc-refonte »).
 *
 * Elle accompagne « Le fil du territoire » et reste collée en défilant :
 *   « À découvrir »            les fiches héros du Village, en liste
 *   La newsletter du village
 *   « Vous tenez un commerce ? » et l'encart « Promotions illimitées »
 *
 * La zone est montée dans le héros, les bons plans dans « À la une
 * aujourd'hui » ; « Dernières annonces » a disparu : elle doublait la rangée
 * Petites annonces.
 *
 * Masquée en dessous de 1024 px par `.pcv-only` : le mobile ne voit rien.
 */

const Fleche = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" />
  </svg>
)

/**
 * « À découvrir » : les fiches héros du Village (réglées en admin), toutes à
 * la fois — sur téléphone elles tournent dans un seul encart. Éteint ou
 * vide : pas de bloc.
 */
function ADecouvrir() {
  const { heros, eteint } = useHerosVillage()
  if (eteint || heros.length === 0) return null
  return (
    <section className="pcv-vqBox">
      <div className="pcv-vqBoxH"><b>À découvrir</b></div>
      {heros.map((h, i) => {
        const href = lienHeros(h)
        const corps = (
          <>
            {h.image && (
              <span className="im">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={h.image} alt="" loading="lazy" />
              </span>
            )}
            <span className="t">
              {h.etiquette && <span className="tag">{h.etiquette}</span>}
              <b>{h.titre}</b>
              {h.sousTitre && <span>{h.sousTitre}</span>}
            </span>
          </>
        )
        return herosExterne(h)
          ? <a key={`${h.titre}-${i}`} href={href} className="pcv-vqHf" target="_blank" rel="noopener noreferrer">{corps}</a>
          : <Link key={`${h.titre}-${i}`} href={href} className="pcv-vqHf">{corps}</Link>
      })}
    </section>
  )
}

export default function DesktopVillageSidebar({ encartPromo }: { encartPromo?: React.ReactNode }) {
  const { profile } = useAuth()
  const estPartenaire = profile?.plan === 'pro'

  return (
    <aside className="pcv-only pcv-vqSide">
      <ADecouvrir />

      {/* ── La lettre du village ─────────────────────────────────────── */}
      <Newsletter />

      {/* Devenir Partenaire — inutile de le proposer à qui l'est déjà. */}
      {(!estPartenaire || encartPromo) && (
        <section className="pcv-vqBox">
          {!estPartenaire && (
            <>
              <b className="h">Vous tenez un commerce ?</b>
              <p>
                Votre fiche, vos bons plans, votre place à la une de votre catégorie.
                Tout ce qu’il faut pour être trouvé par les habitants.
              </p>
              <Link href="/abonnements" className="pcv-vqBtn">Découvrir<Fleche /></Link>
            </>
          )}
          {/* L'encart « Promotions illimitées » (comptes gratuits, refermable). */}
          {encartPromo}
        </section>
      )}
    </aside>
  )
}

/**
 * La lettre du village — titre, phrase, puis l'adresse et le bouton sur une
 * même ligne.
 *
 * L'abonnement se fait SUR PLACE, sans compte et sans quitter la page, via
 * /api/newsletter/subscribe. Le visiteur reçoit le dernier numéro paru, qui
 * porte son lien de désabonnement — c'est déjà ce que reçoit une adresse
 * ajoutée par l'admin.
 */
function Newsletter() {
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'ok' | 'erreur'>('saisie')
  const [err, setErr] = useState<string | null>(null)

  async function envoyer(e: React.FormEvent) {
    e.preventDefault()
    const adresse = email.trim()
    if (!adresse || etat === 'envoi') return
    setEtat('envoi'); setErr(null)
    try {
      const r = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adresse }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) setEtat('ok')
      else { setErr(d.error ?? 'Abonnement impossible.'); setEtat('erreur') }
    } catch {
      setErr('Vérifiez votre connexion.'); setEtat('erreur')
    }
  }

  return (
    <section className="pcv-vqBox pcv-vqNews">
      <b className="h">La newsletter du village</b>

      {etat === 'ok' ? (
        <p>
          <strong>C’est noté.</strong> Le dernier numéro part vers {email.trim()} ;
          chaque semaine, vous recevrez les temps forts, les bons plans et les
          actualités du village. Le lien pour vous désabonner est au bas de
          chaque envoi.
        </p>
      ) : (
        <>
          <p>Chaque semaine : les temps forts, les bons plans et les actualités locales.</p>
          {err && <p className="pcv-newsErr">{err}</p>}
          <form onSubmit={envoyer}>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="Votre email"
              aria-label="Votre adresse email"
              required
              disabled={etat === 'envoi'}
            />
            <button type="submit" disabled={etat === 'envoi'}>
              {etat === 'envoi' ? '…' : 'S’abonner'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}
