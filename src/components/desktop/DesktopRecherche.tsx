'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import useSWR from 'swr'
import { supabase } from '@/lib/supabase'
import { filtrePasTermine } from '@/lib/cinema'
import { lienEvenement } from '@/lib/lienEvenement'
import { formatEventDate } from '@/lib/filters'
import { haversineKm } from '@/lib/distance'
import { useTerritoire } from '@/components/TerritoireProvider'
import { useZonePerso } from '@/hooks/useZonePerso'

/**
 * RECHERCHE DE L'EN-TÊTE — version ordinateur (maquette
 * « fiches-et-recherche-pc », §3).
 *
 * Plus de page plein écran : le champ s'élargit (720 px) et les résultats
 * s'ouvrent juste dessous, par-dessus la page. Deux colonnes : Événements puis
 * Le journal à gauche ; Commerces et Producteurs en vignettes à droite.
 * ↑ ↓ pour naviguer, Entrée pour ouvrir, Échap pour fermer ; le 1er résultat
 * est pré-sélectionné. Un résultat ouvre la fiche en fenêtre (les liens sont
 * repris par DesktopFicheFenetre / les routes interceptées).
 *
 * LA ZONE, COMME PARTOUT : seuls les résultats dans la zone de la personne
 * (sa zone perso, sinon le rayon fixé en admin autour des centres du
 * territoire — la règle de la carte), triés du plus proche au plus loin.
 * « noël » remontait d'abord Orthez, Nîmes, Montpellier.
 */

const ESC_OR = (s: string) => s.replace(/[,()]/g, ' ')
const lire = (u: string) => fetch(u).then(r => (r.ok ? r.json() : null))

type Pt = { lat?: number | null; lng?: number | null }
interface Ev { id: string; titre: string; image_url: string | null; date_debut: string | null; date_fin: string | null; lieux: ({ nom: string | null; commune: string | null } & Pt) | null }
interface Fiche { id: string; nom: string; commune: string | null; photos: string[] | null; lat: number | null; lng: number | null }
interface Article { id: string; titre: string }
interface Zone { centres?: { lat: number; lng: number }[]; rayon_affichage?: number }

export default function DesktopRecherche({ onToutVoir }: {
  /** « Voir tous les résultats » : la page de résultats actuelle, avec le texte tapé. */
  onToutVoir: (q: string) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [q, setQ] = useState('')
  const [res, setRes] = useState<{ ev: Ev[]; et: Fiche[]; pr: Fiche[]; ar: Article[] } | null>(null)
  const [actif, setActif] = useState(0)
  const racine = useRef<HTMLDivElement>(null)
  const champ = useRef<HTMLInputElement>(null)
  const panneau = useRef<HTMLDivElement>(null)

  const { territoire } = useTerritoire()
  const { zone: perso } = useZonePerso()
  const { data: zone } = useSWR<Zone | null>(territoire?.slug ? `/api/zone?territoire=${encodeURIComponent(territoire.slug)}` : null, lire, { revalidateOnFocus: false })

  /** Dans la zone ? (la règle de la carte) ; et la distance pour trier. */
  const placer = useMemo(() => {
    const centres = zone?.centres ?? []
    const admin = zone?.rayon_affichage ?? 0
    const origine = perso ? { lat: perso.lat, lng: perso.lng } : centres[0] ?? null
    return (p: Pt): number | null => {
      if (p.lat == null || p.lng == null) return Infinity // sans coordonnées : à la fin
      if (admin > 0 && centres.length && !centres.some(c => haversineKm(p.lat!, p.lng!, c.lat, c.lng) <= admin)) return null
      if (perso && perso.rayon > 0 && haversineKm(p.lat, p.lng, perso.lat, perso.lng) > perso.rayon) return null
      return origine ? haversineKm(p.lat, p.lng, origine.lat, origine.lng) : 0
    }
  }, [zone, perso])

  // Recherche, 200 ms après la frappe.
  useEffect(() => {
    const t0 = q.trim()
    if (t0.length < 2) { setRes(null); return }
    let annule = false
    const t = setTimeout(async () => {
      const term = `%${ESC_OR(t0)}%`
      const [ev, et, pr, ar] = await Promise.all([
        supabase.from('evenements').select('id, titre, image_url, date_debut, date_fin, lieux(nom, commune, lat, lng)')
          .eq('statut', 'publie').ilike('titre', term).or(filtrePasTermine()).order('date_debut', { ascending: true }).limit(60),
        supabase.from('etablissements').select('id, nom, commune, photos, lat, lng').or(`nom.ilike.${term},commune.ilike.${term}`).limit(60),
        supabase.from('producers').select('id, nom, commune, photos, lat, lng').or(`nom.ilike.${term},commune.ilike.${term}`).limit(60),
        supabase.from('articles_journal').select('id, titre').eq('statut', 'publie').ilike('titre', term).limit(20),
      ])
      if (annule) return
      const trier = <T,>(liste: T[], pt: (x: T) => Pt) => liste
        .map(x => ({ x, d: placer(pt(x)) })).filter(o => o.d !== null)
        .sort((a, b) => (a.d as number) - (b.d as number)).map(o => o.x)
      setRes({
        ev: trier((ev.data ?? []) as unknown as Ev[], e => e.lieux ?? {}),
        et: trier((et.data ?? []) as Fiche[], e => e),
        pr: trier((pr.data ?? []) as Fiche[], e => e),
        ar: (ar.data ?? []) as Article[],
      })
      setActif(0)
    }, 200)
    return () => { annule = true; clearTimeout(t) }
  }, [q, placer])

  // Clic dehors : on referme.
  useEffect(() => {
    if (!ouvert) return
    const clic = (e: MouseEvent) => { if (racine.current && !racine.current.contains(e.target as Node)) setOuvert(false) }
    document.addEventListener('mousedown', clic)
    return () => document.removeEventListener('mousedown', clic)
  }, [ouvert])

  const evs = res?.ev.slice(0, 5) ?? []
  const ars = res?.ar.slice(0, 3) ?? []
  const ets = res?.et.slice(0, 4) ?? []
  const prs = res?.pr.slice(0, 4) ?? []
  const nb = evs.length + ars.length + ets.length + prs.length

  const fermer = () => { setOuvert(false); champ.current?.blur() }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { fermer(); return }
    if (!nb) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActif(i => (i + 1) % nb) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActif(i => (i - 1 + nb) % nb) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      const el = panneau.current?.querySelector<HTMLAnchorElement>(`[data-ri="${actif}"]`)
      if (el) { el.click(); setOuvert(false) }
    }
  }
  // Index à plat, dans l'ordre de lecture : événements, journal, commerces, producteurs.
  let i = 0
  const idx = () => i++
  const montrer = ouvert && q.trim().length >= 2

  return (
    <div className={`pcv-rech${ouvert ? ' ouvert' : ''}`} ref={racine}>
      <label className="pcv-srch pcv-rechChamp">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          ref={champ}
          value={q}
          onChange={e => { setQ(e.target.value); setOuvert(true) }}
          onFocus={() => setOuvert(true)}
          onKeyDown={onKey}
          placeholder="Rechercher…"
          aria-label="Rechercher"
          role="combobox"
          aria-expanded={montrer}
          aria-controls="pcv-rechRes"
          aria-autocomplete="list"
        />
      </label>

      {montrer && (
        <>
          {/* Le voile vit dans <body> : dans l'en-tête (stacking context), il ne
              pouvait pas déborder sur la page. */}
          {createPortal(<div className="pcv-rechVoile" aria-hidden onClick={fermer} />, document.body)}
          <div className="pcv-rechPanneau" id="pcv-rechRes" ref={panneau} role="listbox">
            {res && nb === 0 && <p className="pcv-rechVide">Rien près de chez vous pour « {q.trim()} ».</p>}
            {nb > 0 && (
              <div className="pcv-rechCols">
                <div className="pcv-rechG">
                  {evs.length > 0 && (
                    <section>
                      <h4>Événements <i>{res!.ev.length}</i></h4>
                      {evs.map(e => {
                        const n = idx()
                        return (
                          <Link key={e.id} href={lienEvenement(e)} data-ri={n} className={`pcv-rechEv${n === actif ? ' on' : ''}`}
                                onMouseEnter={() => setActif(n)} onClick={() => setOuvert(false)} role="option" aria-selected={n === actif}>
                            <span className="th">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {e.image_url && <img src={e.image_url} alt="" loading="lazy" />}
                            </span>
                            <span className="t">
                              <b>{e.titre}</b>
                              <span className="l">{[e.lieux?.nom, e.lieux?.commune].filter(Boolean).join(' · ')}</span>
                              {e.date_debut && (
                                <span className="d">
                                  {e.date_fin && e.date_fin > e.date_debut
                                    ? `Jusqu’au ${new Date(e.date_fin).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
                                    : formatEventDate(e.date_debut, e.date_fin)}
                                </span>
                              )}
                            </span>
                          </Link>
                        )
                      })}
                      {res!.ev.length > evs.length && <button type="button" className="tout" onClick={() => { setOuvert(false); onToutVoir(q.trim()) }}>Voir tout →</button>}
                    </section>
                  )}
                  {ars.length > 0 && (
                    <section>
                      <h4>Le journal <i>{res!.ar.length}</i></h4>
                      {ars.map(a => {
                        const n = idx()
                        return (
                          <Link key={a.id} href={`/journal/articles/${a.id}/view`} data-ri={n} className={`pcv-rechAr${n === actif ? ' on' : ''}`}
                                onMouseEnter={() => setActif(n)} onClick={() => setOuvert(false)} role="option" aria-selected={n === actif}>
                            {a.titre}
                          </Link>
                        )
                      })}
                    </section>
                  )}
                </div>
                {(ets.length > 0 || prs.length > 0) && (
                  <div className="pcv-rechD">
                    {([['Commerces', ets, res!.et.length, 'etablissement'], ['Producteurs', prs, res!.pr.length, 'producteur']] as const).map(([titre, liste, total, chemin]) => liste.length > 0 && (
                      <section key={titre}>
                        <h4>{titre} <i>{total}</i></h4>
                        <div className="g">
                          {liste.map(f => {
                            const n = idx()
                            return (
                              <Link key={f.id} href={`/${chemin}/${f.id}`} data-ri={n} className={`pcv-rechFi${n === actif ? ' on' : ''}`}
                                    onMouseEnter={() => setActif(n)} onClick={() => setOuvert(false)} role="option" aria-selected={n === actif}>
                                <span className="im">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  {f.photos?.[0] && <img src={f.photos[0]} alt="" loading="lazy" />}
                                </span>
                                <b>{f.nom}</b>
                                {f.commune && <span>{f.commune}</span>}
                              </Link>
                            )
                          })}
                        </div>
                        {total > liste.length && <button type="button" className="tout" onClick={() => { setOuvert(false); onToutVoir(q.trim()) }}>Voir tout →</button>}
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="pcv-rechPied">
              <button type="button" onClick={() => { setOuvert(false); onToutVoir(q.trim()) }}>
                Voir tous les résultats pour « {q.trim()} » →
              </button>
              <span className="aide"><kbd>↑</kbd><kbd>↓</kbd> naviguer · <kbd>Entrée</kbd> ouvrir · <kbd>Échap</kbd> fermer</span>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
