import type { CarteNoel, ChiffreNoel, RangeeNoel } from '@/components/NoelVitrine'
import { categoriesDe, TYPES_SORTIE } from '@/lib/agendaPublic'
import { CATEGORIES } from '@/lib/categories'
import { dateParis } from '@/lib/cinema'
import { lienEvenement } from '@/lib/lienEvenement'
import { imageEvenement } from '@/lib/imageEvenement'
import { communeDe } from '@/lib/seo'
import type { Categorie, Evenement } from '@/lib/types'

/**
 * LA VITRINE DES PAGES D'ENTRÉE (« Que faire à Noël », « Que faire à
 * Ganges », « Ce week-end »…) : le bandeau des chiffres, les immanquables,
 * une rangée par catégorie. Calculée côté serveur sur la liste ENTIÈRE de la
 * page (les filtres ne changent que « Tout le programme »), puis affichée par
 * NoelVitrine / NoelBandeau.
 */

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const MOIS_LONGS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
export const jourIso = (iso: string) => { const [a, m, j] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j)) }

/** « sam. 5 », « 5–6 déc. », « 28 déc.–3 janv. », « jusqu’au 3 janv. » ; `mois` : « sam. 5 déc. ». */
function dateCourte(e: Evenement, auj: string, mois = false): string {
  if (!e.date_debut) return ''
  const d = jourIso(e.date_debut)
  if (!e.date_fin || e.date_fin <= e.date_debut) {
    return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}${mois ? ` ${MOIS[d.getUTCMonth()]}` : ''}`
  }
  const f = jourIso(e.date_fin)
  if (e.date_debut < auj) return `jusqu’au ${f.getUTCDate()} ${MOIS[f.getUTCMonth()]}`
  return d.getUTCMonth() === f.getUTCMonth()
    ? `${d.getUTCDate()}–${f.getUTCDate()} ${MOIS[f.getUTCMonth()]}`
    : `${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}–${f.getUTCDate()} ${MOIS[f.getUTCMonth()]}`
}

function carte(e: Evenement, auj: string, mois = false): CarteNoel {
  const c = CATEGORIES[categoriesDe(e)[0]] ?? CATEGORIES.autre
  return {
    id: e.id,
    titre: e.titre,
    href: lienEvenement(e),
    // L'affiche, sinon l'illustration de la catégorie (rangées seulement :
    // les immanquables n'en prennent que des vraies).
    image: imageEvenement(e) as string,
    position: e.image_url ? (e.image_position ?? '50% 50%') : '50% 50%',
    commune: communeDe(e.lieux as { commune?: string | null; adresse?: string | null } | null),
    date: dateCourte(e, auj, mois),
    cat: { label: c.label, color: c.color },
  }
}

/**
 * LES IMMANQUABLES : seulement des événements avec leur vraie affiche (pas
 * l'illustration de catégorie). D'abord ce que La Place met en avant
 * (promotion, sélection radio), puis les catégories `phares` de la page (Noël :
 * marchés et fêtes), à égalité dans l'ordre de l'agenda (le plus proche d'abord).
 */
export function immanquablesDe(evts: Evenement[], phares: readonly Categorie[] = []): Evenement[] {
  const score = (e: Evenement) =>
    (e.promotion === 'max' ? 4 : e.promotion === 'pro' ? 3 : 0)
    + (e.radio_selection ? 1 : 0)
    + (categoriesDe(e).some(c => phares.includes(c)) ? 1 : 0)
  return evts.filter(e => !!e.image_url)
    .map((e, i) => ({ e, i, s: score(e) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, 6)
    .map(x => x.e)
}

/** Une rangée : sa catégorie, son titre ; sous-titre et fond facultatifs (Noël). */
export type DefRangee = Omit<RangeeNoel, 'n' | 'hrefCarte' | 'cartes'>

/**
 * Les rangées des pages ordinaires : les catégories de la carte (mêmes types
 * que les pastilles), sans sous-titre ; la pastille prend la couleur de la
 * catégorie.
 */
export const RANGEES_AGENDA: DefRangee[] = TYPES_SORTIE.map(t => ({ cle: t.cat, titre: t.nom }))

export interface Vitrine {
  chiffres: ChiffreNoel[]
  immanquables: CarteNoel[]
  rangees: RangeeNoel[]
}

/**
 * La vitrine d'une liste. `hrefCarte(cat)` : où mène « Les N → » (la carte,
 * filtrée sur la catégorie). `chiffres` : les catégories du bandeau — par
 * défaut les trois rangées les plus fournies. Une rangée n'apparaît qu'à
 * partir de 3 rendez-vous.
 */
export function vitrineDe(evts: Evenement[], o: {
  rangees: DefRangee[]
  hrefCarte: (cat: Categorie) => string
  phares?: readonly Categorie[]
  chiffres?: readonly { cle: Categorie; un: string; plusieurs: string }[]
}): Vitrine {
  const auj = dateParis()
  const rangees: RangeeNoel[] = o.rangees.map(r => {
    const dedans = evts.filter(e => categoriesDe(e).includes(r.cle))
    return {
      ...r,
      n: dedans.length,
      hrefCarte: o.hrefCarte(r.cle),
      cartes: dedans.filter(e => !!imageEvenement(e)).slice(0, 8).map(e => carte(e, auj)),
    }
  }).filter(r => r.n >= 3)
  const defChiffres = o.chiffres ?? [...rangees].sort((a, b) => b.n - a.n).slice(0, 3)
    .map(r => ({ cle: r.cle, un: (CATEGORIES[r.cle]?.label ?? r.titre).toLowerCase(), plusieurs: r.titre.toLowerCase() }))
  const chiffres = defChiffres
    .map(({ cle, un, plusieurs }) => {
      const n = evts.filter(e => categoriesDe(e).includes(cle)).length
      return { cle, n, label: n > 1 ? plusieurs : un, href: o.hrefCarte(cle) }
    })
    .filter(c => c.n > 0)
  return { chiffres, immanquables: immanquablesDe(evts, o.phares).map(e => carte(e, auj, true)), rangees }
}

/** Assez de matière pour une vitrine ? Sinon la page garde sa liste simple. */
export const vitrineUtile = (v: Vitrine) => v.immanquables.length >= 3 || v.rangees.length >= 2

/** « … jusqu’au 3 janvier » : la date du dernier rendez-vous de la liste. */
export function jusquAu(evts: Evenement[]): string {
  const fin = evts.reduce((m, e) => { const d = e.date_fin ?? e.date_debut; return d && d > m ? d : m }, '')
  if (!fin) return ''
  const d = jourIso(fin)
  return `jusqu’au ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS_LONGS[d.getUTCMonth()]}`
}
