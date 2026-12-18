import Link from 'next/link'
import { ListeCartouches } from '@/components/EventListCard'
import BottomNavBar from '@/components/BottomNavBar'

/*
 * Hauteur de la barre du bas : la valeur de BottomNavBar (NAV_H). Recopiée
 * ici parce que ce gabarit est rendu côté SERVEUR : une constante importée
 * d'un module 'use client' y arrive comme une référence, pas comme un nombre
 * (« [object Object]24px » : la marge basse sautait, la fin de la liste
 * passait sous la barre). Si NAV_H change, changer ici aussi.
 */
const NAV_H = 68
import PartagerPage from '@/components/PartagerPage'
import TitreVivant from '@/components/village/TitreVivant'
import OngletsPages, { AttentePages, FiltreCommune } from '@/components/OngletsPages'
import { lienEvenement } from '@/lib/lienEvenement'
import { enJsonLd, SITE } from '@/lib/seo'
import type { Evenement, EvenementCard } from '@/lib/types'
import type { GroupeLiens, Lien, Onglet, SourcePage } from '@/lib/agendaPublic'
import LogoSite from '@/components/LogoSite'

/**
 * Le gabarit des pages d'entrée depuis Google (« Que faire à Ganges ? »,
 * « Concerts dans les Cévennes », « Ce week-end »), dans l'allure de l'agenda
 * de l'app : en-tête au logo, pastilles de type en haut, les cartouches de
 * l'agenda (EventListCard, la même que sur la carte, avec ses boutons carte,
 * favori, partage), barre du bas. Rendu
 * serveur : tout est dans le HTML que lit Google.
 */
export default function PageAgendaPublic({ titre, resume, evenements, total, source, vide, ariane = [], onglets = [], titreListe, liens = [], filtreCommune,
  titreH1, arianeIci, vitrine, programme, paramsCarte, heros, chapo, ordinateur, garderDefilement }: {
  titre: string
  /**
   * Choisir un type ou une commune ne ramène pas en haut de page : seule la
   * liste du programme change (Noël, où les filtres sont en bas de page).
   */
  garderDefilement?: boolean
  /** À côté du titre (Noël : le bandeau des chiffres). Sous le titre sur téléphone. */
  heros?: React.ReactNode
  /** Une phrase d'intro sous le résumé, sur ordinateur seulement. */
  chapo?: string
  /**
   * La mise en page ordinateur refondue (maquette « noel-pc-equilibre ») :
   * pas de 2e barre, héros sur 2 colonnes, programme avec colonne de filtres
   * collante, cartouches sur 2 colonnes, titres vivants. Rien ne change sur
   * téléphone. Noël, territoire, commune et week-end la demandent (17/12) ;
   * les pages d'un seul type, pas encore.
   */
  ordinateur?: boolean
  /** Le H1 mis en forme (Noël : « dans les <em>Cévennes</em> ») ; `titre` sinon. */
  titreH1?: React.ReactNode
  /** Le dernier maillon du chemin, sans lien (« Cévennes › Noël »). */
  arianeIci?: string
  /** Un bloc entre l'en-tête et la liste (la vitrine de Noël). */
  vitrine?: React.ReactNode
  /** Les types, les communes et la liste dans un bloc blanc titré (« Tout le programme »). */
  programme?: { titre: string; sousTitre: string }
  /** Passé aux cartouches : où mène leur 📍 (« noel=1 » : la carte de Noël). */
  paramsCarte?: string
  /** La ligne sous le titre : « 33 événements » en gras, puis la suite. */
  resume: { n: number; suite?: string }
  /** Les premières cartouches (PAR_PAGE) ; la suite vient en descendant. */
  evenements: Evenement[]
  /** Combien la liste en compte en tout, et où demander la suite. */
  total?: number
  source?: SourcePage
  vide: string
  /** Le chemin au-dessus : Cévennes › Ganges. */
  ariane?: Lien[]
  /** Les pastilles de type : « Tout », « Ateliers 11 »… chacune est une page. */
  onglets?: Onglet[]
  /** Intertitre au-dessus des cartouches (page territoire : « Ce week-end »). */
  titreListe?: string
  /** Un petit bloc en bas : les communes autour, ou toutes les communes. */
  liens?: GroupeLiens[]
  /** Page qui couvre tout un territoire (Noël) : le choix de la commune, sous les types. */
  filtreCommune?: React.ComponentProps<typeof FiltreCommune>
}) {
  // La liste, dite aux moteurs : chaque entrée pointe vers sa fiche.
  const ld = evenements.length ? {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: titre,
    itemListElement: evenements.slice(0, 50).map((e, i) => ({
      '@type': 'ListItem', position: i + 1, url: `${SITE}${lienEvenement(e)}`, name: e.titre,
    })),
  } : null

  return (
    <main className={`min-h-[100dvh] bg-creme font-inter text-texte${ordinateur ? ' pap-pc lpv-titre-pc' : ''}`} style={{ paddingBottom: `calc(${NAV_H + 24}px + env(safe-area-inset-bottom))` }}>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: enJsonLd(ld) }} />}
      {ordinateur && <style>{CSS_PC}</style>}
      {programme && <style>{CSS_PROG_TEL}</style>}

      {/* L'en-tête de la carte : logo, Partager. Sur ordinateur (mise en page
          refondue), doublon de l'en-tête du site : masqué. */}
      <header className={ordinateur ? 'pcv-hide' : undefined} style={{ position: 'sticky', top: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: '#fff', padding: '8px 12px', paddingTop: 'max(8px, env(safe-area-inset-top, 8px))', borderBottom: '1px solid #EDE8E0', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
        <Link href="/" aria-label="La Place, accueil" style={{ lineHeight: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <LogoSite style={{ height: 38, width: 'auto', objectFit: 'contain', display: 'block' }} />
        </Link>
        <PartagerPage titre={titre} />
      </header>

      <div className="pap-w">
      <div className="pap-hero">
      <div className="pap-heroL px-4 pt-4">
        {(ariane.length > 0 || arianeIci) && (
          <nav aria-label="Vous êtes ici" className="mb-1.5 text-[12px] font-semibold" style={{ color: '#6B5E4E' }}>
            {ariane.map((a, i) => (
              <span key={a.href}>
                {i > 0 && <span aria-hidden> › </span>}
                <Link href={a.href} style={{ color: '#2D5A3D', textDecoration: 'none' }}>{a.label}</Link>
              </span>
            ))}
            {arianeIci && <span aria-current="page">{ariane.length > 0 && <span aria-hidden> › </span>}{arianeIci}</span>}
          </nav>
        )}
        <h1 className={`pap-h1 m-0 font-title leading-[1.15] ${titreH1 ? 'text-[26px] font-medium' : 'text-[24px]'}`} style={{ color: '#1A1209', letterSpacing: '-0.01em' }}>{titreH1 ?? titre}</h1>
        <p className="pap-sub m-0 mt-1 text-[13px]" style={{ color: '#6B5E4E' }}>
          <b style={{ color: '#1A1209' }}>{resume.n} événement{resume.n > 1 ? 's' : ''}</b>
          {resume.suite ? ` · ${resume.suite}` : ''}
        </p>
        {chapo && <p className="pap-chapo">{chapo}</p>}
      </div>
      {heros}
      </div>

      {vitrine}

      {/* « Tout le programme » : un bloc blanc qui remonte sur le fond crème.
          Sur ordinateur : une colonne de filtres collante, la liste à droite. */}
      <div className={programme ? 'pap-prog' : undefined} style={programme ? { marginTop: 30, background: '#fff', borderTop: '1px solid #EEE6D8', borderRadius: '24px 24px 0 0', boxShadow: '0 -6px 18px rgba(44,28,16,0.05)', paddingBottom: 20 } : undefined}>
        <div className="pap-side">
        {programme && (
          <div className="pap-progT px-4 pb-3 pt-5">
            <h2 className="m-0 font-title text-[18px] font-medium leading-[1.2]" style={{ color: '#1A1209', letterSpacing: '-0.01em' }}>{vitrine ? <TitreVivant texte={programme.titre} /> : programme.titre}</h2>
            <p className="m-0 mt-[3px] text-[13px]" style={{ color: '#6B5E4E' }}>{programme.sousTitre}</p>
          </div>
        )}

        {/* Les types, en haut, comme les filtres de l'agenda — mais chacun est
            une page (« Ateliers à Ganges »), donc un vrai lien pour Google. */}
        {onglets.length > 1 && <div className="pap-types">{ordinateur && <span className="pap-lbl">Type</span>}<OngletsPages onglets={onglets} garderDefilement={garderDefilement} /></div>}
        {filtreCommune && filtreCommune.communes.length > 1 && <div className="pap-com">{ordinateur && <span className="pap-lbl">Commune</span>}<FiltreCommune garderDefilement={garderDefilement} {...filtreCommune} /></div>}
        </div>

        <div className="pap-main px-3 pt-4">
          {titreListe && evenements.length > 0 && (
            <h2 className="m-0 mb-2.5 px-1 font-title text-[16px]" style={{ color: '#1A1209' }}>{titreListe}</h2>
          )}
          {evenements.length === 0 ? (
            <p className="m-0 px-1 pt-2 text-[14px]" style={{ color: '#6B5E4E' }}>{vide}</p>
          ) : (
            <ListeCartouches key={titre} evenements={evenements as unknown as EvenementCard[]} total={total} source={source} paramsCarte={paramsCarte} />
          )}
        </div>
      </div>

      {liens.filter(g => g.liens.length > 0).map(g => (
        <nav key={g.titre} aria-label={g.titre} className="pap-liens mt-7 px-4">
          {/* Avec la vitrine (Noël), les titres s'allument au défilement comme sur le Village (NoelVitrine). */}
          <h2 className="m-0 font-title text-[16px]" style={{ color: '#1A1209' }}>{vitrine ? <TitreVivant texte={g.titre} /> : g.titre}</h2>
          {/* Les plus fournies en tuiles (Noël par commune), le reste en pastilles. */}
          {g.tuiles ? (
            <div className="pap-tuiles mt-2.5 grid grid-cols-3 gap-2">
              {g.liens.slice(0, g.tuiles).map(l => (
                <Link key={l.href} href={l.href} style={{ display: 'block', minWidth: 0, borderRadius: 14, background: '#fff', border: '1px solid #E6DCC8', padding: 10, textDecoration: 'none' }}>
                  <b className="font-title" style={{ display: 'block', fontSize: 20, fontWeight: 600, color: '#2D5A3D', lineHeight: 1 }}>{l.n}</b>
                  <span style={{ display: 'block', marginTop: 4, fontSize: 12, fontWeight: 700, color: '#1A1209', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.label}</span>
                </Link>
              ))}
            </div>
          ) : null}
          <div className="pap-chips mt-2.5 flex flex-wrap gap-2">
            {(g.tuiles ? g.liens.slice(g.tuiles) : g.liens).map(l => (
              <Link
                key={l.href}
                href={l.href}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, height: 32, padding: '0 12px', borderRadius: 999, background: '#fff', border: '1px solid #E6DCC8', color: '#1A1209', fontSize: 13, fontWeight: 600, textDecoration: 'none' }}
              >
                {l.label}
                {l.n != null && <span style={{ fontWeight: 500, color: '#6B5E4E' }}>{l.n}</span>}
              </Link>
            ))}
          </div>
        </nav>
      ))}
      </div>

      <BottomNavBar activeTab="carte" />
      <AttentePages squelette={<SqueletteAgendaPublic />} page={titre} sautMemePage={garderDefilement} />
    </main>
  )
}

/** « Que faire dans les Cévennes ? » → le nom du lieu en couleur, comme à Noël. */
export function TitreEnCouleur({ texte: brut, nom }: { texte: string; nom: string }) {
  // Le « ? » ne part jamais seul à la ligne.
  const texte = brut.replace(/ ([?!:;])/g, ' $1')
  const i = texte.lastIndexOf(nom)
  if (i < 0) return <>{texte}</>
  return <>{texte.slice(0, i)}<em style={{ fontStyle: 'normal', color: '#C84B2F' }}>{nom}</em>{texte.slice(i + nom.length)}</>
}

/*
 * Téléphone : arrivé à « Tout le programme », son en-tête (titre, types,
 * commune) se colle sous la barre du logo et la liste défile dessous — les
 * filtres restent à portée de pouce. La barre fait 38 px de logo + 2 × 8 px
 * (le haut suit l'encoche) + 1 px de bordure. Le collage s'arrête avec le
 * bloc blanc du programme (son parent).
 */
const CSS_PROG_TEL = `
@media (max-width:1023px){
  .pap-prog .pap-side{position:sticky;top:calc(max(8px, env(safe-area-inset-top, 8px)) + 47px);z-index:40;background:#fff;border-radius:24px 24px 0 0;padding-bottom:10px;box-shadow:0 8px 12px -10px rgba(44,28,16,.18)}
  .pap-prog .pap-progT{padding-top:16px}
}
`

/*
 * La mise en page ordinateur refondue (`ordinateur`, page de Noël) — maquette
 * « noel-pc-equilibre ». Tout est sous @media ≥ 1024 px : rien ne change sur
 * téléphone, sauf les deux étiquettes « Commune » / « Type » et la phrase
 * d'intro, masquées. Les composants dessous (pastilles, cartouches) ont leurs
 * styles en ligne : d'où les !important.
 */
const CSS_PC = `
.pap-lbl,.pap-chapo{display:none}
@media (min-width:1024px){
  .pap-pc{padding-bottom:72px!important}
  .pap-pc .pap-w{width:min(1156px,calc(100% - 48px));margin:0 auto}
  /* Héros sur 2 colonnes : titre à gauche, bandeau des chiffres à droite. */
  .pap-pc .pap-hero{display:grid;grid-template-columns:1fr 520px;gap:48px;align-items:center;padding:36px 0 8px}
  .pap-pc .pap-heroL{padding:0}
  .pap-pc .pap-heroL nav{font-size:12.5px;margin-bottom:0}
  .pap-pc .pap-h1{margin-top:10px;font-size:44px;line-height:1.08;letter-spacing:-.025em!important}
  .pap-pc .pap-sub{margin-top:14px;font-size:14.5px}
  .pap-pc .pap-chapo{display:block;margin:8px 0 0;font-size:15px;line-height:1.55;color:#4F4336;max-width:46ch}
  /* Tout le programme : colonne de filtres collante (sous l'en-tête du site), liste à droite. */
  .pap-pc .pap-prog{display:grid;grid-template-columns:260px 1fr;gap:32px;align-items:start;margin-top:60px!important;padding:40px 0 0!important;background:none!important;border-radius:0!important;box-shadow:none!important;border-top:1px solid #EAE1D2!important}
  .pap-pc .pap-side{position:sticky;top:84px;display:flex;flex-direction:column}
  .pap-pc .pap-progT{padding:0}
  .pap-pc .pap-progT p{margin-top:6px;font-size:13.5px;line-height:1.45}
  .pap-pc .pap-lbl{display:block;margin:22px 0 8px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#6B5E4E}
  .pap-pc .pap-com{order:1}.pap-pc .pap-types{order:2}
  .pap-pc .pap-com>div{margin:0;padding:0}
  .pap-pc .pap-com label{display:flex!important;width:100%;height:42px!important;border-radius:12px!important;font-size:13.5px!important}
  .pap-pc .pap-com label>svg:last-of-type{margin-left:auto}
  .pap-pc .pap-types nav{flex-direction:column;gap:2px!important;margin:0;padding:0;overflow:visible}
  .pap-pc .pap-types nav a{height:38px!important;padding:0 12px!important;border-radius:10px!important;border:0!important;font-size:14px!important;font-weight:600!important;gap:10px!important}
  .pap-pc .pap-types nav a[style*="background: rgb(255, 255, 255)"]{background:transparent!important}
  .pap-pc .pap-types nav a[style*="background: rgb(255, 255, 255)"]:hover{background:#F3EDE2!important}
  .pap-pc .pap-types nav a>span[style*="opacity"]{margin-left:auto;font-size:12.5px}
  .pap-pc .pap-main{padding:0}
  /* Les cartouches sur 2 colonnes, 104 px de haut. */
  .pap-pc .pap-main>div{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .pap-pc .pap-main>div>a{height:104px!important;transition:box-shadow .15s}
  .pap-pc .pap-main>div>a:hover{box-shadow:0 6px 18px rgba(44,28,16,.12)!important}
  .pap-pc .pap-main>div>a>div:first-child{width:104px!important}
  .pap-pc .pap-main>div>a h3{font-size:14.5px!important}
  .pap-pc .pap-main>div>a p{font-size:12px!important}
  .pap-pc .pap-main>div>div{grid-column:1/-1}
  /* Noël par commune : 6 tuiles sur une ligne, puis les pastilles. */
  .pap-pc .pap-liens{margin-top:52px;padding:0}
  .pap-pc .pap-liens h2{margin-bottom:16px;padding:2px 0}
  .pap-pc .pap-tuiles{grid-template-columns:repeat(6,1fr);gap:12px;margin-top:0}
  .pap-pc .pap-tuiles a{padding:14px 16px!important}
  .pap-pc .pap-tuiles a:hover,.pap-pc .pap-chips a:hover{border-color:#2D5A3D!important}
  .pap-pc .pap-tuiles b{font-size:26px!important;font-weight:500!important}
  .pap-pc .pap-tuiles span{margin-top:6px!important;font-size:13px!important}
  .pap-pc .pap-chips{margin-top:12px}
  .pap-pc .pap-chips a{height:34px!important;padding:0 13px!important}
}
`

/**
 * L'écran d'attente des pages d'entrée (AttentePages) : même en-tête, même
 * barre du bas, des cartouches grises. Affiché AUSSITÔT qu'on touche une
 * pastille ou un lien, pendant que la page suivante arrive.
 */
export function SqueletteAgendaPublic() {
  const gris = '#ECE6DC'
  return (
    <main className="min-h-[100dvh] bg-creme font-inter" style={{ paddingBottom: `calc(${NAV_H + 24}px + env(safe-area-inset-bottom))` }} aria-busy="true">
      <header style={{ position: 'sticky', top: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: '#fff', padding: '8px 12px', paddingTop: 'max(8px, env(safe-area-inset-top, 8px))', borderBottom: '1px solid #EDE8E0', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <LogoSite style={{ height: 38, width: 'auto', objectFit: 'contain', display: 'block' }} />
        <div style={{ width: 92, height: 34, borderRadius: 999, background: '#F7F1E6' }} />
      </header>
      <div className="animate-pulse px-4 pt-4">
        <div style={{ width: '45%', height: 12, borderRadius: 6, background: gris }} />
        <div style={{ width: '75%', height: 26, borderRadius: 8, background: gris, marginTop: 10 }} />
        <div style={{ width: '55%', height: 13, borderRadius: 6, background: gris, marginTop: 8 }} />
        <div className="mt-4 flex gap-2">
          {[70, 96, 110, 88].map((w, i) => <div key={i} style={{ width: w, height: 34, borderRadius: 999, background: gris, flexShrink: 0 }} />)}
        </div>
      </div>
      <div className="flex animate-pulse flex-col gap-2.5 px-3 pt-4">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} style={{ display: 'flex', height: 86, borderRadius: 14, overflow: 'hidden', background: '#fff', boxShadow: '0 1px 6px rgba(44,44,44,0.09)' }}>
            <div style={{ width: 86, background: gris }} />
            <div style={{ flex: 1, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ width: 70, height: 12, borderRadius: 999, background: gris }} />
              <div style={{ width: '85%', height: 13, borderRadius: 6, background: gris }} />
              <div style={{ width: '40%', height: 11, borderRadius: 6, background: gris }} />
            </div>
          </div>
        ))}
      </div>
      <BottomNavBar activeTab="carte" />
    </main>
  )
}
