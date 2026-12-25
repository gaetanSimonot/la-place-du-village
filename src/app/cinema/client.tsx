'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { lienEvenement } from '@/lib/lienEvenement'
import { useDefilementDoux } from '@/hooks/useDefilementDoux'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import useSWR from 'swr'
import BottomNavBar from '@/components/BottomNavBar'
import { formatHeure, type Cinema, type Film, type Seance } from '@/lib/cinema'
import { useTerritoire } from '@/components/TerritoireProvider'

/**
 * UNIVERS CINÉMA — public, sans compte.
 *
 * Entrer ici fait basculer TOUTE l'app en bleu nuit, bottom nav comprise : on
 * doit sentir qu'on est ailleurs le temps d'un instant. Le thème est posé sur
 * <html> au montage et retiré au démontage — il ne peut donc pas fuir sur le
 * reste de l'app, même si on sort par le bouton retour du système.
 *
 * On ne touche pas à la structure : la bottom nav reste celle de l'app, mêmes
 * onglets, mêmes libellés. Seul son habillage change, par variables CSS. La
 * sortie se fait par la barre du haut, « La Place du Village ».
 */

interface Evenement {
  id: string; titre: string; date_debut: string
  heure: string | null; image_url: string | null
  categorie: string | null
  /** Sous-libellé libre — « ciné-débat ». Préféré à la catégorie quand il existe. */
  categorie_libre: string | null
  /** Où ça se passe. Presque toujours la salle, parfois la place du village. */
  lieu: { nom: string | null; adresse: string | null; commune: string | null } | null
}
interface Payload {
  /** Toutes les salles du territoire. Plusieurs → sélecteur. */
  cinemas: Cinema[]
  /** La salle demandée par `?cinema=`. `null` = on les regarde toutes. */
  cinema: Cinema | null
  films: Film[]
  seances: Seance[]
  evenements: Evenement[]
  aujourdhui: string
}

type Onglet = 'films' | 'programme' | 'evenements'
const ONGLETS: { id: Onglet; label: string }[] = [
  { id: 'films',      label: 'Films' },
  { id: 'programme',  label: 'Programme' },
  { id: 'evenements', label: 'Événements' },
]

const fetcher = (u: string) => fetch(u).then(r => r.json())

/**
 * L'enseigne de chaque salle, par son identifiant de lien.
 *
 * Une salle sans logo n'est pas un problème : son nom s'affiche en grand à
 * la place. Ajouter une salle, c'est déposer un fichier ici et l'inscrire
 * dans cette table — rien d'autre.
 */
const LOGOS: Record<string, string> = {
  ganges: '/cinema/aec-logo.png',
  vigan:  '/cinema/logo-vigan.png',
}
const logoDeLaSalle = (slug: string | null | undefined): string | null =>
  (slug && LOGOS[slug]) || null

function jourLong(date: string): string {
  const s = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long',
  }).format(new Date(`${date}T12:00:00Z`))
  return s.charAt(0).toUpperCase() + s.slice(1)
}
function jourCourt(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  return {
    nom: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }).format(d).replace('.', ''),
    num: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric' }).format(d),
  }
}

/** Affiche 2:3, avec repli typographique quand elle n'est pas renseignée. */
function Affiche({ film, largeur }: { film: Film; largeur: number }) {
  return (
    <div className="relative shrink-0 overflow-hidden"
      style={{
        width: largeur, aspectRatio: '2 / 3', borderRadius: 10,
        background: 'linear-gradient(160deg,#1E2C3A,#0E1318)',
        border: '1px solid rgba(157,207,238,.14)',
      }}>
      {film.affiche_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={film.affiche_url} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span className="absolute bottom-2 left-2 right-2 line-clamp-3"
          style={{ fontSize: 10, fontWeight: 700, lineHeight: 1.2, color: 'rgba(250,251,250,.72)' }}>
          {film.titre}
        </span>
      )}
    </div>
  )
}

export default function CinemaClient() {
  const router = useRouter()
  const [slug, setSlug] = useState<string | null>(null)
  const [onglet, setOnglet] = useState<Onglet>('films')
  const [jour, setJour] = useState<string | null>(null)

  // Lecture directe de l'URL : useSearchParams() ferait basculer la page en
  // rendu client complet (piège documenté sur ce projet).
  // Sans salle dans l'URL, on ouvre sur la première salle du territoire
  // (l'Arc-en-ciel en Sud Cévennes) plutôt que sur « Tous ». Une seule fois :
  // si la personne tape « Tous » ensuite, on la laisse là.
  const salleParDefaut = useRef(false)
  useEffect(() => {
    try {
      const demande = new URLSearchParams(window.location.search).get('cinema')
      setSlug(demande)
      salleParDefaut.current = !demande
    } catch { /* noop */ }
  }, [])

  // Le thème vit tant qu'on est sur cette page, et pas une seconde de plus.
  useEffect(() => {
    document.documentElement.dataset.univers = 'cinema'
    return () => { delete document.documentElement.dataset.univers }
  }, [])

  /*
   * LA VILLE FAIT PARTIE DE LA CLE.
   *
   * La route filtre bien, mais elle ne peut filtrer que si on lui dit
   * laquelle : sans le parametre elle sert le territoire par defaut. En vue
   * Pau, l'ecran Cinemas montrait donc l'Arc en Ciel et le Palace, deux
   * salles cevenoles. Et le cache SWR, indexe sur la cle, aurait de toute
   * facon servi la reponse de l'une a l'autre.
   */
  const { territoire } = useTerritoire()
  const qTerr = territoire?.slug ? `territoire=${encodeURIComponent(territoire.slug)}` : ''
  const qCine = slug ? `cinema=${encodeURIComponent(slug)}` : ''
  const requete = [qCine, qTerr].filter(Boolean).join('&')

  const { data, isLoading } = useSWR<Payload>(
    `/api/cinema${requete ? `?${requete}` : ''}`, fetcher,
  )

  const cinema = data?.cinema ?? null
  const salles = useMemo(() => data?.cinemas ?? [], [data])
  useEffect(() => {
    if (!salleParDefaut.current || slug || salles.length < 2) return
    salleParDefaut.current = false
    const premiere = salles[0]
    choisirSalle(premiere.slug ?? premiere.id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salles, slug])
  // La salle qu'on regarde : celle demandée, ou l'unique du territoire. En
  // agrégé (plusieurs salles, aucune demandée) il n'y en a pas — et c'est ce
  // cas qui manquait : un film entré au Vigan n'apparaissait nulle part ici.
  const salleUnique = cinema ?? (salles.length === 1 ? salles[0] : null)
  const nomsSalles = useMemo(() => new Map(salles.map(c => [c.id, c.nom])), [salles])
  const filmsParId = useMemo(() => new Map((data?.films ?? []).map(f => [f.id, f])), [data])
  const seances = useMemo(() => data?.seances ?? [], [data])
  const aujourdhui = data?.aujourdhui ?? ''

  /** Les 7 prochains jours, pour le bandeau de l'onglet Programme. */
  const semaine = useMemo(() => {
    if (!aujourdhui) return []
    const base = Date.parse(`${aujourdhui}T12:00:00Z`)
    return Array.from({ length: 7 }, (_, i) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(new Date(base + i * 86_400_000)))
  }, [aujourdhui])

  const filmsAffiche = useMemo(() => {
    const vus = new Set<string>(); const out: Film[] = []
    for (const s of seances) {
      if (vus.has(s.film_id)) continue
      const f = filmsParId.get(s.film_id)
      if (f) { vus.add(s.film_id); out.push(f) }
    }
    return out
  }, [seances, filmsParId])

  // Le rouleau « À l'affiche » avance tout seul, très doucement. 0 quand il
  // n'est pas à l'écran : le hook se réarme quand on revient sur l'onglet.
  const piste = useDefilementDoux<HTMLDivElement>(onglet === 'films' && !isLoading ? filmsAffiche.length : 0)

  const seancesDuJour = useMemo(() => seances.filter(s => s.date === aujourdhui), [seances, aujourdhui])

  /** Programmation groupée par jour, selon l'onglet et le jour retenu. */
  const parJour = useMemo(() => {
    const source = onglet === 'programme' && jour ? seances.filter(s => s.date === jour) : seances
    const m = new Map<string, Seance[]>()
    for (const s of source) { const l = m.get(s.date) ?? []; l.push(s); m.set(s.date, l) }
    return Array.from(m.entries())
  }, [seances, onglet, jour])

  const billetterie = salleUnique?.billetterie_url ?? null

  /**
   * Les salles dont on porte l'enseigne : celle qu'on regarde, ou toutes
   * quand on les regarde ensemble.
   */
  /*
   * L'ENSEIGNE N'APPARAIT QUE SUR UNE SALLE.
   *
   * En « Tous », on alignait les logos des trois salles cote a cote. Ils
   * n'ont ni les memes proportions ni le meme poids visuel — une bande, un
   * carre, un bloc — et la ligne ne tenait pas debout. Un titre commun est
   * plus juste : la page ne parle alors d'aucune salle en particulier.
   */
  const enseignes = useMemo(
    () => (salleUnique ? [salleUnique] : []),
    [salleUnique],
  )

  /** La ville de la salle regardee. En « Tous », aucune : le compte des
   *  salles le dit mieux qu'une enumeration de communes. */
  const communes = useMemo(
    () => (salleUnique && salleUnique.commune ? [salleUnique.commune] : []),
    [salleUnique],
  )

  /** Changer de salle. L'URL suit, donc le lien reste partageable. */
  function choisirSalle(cle: string | null) {
    setSlug(cle)
    setJour(null)
    try {
      window.history.replaceState(null, '', cle ? `/cinema?cinema=${encodeURIComponent(cle)}` : '/cinema')
    } catch { /* noop */ }
  }

  return (
    <div className="pcv-cine relative min-h-[100dvh] font-inter"
      style={{ background: 'var(--uni-bg)', color: 'var(--uni-ink)', paddingBottom: 92 }}>

      {/* Barre de sortie — la porte de retour vers l'app */}
      <div className="flex items-center gap-2.5 px-3.5"
        style={{ paddingTop: 'max(16px, env(safe-area-inset-top, 16px))', paddingBottom: 6 }}>
        <button
          onClick={() => router.push('/?tab=village')}
          aria-label="Revenir à La Place"
          className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-full"
          style={{ border: '1px solid var(--uni-line)', background: 'rgba(250,251,250,.05)', color: 'var(--uni-ink)' }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
          </svg>
        </button>
        <button onClick={() => router.push('/?tab=village')}
          className="min-w-0 truncate border-none bg-transparent p-0 text-left"
          style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-.01em', color: 'var(--uni-ink)' }}>
          La Place
        </button>
        {/* Les villes desservies. En agrégé on les montre TOUTES : c'est ce
            qui dit, sans un mot de plus, que la page couvre plusieurs salles
            et lesquelles. Une salle choisie, une seule ville — celle où l'on
            va. */}
        {communes.length > 0 && (
          <span className="ml-auto flex-none truncate"
            style={{ fontSize: 12, fontWeight: 600, color: 'var(--uni-dim)' }}>
            {communes.join(' · ')}
          </span>
        )}
        {billetterie ? (
          <a href={billetterie} target="_blank" rel="noopener noreferrer"
            className="flex-none rounded-full no-underline"
            style={{ marginLeft: communes.length ? 12 : 'auto', border: '1px solid var(--uni-accent)', padding: '7px 13px', fontSize: 12, fontWeight: 700, color: 'var(--uni-accent)' }}>
            Billetterie
          </a>
        ) : salleUnique ? (
          // Une salle sans billetterie en ligne : on le dit plutôt que de
          // laisser un vide, et surtout plutôt que d'envoyer ailleurs.
          <span className="ml-auto flex-none rounded-full"
            style={{ border: '1px solid var(--uni-line)', padding: '7px 13px', fontSize: 11.5, fontWeight: 600, color: 'var(--uni-dim)' }}>
            Billetterie bientôt
          </span>
        ) : null}
      </div>

      {/* Enseigne. Chaque salle a la sienne : poser le logo de l'Arc-en-Ciel
          sur la programmation d'une autre serait un contresens. Sans logo
          connu, c'est le nom qui porte l'identité — et ajouter une salle ne
          demande qu'un fichier de plus dans public/cinema/.

          En agrégé, on montre les enseignes de TOUTES les salles côte à côte
          plutôt qu'un titre générique : la page appartient à ces cinémas-là,
          autant le dire avec leurs propres enseignes. Chacune reste cliquable
          — c'est le chemin le plus court vers une seule salle. */}
      <div style={{ padding: '16px 26px 22px' }}>
        <div className="flex flex-wrap items-center justify-center" style={{ gap: 0 }}>
          {enseignes.map((salle, i) => (
            <div key={salle.id} className="flex flex-none items-center">
              {/* Un filet entre deux enseignes : sans lui, les deux logos se
                  touchent et on ne sait plus où l'un finit. */}
              {i > 0 && (
                <span aria-hidden className="flex-none"
                  style={{ width: 1, height: 42, margin: '0 26px', background: 'var(--uni-line)' }} />
              )}
              <button type="button"
                onClick={() => salleUnique ? undefined : choisirSalle(salle.slug ?? salle.id)}
                className="flex flex-none items-center justify-center border-none bg-transparent p-0"
                style={{
                  /* UNE BOÎTE COMMUNE, et l'enseigne se loge dedans.
                     Les deux logos n'ont pas du tout les mêmes proportions —
                     l'Arc-en-Ciel est une bande (2,74), Le Palace un carré
                     (1,6). Calés sur la LARGEUR comme ils l'étaient, le
                     second sortait à 125 px de haut contre 73 au premier :
                     une enseigne écrasait l'autre. À boîte égale, chacune
                     prend la place qu'elle peut sans dépasser, et la ligne
                     retrouve son aplomb. */
                  width:  salleUnique ? 270 : 186,
                  height: salleUnique ? 100 : 76,
                  cursor: salleUnique ? 'default' : 'pointer',
                }}
                aria-label={salle.nom}>
                {logoDeLaSalle(salle.slug) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoDeLaSalle(salle.slug)!} alt={salle.nom}
                    style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto', objectFit: 'contain', display: 'block' }} />
                ) : (
                  <span className="text-center">
                    <span className="block font-title"
                      style={{ fontSize: salleUnique ? 26 : 19, fontWeight: 700, letterSpacing: '-.02em', color: 'var(--uni-ink)' }}>
                      {salle.nom}
                    </span>
                    {salle.commune && (
                      <span className="block" style={{ marginTop: 3, fontSize: 11.5, color: 'var(--uni-dim2)' }}>
                        {salle.commune}
                      </span>
                    )}
                  </span>
                )}
              </button>
            </div>
          ))}
          {/* En « Tous » — et quand il n'y a aucune salle — c'est ce titre qui
              porte la page, a la place des enseignes empilees. */}
          {enseignes.length === 0 && (
            <h1 className="m-0 font-title"
              style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-.02em', color: 'var(--uni-ink)' }}>
              Au cinéma
            </h1>
          )}
        </div>

        {/* En agrégé, la ligne d'enseignes ne dit pas d'elle-même ce qu'on
            regarde : cette phrase le dit. Sur une seule salle, sa ville est
            déjà en haut à droite — la répéter n'apprendrait rien. */}
        {!salleUnique && salles.length > 1 && (
          <p className="m-0 text-center" style={{ marginTop: 14, fontSize: 12, color: 'var(--uni-dim2)' }}>
            {salles.length} salles autour de vous
          </p>
        )}
      </div>

      {/* Choisir sa salle — n'apparaît qu'à partir de la deuxième.

          ELLES PASSENT A LA LIGNE, elles ne defilent pas. En defilement
          horizontal centre, la premiere pastille sortait de l'ecran par la
          GAUCHE et devenait inatteignable : on ne peut pas remonter avant le
          debut d'une zone centree. Des qu'un troisieme cinema est arrive, le
          bouton « Tous » a disparu. A la ligne, tout reste visible et
          cliquable, quel que soit le nombre de salles. */}
      {salles.length > 1 && (
        <div className="flex flex-wrap justify-center px-4 pb-4"
          style={{ gap: 8, rowGap: 8 }}>
          {[{ id: 'tous', nom: 'Tous', cle: null as string | null }, ...salles.map(c => ({
            id: c.id, nom: c.nom, cle: c.slug ?? c.id,
          }))].map(o => {
            const actif = o.cle === null ? !cinema : cinema?.id === o.id
            return (
              <button key={o.id} onClick={() => choisirSalle(o.cle)}
                className="flex-none"
                style={{
                  // Un nom long ne pousse plus la ligne hors de l'ecran : il
                  // se coupe proprement avec des points de suspension.
                  maxWidth: 'min(15rem, 46vw)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  borderRadius: 999, padding: '7px 13px', fontSize: 12,
                  fontWeight: actif ? 700 : 600,
                  border: `1px solid ${actif ? 'var(--uni-accent)' : 'rgba(250,251,250,.12)'}`,
                  background: actif ? 'rgba(157,207,238,.14)' : 'transparent',
                  color: actif ? 'var(--uni-accent2)' : 'var(--uni-dim)',
                }}>
                {o.nom}
              </button>
            )
          })}
        </div>
      )}

      {/* Onglets centrés */}
      <div className="flex justify-center gap-7 px-4" style={{ borderBottom: '1px solid var(--uni-line)' }}>
        {ONGLETS.map(o => {
          const actif = o.id === onglet
          return (
            <button key={o.id} onClick={() => setOnglet(o.id)}
              className="flex-none whitespace-nowrap bg-transparent"
              style={{
                border: 'none', borderBottom: `2px solid ${actif ? 'var(--uni-accent)' : 'transparent'}`,
                padding: '11px 0 10px', fontSize: 13.5,
                fontWeight: actif ? 700 : 600,
                color: actif ? 'var(--uni-accent2)' : 'var(--uni-dim)',
              }}>
              {o.label}
            </button>
          )
        })}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full"
            style={{ border: '3px solid rgba(157,207,238,.2)', borderTopColor: 'var(--uni-accent)' }} />
        </div>
      ) : !salles.length ? (
        <Vide texte="Aucune salle n’a encore rejoint La Place." />
      ) : onglet === 'films' ? (
        <>
          <Titre texte="À l'affiche" compteur={filmsAffiche.length} />
          {filmsAffiche.length === 0 ? (
            <Vide texte="Le programme n’est pas encore publié." />
          ) : (
            /* Sur téléphone, un rouleau qu'on pousse au pouce. Sur ordinateur,
               la même ligne défile toute seule en boucle : la liste est écrite
               DEUX fois, la copie prenant le relais quand l'originale sort du
               cadre — c'est ce qui rend la boucle invisible. Sur téléphone,
               le rouleau avance aussi tout seul, très doucement
               (useDefilementDoux) : la copie (`pcv-cineDup`) n'y apparaît que
               quand ce défilement tourne.
               L'enveloppe qui rogne est `display: contents` sous 1024 px :
               elle ne produit aucune boîte, le rouleau du téléphone est celui
               d'avant, au pixel près.
               Mêmes rouages que le carrousel des partenaires du Village. */
            <div className="pcv-cineCarrousel" style={{ ['--pcv-n' as string]: filmsAffiche.length }}>
            <div>{/* cadre : sur téléphone la piste y glisse au lieu de défiler (useDefilementDoux) */}
            <div ref={piste} className="pcv-cinePiste flex gap-3 lg:overflow-x-auto px-[18px] pb-1.5" style={{ scrollbarWidth: 'none' }}>
              {[...filmsAffiche, ...filmsAffiche].map((f, i) => {
                const copie = i >= filmsAffiche.length
                return (
                  <Link key={`${f.id}-${i}`} href={`/cinema/film/${f.id}`}
                    className={`pcv-cineAff w-[118px] flex-none no-underline${copie ? ' pcv-cineDup' : ''}`}
                    aria-hidden={copie} tabIndex={copie ? -1 : undefined}>
                    <Affiche film={f} largeur={118} />
                    <div className="line-clamp-2"
                      style={{ marginTop: 9, fontSize: 13, fontWeight: 600, lineHeight: 1.3, letterSpacing: '-.01em', color: 'var(--uni-ink)' }}>
                      {f.titre}
                    </div>
                    {f.duree_min ? <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--uni-dim2)' }}>{f.duree_min} min</div> : null}
                  </Link>
                )
              })}
            </div>
            </div>
            </div>
          )}

          {seancesDuJour.length > 0 && (
            <>
              <Titre texte="Aujourd'hui" compteur={seancesDuJour.length} />
              <ListeSeances jour={aujourdhui} liste={seancesDuJour} films={filmsParId} billetterie={billetterie} salles={salleUnique ? null : nomsSalles} sansBandeau />
              {/* La suite est dans l'onglet d'à côté : sans cette porte, on
                  voyait les séances du jour et on croyait que c'était tout. */}
              <button onClick={() => setOnglet('programme')}
                className="mx-auto flex items-center gap-2 border-none bg-transparent"
                style={{ marginTop: 14, padding: '10px 18px', borderRadius: 999, border: '1px solid var(--uni-line)', fontSize: 12.5, fontWeight: 700, color: 'var(--uni-accent2)' }}>
                Voir tout le programme
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" />
                </svg>
              </button>
            </>
          )}
        </>
      ) : onglet === 'programme' ? (
        <>
          {/* Bandeau des 7 jours à venir */}
          <div className="pcv-cineJours flex gap-[7px] overflow-x-auto" style={{ padding: '14px 18px 4px', scrollbarWidth: 'none' }}>
            {semaine.map(d => {
              const { nom, num } = jourCourt(d)
              const actif = (jour ?? aujourdhui) === d
              const n = seances.filter(s => s.date === d).length
              return (
                <button key={d} onClick={() => setJour(d)}
                  className="flex-none text-center"
                  style={{
                    width: 46, borderRadius: 11, padding: '8px 0 9px',
                    background: actif ? 'rgba(157,207,238,.14)' : 'rgba(250,251,250,.04)',
                    border: `1px solid ${actif ? 'var(--uni-accent)' : 'rgba(250,251,250,.06)'}`,
                    color: actif ? 'var(--uni-accent2)' : 'var(--uni-ink)',
                    // Un jour sans séance reste cliquable mais s'efface : on ne
                    // fait pas croire qu'il se passe quelque chose.
                    opacity: n === 0 ? 0.45 : 1,
                  }}>
                  <span style={{ display: 'block', fontSize: 9.5, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: actif ? 'rgba(157,207,238,.6)' : 'var(--uni-dim2)' }}>{nom}</span>
                  <b className="font-title" style={{ display: 'block', fontSize: 17, lineHeight: 1.1, marginTop: 2, fontWeight: 700 }}>{num}</b>
                </button>
              )
            })}
          </div>

          {parJour.length === 0 ? (
            <Vide texte="Aucune séance ce jour-là." />
          ) : parJour.map(([d, liste]) => (
            <ListeSeances key={d} jour={d} liste={liste} films={filmsParId} billetterie={billetterie} salles={salleUnique ? null : nomsSalles} />
          ))}

          {jour && (
            <button onClick={() => setJour(null)}
              className="block w-full border-none"
              style={{ borderTop: '1px solid var(--uni-line)', background: 'rgba(157,207,238,.06)', padding: 13, fontSize: 12.5, fontWeight: 700, color: 'var(--uni-accent)' }}>
              Voir toute la programmation
            </button>
          )}
        </>
      ) : (
        <Evenements liste={data?.evenements ?? []} />
      )}

      <BottomNavBar />
    </div>
  )
}

/* ─── Briques ─────────────────────────────────────────────────────────── */

/**
 * Le compteur se tient CONTRE le titre, pas à l'autre bout de la ligne :
 * seul à droite, il flottait sans qu'on sache ce qu'il comptait.
 */
function Titre({ texte, compteur }: { texte: string; compteur?: number }) {
  return (
    <div className="flex items-baseline gap-2" style={{ padding: '18px 18px 10px' }}>
      <h2 className="m-0 font-title" style={{ fontSize: 19, fontWeight: 700, letterSpacing: '-.01em', color: 'var(--uni-ink)' }}>{texte}</h2>
      {typeof compteur === 'number' && (
        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--uni-dim2)' }}>{compteur}</span>
      )}
    </div>
  )
}

function Vide({ texte }: { texte: string }) {
  return <p className="px-[18px] py-10 text-center" style={{ fontSize: 12.5, color: 'var(--uni-dim)' }}>{texte}</p>
}

/**
 * Liste de séances, bord à bord. Pas d'encadré arrondi : la maquette veut des
 * lignes qui filent d'un bord à l'autre, la colonne d'heure séparée par un
 * filet vertical, et pas de séparateur sous la dernière.
 */
function ListeSeances({ jour, liste, films, billetterie, salles, sansBandeau }: {
  jour: string
  liste: Seance[]
  films: Map<string, Film>
  billetterie: string | null
  /** Les noms de salle, quand plusieurs cinémas sont affichés ensemble.
      `null` quand on regarde une seule salle : le répéter n'apprend rien. */
  salles: Map<string, string> | null
  sansBandeau?: boolean
}) {
  return (
    <div>
      {!sansBandeau && (
        <div className="flex items-center justify-between gap-2"
          style={{ padding: '9px 18px', fontSize: 11.5, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', color: 'var(--uni-accent)', background: 'var(--uni-band)', borderBottom: '1px solid var(--uni-line)' }}>
          <span>{jourLong(jour)}</span>
          <em style={{ fontStyle: 'normal', fontWeight: 700, letterSpacing: '.02em', textTransform: 'none', color: 'var(--uni-dim2)', fontSize: 11 }}>
            {liste.length} séance{liste.length > 1 ? 's' : ''}
          </em>
        </div>
      )}
      {liste.map((s, i) => {
        const f = films.get(s.film_id)
        const lien = s.billetterie_url || billetterie
        return (
          <div key={s.id} className="flex items-center gap-[13px]"
            style={{ padding: '11px 18px', borderBottom: i === liste.length - 1 ? 'none' : '1px solid rgba(250,251,250,.07)' }}>
            <span className="flex-none font-title tabular-nums"
              style={{ width: 50, paddingRight: 13, borderRight: '1px solid rgba(250,251,250,.12)', fontSize: 15, fontWeight: 800, color: 'var(--uni-accent2)' }}>
              {formatHeure(s.heure)}
            </span>
            {/* L'affiche en tout petit : on reconnaît un film à son image
                avant de lire son titre. Calée sur la hauteur du texte pour
                que la ligne garde exactement sa taille. */}
            <span className="flex-none overflow-hidden"
              style={{ width: 23, height: 34, borderRadius: 4, background: 'rgba(157,207,238,.1)', border: '1px solid rgba(157,207,238,.14)' }}>
              {f?.affiche_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.affiche_url} alt="" className="h-full w-full object-cover" loading="lazy" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <Link href={`/cinema/film/${s.film_id}`} className="block truncate no-underline"
                style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-.01em', color: 'var(--uni-ink)' }}>
                {f?.titre ?? 'Film'}
              </Link>
              <div style={{ marginTop: 2, fontSize: 11, color: 'var(--uni-dim2)' }}>
                {[
                  salles?.get(s.etablissement_id) ?? null,
                  s.version.toUpperCase(),
                  f?.duree_min ? `${f.duree_min} min` : null,
                  s.salle, s.note,
                ].filter(Boolean).join(' · ')}
              </div>
            </div>
            {lien ? (
              <a href={lien} target="_blank" rel="noopener noreferrer" className="flex-none no-underline"
                style={{ border: '1px solid rgba(157,207,238,.45)', borderRadius: 7, padding: '6px 11px', fontSize: 11.5, fontWeight: 700, color: 'var(--uni-accent2)' }}>
                Réserver
              </a>
            ) : (
              // Pas de réservation en ligne pour cette salle : on l'annonce
              // sans faire croire à un bouton, et on n'envoie nulle part.
              <span className="flex-none" style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--uni-dim2)' }}>
                Sur place
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

/**
 * Événements du cinéma. Ce sont des événements de l'agenda du village, pas des
 * séances : même modèle de données, et ils apparaissent donc aussi ailleurs
 * dans l'app. Pas de doublon de modèle.
 */
function Evenements({ liste }: { liste: Evenement[] }) {
  const [cat, setCat] = useState<string>('tout')
  const cats = useMemo(() => {
    // Le libellé libre prime : « ciné-débat » dit mieux que « autre ».
    const s = new Set(liste.map(e => e.categorie_libre || e.categorie).filter(Boolean) as string[])
    return ['tout', ...Array.from(s)]
  }, [liste])
  const filtres = cat === 'tout' ? liste : liste.filter(e => (e.categorie_libre || e.categorie) === cat)
  const [phare, ...suite] = filtres

  if (!liste.length) return <Vide texte="Aucun événement programmé pour l’instant." />

  return (
    <>
      {/* Chips seulement s'il y a de quoi filtrer — un seul choix n'est pas un filtre. */}
      {cats.length > 2 && (
        <div className="flex gap-2 overflow-x-auto" style={{ padding: '14px 18px 0', scrollbarWidth: 'none' }}>
          {cats.map(c => {
            const actif = c === cat
            return (
              <button key={c} onClick={() => setCat(c)} className="flex-none whitespace-nowrap"
                style={{
                  borderRadius: 999, padding: '7px 13px', fontSize: 12,
                  fontWeight: actif ? 700 : 600,
                  border: `1px solid ${actif ? 'var(--uni-accent)' : 'rgba(250,251,250,.12)'}`,
                  background: actif ? 'rgba(157,207,238,.14)' : 'transparent',
                  color: actif ? 'var(--uni-accent2)' : 'var(--uni-dim)',
                }}>
                {c === 'tout' ? 'Tout' : c}
              </button>
            )
          })}
        </div>
      )}

      {phare && (
        <Link href={lienEvenement(phare)} className="block no-underline"
          style={{ margin: '14px 18px 0', borderRadius: 16, padding: 18, background: 'linear-gradient(140deg,rgba(157,207,238,.16),rgba(157,207,238,.03))', border: '1px solid var(--uni-line)' }}>
          <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--uni-accent)' }}>
            À ne pas manquer
          </span>
          <h3 className="m-0 font-title" style={{ marginTop: 10, fontSize: 20, fontWeight: 700, lineHeight: 1.2, color: 'var(--uni-ink)' }}>{phare.titre}</h3>
          <div style={{ marginTop: 8, fontSize: 12.5, color: 'var(--uni-dim)', lineHeight: 1.5 }}>
            {jourLong(phare.date_debut)}{phare.heure ? ` · ${formatHeure(phare.heure)}` : ''}
            {phare.lieu?.nom && <><br />{[phare.lieu.nom, phare.lieu.commune].filter(Boolean).join(' · ')}</>}
          </div>
          <span className="inline-flex items-center"
            style={{ marginTop: 14, gap: 7, borderRadius: 9, background: 'var(--uni-accent)', color: '#0E1620', padding: '10px 14px', fontSize: 12.5, fontWeight: 800 }}>
            Voir l’événement
          </span>
        </Link>
      )}

      <div className="flex flex-col gap-2.5" style={{ margin: '12px 18px 0' }}>
        {suite.map(e => {
          const { nom, num } = jourCourt(e.date_debut)
          // Le nom du lieu suffit s'il est parlant ; sinon l'adresse prend le
          // relais. Les répéter tous les deux allongerait la carte pour rien.
          const lieu = [e.lieu?.nom, e.lieu?.commune ?? e.lieu?.adresse]
            .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ') || null
          return (
            <Link key={e.id} href={lienEvenement(e)} className="flex overflow-hidden no-underline"
              style={{ borderRadius: 13, background: 'var(--uni-panel)', border: '1px solid rgba(250,251,250,.07)' }}>
              <div className="flex flex-none flex-col items-center justify-center gap-0.5"
                style={{ width: 58, background: 'rgba(157,207,238,.07)', borderRight: '1px solid var(--uni-line)' }}>
                <b className="font-title" style={{ fontSize: 20, lineHeight: 1, fontWeight: 700, color: 'var(--uni-accent2)' }}>{num}</b>
                <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(157,207,238,.6)' }}>{nom}</span>
              </div>
              <div className="min-w-0 flex-1" style={{ padding: 12 }}>
                {(e.categorie_libre || e.categorie) && (
                  <span style={{ display: 'inline-block', borderRadius: 4, padding: '2px 7px', fontSize: 9, fontWeight: 800, letterSpacing: '.07em', textTransform: 'uppercase', background: 'rgba(157,207,238,.16)', color: 'var(--uni-accent2)' }}>
                    {e.categorie_libre || e.categorie}
                  </span>
                )}
                <div className="truncate" style={{ marginTop: 6, fontSize: 13.5, fontWeight: 600, letterSpacing: '-.01em', color: 'var(--uni-ink)' }}>{e.titre}</div>
                <div style={{ marginTop: 4, fontSize: 11.5, color: 'var(--uni-dim2)' }}>
                  {jourLong(e.date_debut)}{e.heure ? ` · ${formatHeure(e.heure)}` : ''}
                </div>
                {lieu && (
                  <div className="flex items-center gap-1 truncate" style={{ marginTop: 3, fontSize: 11, color: 'var(--uni-dim2)' }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none', opacity: .7 }}>
                      <path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z"/><circle cx="12" cy="10" r="2.5"/>
                    </svg>
                    <span className="truncate">{lieu}</span>
                  </div>
                )}
              </div>
              {/* La photo de l'événement, format carte plutôt qu'affiche : ce
                  n'est pas un film, c'est une soirée. */}
              {e.image_url && (
                <span className="flex-none self-stretch overflow-hidden" style={{ width: 74, borderLeft: '1px solid rgba(250,251,250,.07)' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                </span>
              )}
            </Link>
          )
        })}
      </div>
    </>
  )
}
