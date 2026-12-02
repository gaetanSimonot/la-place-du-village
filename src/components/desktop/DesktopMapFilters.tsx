'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CATEGORIES } from '@/lib/categories'
import type { Categorie, Filtres, FiltreQuand, EvenementCard } from '@/lib/types'

/**
 * FILTRES DE LA CARTE — version ordinateur, dans la barre d'outils.
 *
 * Le bloc de l'app conservé : deux gros boutons « QUE FAIRE » et « QUAND »,
 * chacun ouvre son menu, plus le rond vert du calendrier (une date, ou une
 * période en deux clics). Un bouton dont la valeur n'est pas « Tout » passe
 * en vert plein.
 *
 * ÉTAT PARTAGÉ : tout s'écrit dans le MÊME `filtres` que les molettes du
 * téléphone — une seule vérité, rien n'est dupliqué. Masqué sous 1024 px
 * (la barre entière est `pcv-only`).
 */

export const QUAND: { value: FiltreQuand; label: string }[] = [
  { value: 'toujours',      label: 'Tout' },
  { value: 'aujourd_hui',   label: "Aujourd'hui" },
  { value: 'cette_semaine', label: 'Cette semaine' },
  { value: 'ce_week_end',   label: 'Ce week-end' },
  { value: 'ce_mois',       label: 'Ce mois' },
]

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const MOIS_LONG = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.']

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const lire = (s: string) => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j) }

/** « Sam. 12 déc. », « Du 9 au 13 déc. », « Du 28 déc. au 3 janv. » */
export function libelleDate(f: Filtres): string | null {
  if (!f.date) return null
  const d = lire(f.date)
  if (!f.dateFin) return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`
  const e = lire(f.dateFin)
  return d.getMonth() === e.getMonth()
    ? `Du ${d.getDate()} au ${e.getDate()} ${MOIS[e.getMonth()]}`
    : `Du ${d.getDate()} ${MOIS[d.getMonth()]} au ${e.getDate()} ${MOIS[e.getMonth()]}`
}

/** Un menu qui se referme au clic dehors et sur Échap. */
function useMenu() {
  const [ouvert, setOuvert] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ouvert) return
    const clic = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOuvert(false) }
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false) }
    document.addEventListener('mousedown', clic)
    window.addEventListener('keydown', touche)
    return () => { document.removeEventListener('mousedown', clic); window.removeEventListener('keydown', touche) }
  }, [ouvert])
  return { ouvert, setOuvert, ref }
}

const Chevrons = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <polyline points="7 9 12 4 17 9" /><polyline points="7 15 12 20 17 15" />
  </svg>
)

/**
 * Un gros bouton de la barre (« QUE FAIRE · Tout ⌃⌄ ») et son menu.
 * Exporté : l'annuaire (commerces, producteurs) a le même.
 */
export function GrosBouton({ titre, valeur, filtre, largeurMenu = 280, children }: {
  titre: string
  valeur: string
  /** Valeur différente de « Tout » : vert plein. */
  filtre: boolean
  largeurMenu?: number
  children: (fermer: () => void) => React.ReactNode
}) {
  const { ouvert, setOuvert, ref } = useMenu()
  return (
    <div className="pcv-gb" ref={ref}>
      <button type="button" className={`pcv-gbB${filtre ? ' on' : ''}`} aria-haspopup="menu" aria-expanded={ouvert}
              onClick={() => setOuvert(o => !o)}>
        <span className="t">{titre}</span>
        <span className="v">{valeur}</span>
        <Chevrons />
      </button>
      {ouvert && (
        <div className="pcv-gbM pcv-scroll" role="menu" style={{ width: largeurMenu }}>
          {children(() => setOuvert(false))}
        </div>
      )}
    </div>
  )
}

/** Une entrée de menu : pastille, libellé, compteur. */
export function EntreeMenu({ on, onClick, pastille, label, n }: {
  on: boolean; onClick: () => void; pastille?: React.ReactNode; label: string; n?: number
}) {
  return (
    <button type="button" role="menuitemradio" aria-checked={on} className={`pcv-gbI${on ? ' on' : ''}`} onClick={onClick}>
      {pastille}
      <span className="l">{label}</span>
      {n != null && <i>{n}</i>}
    </button>
  )
}

/** Le calendrier : un clic = une date ; un 2e clic = une période. */
function Calendrier({ filtres, onFiltresChange }: { filtres: Filtres; onFiltresChange: (f: Filtres) => void }) {
  const { ouvert, setOuvert, ref } = useMenu()
  const auj = iso(new Date())
  const [mois, setMois] = useState(() => { const d = filtres.date ? lire(filtres.date) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })

  const cases = useMemo(() => {
    const premier = new Date(mois.getFullYear(), mois.getMonth(), 1)
    const decal = (premier.getDay() + 6) % 7 // lundi en premier
    const nb = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate()
    return [...Array(decal).fill(null), ...Array.from({ length: nb }, (_, i) => iso(new Date(mois.getFullYear(), mois.getMonth(), i + 1)))]
  }, [mois])

  const choisir = (j: string) => {
    // 2e clic après une date seule, plus tard : la période. Sinon : un jour.
    if (filtres.date && !filtres.dateFin && j > filtres.date) onFiltresChange({ ...filtres, dateFin: j })
    else onFiltresChange({ ...filtres, date: j, dateFin: null })
  }
  const dansPeriode = (j: string) => !!filtres.date && (j === filtres.date || (!!filtres.dateFin && j >= filtres.date && j <= filtres.dateFin))

  return (
    <div className="pcv-gb" ref={ref}>
      <button type="button" className={`pcv-cal${filtres.date ? ' on' : ''}`} aria-haspopup="dialog" aria-expanded={ouvert}
              aria-label="Choisir une date ou une période" onClick={() => setOuvert(o => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="5" width="18" height="16" rx="2.5" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="6.5" /><line x1="16" y1="3" x2="16" y2="6.5" />
        </svg>
      </button>
      {ouvert && (
        <div className="pcv-gbM pcv-calM" role="dialog" aria-label="Calendrier">
          <div className="pcv-calH">
            <button type="button" aria-label="Mois précédent" onClick={() => setMois(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}>‹</button>
            <b>{MOIS_LONG[mois.getMonth()]} {mois.getFullYear()}</b>
            <button type="button" aria-label="Mois suivant" onClick={() => setMois(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}>›</button>
          </div>
          <div className="pcv-calG">
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => <span key={i} className="e">{j}</span>)}
            {cases.map((j, i) => j ? (
              <button key={j} type="button"
                      className={[j < auj ? 'passe' : '', j === auj ? 'auj' : '', dansPeriode(j) ? 'sel' : ''].filter(Boolean).join(' ')}
                      onClick={() => choisir(j)}>
                {Number(j.slice(8))}
              </button>
            ) : <span key={`v${i}`} />)}
          </div>
          <p className="pcv-calN">
            {filtres.date && !filtres.dateFin ? 'Choisissez une 2e date pour une période.' : 'Un clic : une date. Deux clics : une période.'}
          </p>
          {filtres.date && (
            <button type="button" className="pcv-calX" onClick={() => { onFiltresChange({ ...filtres, date: null, dateFin: null }); setOuvert(false) }}>
              Effacer la date
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default function DesktopMapFilters({ filtres, onFiltresChange, evenements, categories }: {
  filtres: Filtres
  onFiltresChange: (f: Filtres) => void
  /** Les seules catégories proposées (carte de Noël) ; toutes sinon. */
  categories?: Categorie[]
  /**
   * Les événements de la zone AVANT le filtre de catégorie : la seule liste
   * qui puisse dire combien il y a d'événements derrière les entrées qu'on
   * n'a pas sélectionnées.
   */
  evenements: EvenementCard[]
}) {
  const parCategorie = useMemo(() => {
    const m = new Map<string, number>()
    evenements.forEach(e => {
      const cats = (e.categories?.length ? e.categories : [e.categorie]) as string[]
      new Set(cats).forEach(c => { if (c) m.set(c, (m.get(c) ?? 0) + 1) })
    })
    return m
  }, [evenements])

  const catActive = filtres.categories[0] as Categorie | undefined
  const cats = categories ?? (Object.keys(CATEGORIES) as Categorie[])
  const date = libelleDate(filtres)
  const quand = QUAND.find(q => q.value === filtres.quand)

  return (
    <>
      <GrosBouton titre="Que faire" valeur={catActive ? CATEGORIES[catActive].label : 'Tout'} filtre={!!catActive}>
        {fermer => (
          <>
            <EntreeMenu on={!catActive} label="Tout" n={evenements.length}
                        onClick={() => { onFiltresChange({ ...filtres, categories: [] }); fermer() }} />
            {cats.map(c => (
              <EntreeMenu key={c} on={catActive === c} label={CATEGORIES[c].label} n={parCategorie.get(c) ?? 0}
                // Même pastille et même emoji que sur la carte et dans la liste.
                pastille={<span className="pcv-fltIco" style={{ background: `${CATEGORIES[c].color}1F`, color: CATEGORIES[c].color }}>{CATEGORIES[c].emoji}</span>}
                onClick={() => { onFiltresChange({ ...filtres, categories: [c] }); fermer() }} />
            ))}
          </>
        )}
      </GrosBouton>
      <GrosBouton titre="Quand" valeur={date ?? quand?.label ?? 'Tout'} filtre={!!date || filtres.quand !== 'toujours'} largeurMenu={220}>
        {fermer => QUAND.map(q => (
          <EntreeMenu key={q.value} on={!filtres.date && filtres.quand === q.value} label={q.label}
            // Choisir une période efface la date : les deux répondent à la même question.
            onClick={() => { onFiltresChange({ ...filtres, quand: q.value, date: null, dateFin: null }); fermer() }} />
        ))}
      </GrosBouton>
      <Calendrier filtres={filtres} onFiltresChange={onFiltresChange} />
    </>
  )
}
