'use client'
import Link from 'next/link'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useFavorites } from '@/hooks/useFavorites'
import ImageVignette from '@/components/ImageVignette'
import TitreVivant, { useTitresVivants } from '@/components/village/TitreVivant'
import { CATEGORIES } from '@/lib/categories'
import type { Categorie } from '@/lib/types'

/**
 * LA VITRINE DES PAGES D'ENTRÉE (maquette de Noël « B — Les immanquables »,
 * reprise depuis le 17/12 par « Que faire à Ganges », « Que faire dans les
 * Cévennes », « Ce week-end ») : la sélection en grandes cartes, puis une
 * rangée par catégorie. Les données arrivent toutes préparées du serveur
 * (lib/vitrineAgenda) ; « Les N → » ouvre la carte sur cette catégorie (à
 * Noël : LA CARTE DE NOËL, ?noel=1). Les rangées de Noël ont un sous-titre et
 * leur fond ; les autres, le titre seul et la couleur de la catégorie.
 *
 * Sur ordinateur (maquette « noel-pc-equilibre ») : le bandeau passe à droite
 * du titre (NoelBandeau, rendu dans le héros du gabarit), les immanquables en
 * grille 3 × 2, chaque rangée sur une ligne de 6 avec ses flèches ‹ ›.
 */

export interface CarteNoel {
  id: string
  titre: string
  href: string
  image: string
  position: string
  commune: string | null
  /** « sam. 5 », « 5–6 déc. », « jusqu’au 3 janv. » */
  date: string
  cat: { label: string; color: string }
}

export interface RangeeNoel {
  cle: Categorie
  titre: string
  /** Noël seulement : les autres pages n'ont que le titre. */
  sousTitre?: string
  /** Fond de la pastille ; par défaut, la couleur de la catégorie, très claire. */
  fond?: string
  n: number
  hrefCarte: string
  cartes: CarteNoel[]
}

const ICONES: Partial<Record<Categorie, ReactNode>> = {
  marche: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  fete: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" /></>,
  atelier: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" /></>,
  concert: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
  theatre: <><path d="M4 4h10v6a5 5 0 0 1-10 0z" /><path d="M7 8h.01M11 8h.01" /><path d="M7.5 11.5a2 2 0 0 0 3 0" /><path d="M14 9h6v5a5 5 0 0 1-8.6 3.5" /><path d="M16 13h.01M19 13h.01" /></>,
  exposition: <><rect x="3" y="4" width="18" height="14" rx="2" /><circle cx="9" cy="9" r="1.6" /><path d="m21 15-5-5-8 8" /><line x1="8" y1="22" x2="16" y2="22" /></>,
  sante_bien_etre: <><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></>,
  sport: <><circle cx="12" cy="12" r="9" /><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18M3 12h18" /></>,
}
/** La teinte de Noël (assortie à son fond), sinon la couleur de la catégorie sur la carte. */
const TEINTE_NOEL: Partial<Record<Categorie, string>> = { marche: '#C77A0A', fete: '#C2185B', atelier: '#2471A3', concert: '#C0392B' }

/** Vers la carte : on saute l'accueil de la carte, comme le 📍 des cartouches. */
const versLaCarte = () => { try { sessionStorage.setItem('pdv-vers-evenement', '1') } catch {} }

const Fleche = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
  </svg>
)

/** Un chiffre du bandeau : « 62 marchés », vers la carte de Noël sur cette catégorie. */
export interface ChiffreNoel { cle: string; n: number; label: string; href: string }

/**
 * Le bandeau : les chiffres de la saison, Partager le guide, Voir la carte.
 * Sous le titre sur téléphone, à sa droite sur ordinateur (héros du gabarit).
 */
export function NoelBandeau({ chiffres, hrefCarte, titre }: {
  chiffres: ChiffreNoel[]
  hrefCarte: string
  /** Le titre de la page, pour le partage. */
  titre: string
}) {
  return (
    <div className="nv-band">
      <style>{CSS_BANDEAU}</style>
      {chiffres.length > 0 && (
        <div className="nv-stats" style={{ gridTemplateColumns: `repeat(${chiffres.length}, 1fr)` }}>
          {chiffres.map(c => (
            <Link key={c.cle} href={c.href} onClick={versLaCarte} aria-label={`${c.n} ${c.label} sur la carte`}>
              <b>{c.n}</b><span>{c.label}</span>
            </Link>
          ))}
        </div>
      )}
      <div className="nv-cta">
        <button type="button" className="nv-w" onClick={() => {
          const url = window.location.href
          if (navigator.share) navigator.share({ title: titre, url }).catch(() => {})
          else navigator.clipboard.writeText(url).catch(() => {})
        }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
          </svg>
          Partager le guide
        </button>
        <Link href={hrefCarte} onClick={versLaCarte} className="nv-g">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" /><line x1="9" y1="3" x2="9" y2="18" /><line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          Voir la carte
        </Link>
      </div>
    </div>
  )
}

/** Les flèches ‹ › d'un rail (ordinateur seulement, `.nv-nav`) : une largeur de rail par clic. */
function Fleches({ rail }: { rail: React.RefObject<HTMLDivElement> }) {
  const defiler = (sens: number) => { const el = rail.current; if (el) el.scrollBy({ left: sens * el.clientWidth, behavior: 'smooth' }) }
  return (
    <>
      <button type="button" className="nv-nav" aria-label="Précédents" onClick={() => defiler(-1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="15 18 9 12 15 6" /></svg>
      </button>
      <button type="button" className="nv-nav" aria-label="Suivants" onClick={() => defiler(1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="9 18 15 12 9 6" /></svg>
      </button>
    </>
  )
}

/** Une rangée thématique : titre, « Les N → », flèches (ordinateur), le rail. */
function Rangee({ r }: { r: RangeeNoel }) {
  const rail = useRef<HTMLDivElement>(null)
  // Avec un sous-titre (Noël), la teinte de Noël sur son fond ; sinon la
  // couleur de la catégorie sur la carte, sur un fond très clair de la même.
  const couleur = CATEGORIES[r.cle]?.color ?? '#6B5E4E'
  const teinte = (r.fond && TEINTE_NOEL[r.cle]) || couleur
  const fond = r.fond ?? `${couleur}1F`
  return (
    <section aria-labelledby={`nv-${r.cle}`} className="nv-sec">
      <div className={`nv-secH${r.sousTitre ? '' : ' nv-secHc'}`}>
        <div style={{ minWidth: 0 }}>
          <div className="nv-l">
            <span className="nv-ico" style={{ background: fond, color: teinte }} aria-hidden>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICONES[r.cle] ?? <circle cx="12" cy="12" r="4" />}</svg>
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 id={`nv-${r.cle}`} className="nv-h2 nv-rg"><TitreVivant texte={r.titre} /></h2>
              {r.sousTitre && <p className="nv-p nv-pPc">{r.sousTitre}</p>}
            </div>
          </div>
          {r.sousTitre && <p className="nv-p nv-pTel">{r.sousTitre}</p>}
        </div>
        <div className="nv-shR">
          <Link href={r.hrefCarte} onClick={versLaCarte} className="nv-tous" aria-label={`${r.titre} : les ${r.n} sur la carte`}>
            <span className="nv-voir">Voir les</span><span className="nv-les">Les</span> {r.n} <Fleche />
          </Link>
          <Fleches rail={rail} />
        </div>
      </div>
      <div className="nv-rail nv-railRg" ref={rail}>
        {r.cartes.map(e => (
          <Link key={e.id} href={e.href} className="nv-sm">
            <span className="nv-im">
              <ImageVignette src={e.image} alt="" loading="lazy" style={{ objectPosition: e.position }} />
              <span className="nv-d">{e.date}</span>
            </span>
            <b>{e.titre}</b>
            {e.commune && <span className="nv-v">{e.commune}</span>}
          </Link>
        ))}
      </div>
    </section>
  )
}

export default function NoelVitrine({ immanquables, rangees, accroche = 'Notre sélection de la saison' }: {
  immanquables: CarteNoel[]
  rangees: RangeeNoel[]
  /** La ligne sous « Les immanquables ». */
  accroche?: string
}) {
  const { isFav, toggle } = useFavorites()
  /* Les titres vivants, comme sur le Village : toute la page (vitrine,
     « Tout le programme », « Noël par commune »…), pas seulement la vitrine,
     et aussi sur ordinateur. La racine est le <main> du gabarit, trouvé avant
     l'effet du crochet. */
  const vitrineRef = useRef<HTMLDivElement>(null)
  const railImm = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    ;(pageRef as { current: HTMLElement | null }).current = vitrineRef.current?.closest('main') ?? vitrineRef.current
  }, [])
  useTitresVivants(pageRef, { ordinateur: true })
  return (
    <div className="nv" ref={vitrineRef}>
      <style>{CSS}</style>

      {immanquables.length >= 3 && (
        <section aria-labelledby="nv-imm" className="nv-sec">
          <div className="nv-secH nv-secH1">
            <div>
              <h2 id="nv-imm" className="nv-h2"><TitreVivant texte="Les immanquables" /></h2>
              <p className="nv-p">{accroche}</p>
            </div>
            {/* Ordinateur : une ligne de 3, les flèches font défiler le reste. */}
            {immanquables.length > 3 && (
              <div className="nv-shR">
                <Fleches rail={railImm} />
              </div>
            )}
          </div>
          <div className="nv-rail nv-imm" ref={railImm}>
            {immanquables.map(e => (
              <Link key={e.id} href={e.href} className="nv-big">
                <ImageVignette src={e.image} alt="" loading="lazy" style={{ objectPosition: e.position }} />
                <button
                  type="button"
                  className="nv-hrt"
                  aria-label={isFav(e.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  aria-pressed={isFav(e.id)}
                  onClick={ev => { ev.preventDefault(); ev.stopPropagation(); toggle(e.id) }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill={isFav(e.id) ? '#EC407A' : 'none'} stroke={isFav(e.id) ? '#EC407A' : 'currentColor'} strokeWidth="2" aria-hidden>
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                  </svg>
                </button>
                <span className="nv-in">
                  <span className="nv-tag" style={{ background: e.cat.color }}>{e.cat.label}</span>
                  <b>{e.titre}</b>
                  <span className="nv-m">{[e.commune, e.date].filter(Boolean).join(' · ')}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {rangees.map(r => <Rangee key={r.cle} r={r} />)}
    </div>
  )
}

const CSS_BANDEAU = `
.nv-band{margin:14px 12px 0;border-radius:20px;background:linear-gradient(180deg,#24492F,#1B3826);color:#fff;padding:12px}
.nv-stats{display:grid;gap:6px;margin-bottom:10px}
.nv-stats a{display:block;min-width:0;border-radius:12px;background:rgba(255,255,255,.12);padding:8px 10px;color:#fff;text-decoration:none}
.nv-stats b{display:block;font-family:var(--font-title),'Plus Jakarta Sans',sans-serif;font-size:20px;font-weight:600;line-height:1}
.nv-stats span{display:block;margin-top:3px;font-size:11px;font-weight:600;color:rgba(255,255,255,.82);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nv-cta{display:flex;gap:8px}
.nv-cta>*{flex:1;display:flex;align-items:center;justify-content:center;gap:7px;height:42px;border-radius:12px;font-size:13.5px;font-weight:800;cursor:pointer;text-decoration:none;font-family:inherit;white-space:nowrap}
.nv-w{background:#fff;color:#2D5A3D;border:0}
.nv-g{background:rgba(255,255,255,.14);color:#fff;border:1px solid rgba(255,255,255,.28)}
@media (min-width:1024px){
  .nv-band{margin:0;border-radius:22px;background:#1F4A30;padding:14px;box-shadow:0 14px 36px rgba(31,74,48,.22)}
  .nv-stats{gap:10px;margin-bottom:10px}
  .nv-stats a{border-radius:14px;background:rgba(255,255,255,.1);padding:16px 18px;transition:background .15s}
  .nv-stats a:hover{background:rgba(255,255,255,.16)}
  .nv-stats b{font-size:34px;font-weight:500}
  .nv-stats span{margin-top:6px;font-size:13px;color:rgba(255,255,255,.85)}
  .nv-cta{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .nv-cta>*{height:48px;font-size:14.5px;gap:8px}
  .nv-g{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.3)}
}
`

const CSS = `
.nv-h2{margin:0;font-family:var(--font-title),'Plus Jakarta Sans',sans-serif;font-weight:500;font-size:18px;line-height:1.2;letter-spacing:-.01em;color:#1A1209}
.nv-p{margin:2px 0 0;font-size:12px;color:#6B5E4E}
.nv-pPc,.nv-voir,.nv-nav{display:none}
.nv-secH{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:26px 16px 10px}
.nv-secH1{padding-top:18px}
.nv-secHc{align-items:center}
.nv-l{display:flex;align-items:center;gap:8px}
.nv-ico{width:26px;height:26px;flex:none;border-radius:8px;display:flex;align-items:center;justify-content:center}
.nv-shR{flex:none;display:flex;align-items:center;gap:8px}
.nv-tous{flex:none;display:flex;align-items:center;gap:4px;font-size:12.5px;font-weight:700;color:#C84B2F;text-decoration:none;white-space:nowrap}
.nv-rail{display:flex;gap:10px;overflow-x:auto;padding:0 16px 4px;scroll-snap-type:x mandatory;scroll-padding-inline:16px;scrollbar-width:none}
.nv-rail::-webkit-scrollbar{display:none}
.nv-big{position:relative;flex:none;width:250px;height:300px;border-radius:20px;overflow:hidden;scroll-snap-align:start;box-shadow:0 8px 24px rgba(44,28,16,.18);color:#fff;text-decoration:none;background:#2a2118}
.nv-big img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.nv-big::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 35%,rgba(16,10,4,.85) 100%)}
.nv-in{position:absolute;left:14px;right:14px;bottom:14px;z-index:1;display:block}
.nv-tag{display:inline-block;font-size:9.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#fff;border-radius:999px;padding:2px 7px}
.nv-big b{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin-top:7px;font-family:var(--font-title),'Plus Jakarta Sans',sans-serif;font-size:18px;font-weight:600;line-height:1.2}
.nv-m{display:block;margin-top:5px;font-size:12px;opacity:.9}
.nv-hrt{position:absolute;top:10px;right:10px;z-index:2;width:32px;height:32px;border-radius:50%;border:0;padding:0;cursor:pointer;background:rgba(255,255,255,.92);color:#6B5E4E;display:flex;align-items:center;justify-content:center}
.nv-sm{flex:none;width:150px;scroll-snap-align:start;color:#1A1209;text-decoration:none}
.nv-im{position:relative;display:block;height:110px;border-radius:14px;overflow:hidden;background:#F0ECE6}
.nv-im img{width:100%;height:100%;object-fit:cover;display:block}
.nv-d{position:absolute;left:7px;top:7px;border-radius:8px;background:#fff;padding:3px 7px;font-size:10.5px;font-weight:800;color:#1A1209;box-shadow:0 1px 4px rgba(0,0,0,.15)}
.nv-sm b{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:7px;font-size:13px;font-weight:700;line-height:1.3}
.nv-v{display:block;margin-top:2px;font-size:11px;color:#6B5E4E;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Titre de rangée à côté de « Les N → » : un cran plus petit, pour que
   « Illuminations & fêtes » grossi ne passe pas sur le lien. */
@media (max-width:1023px){
  .nv-rg .lpv-titre{font-size:19px}
}
/* ── Ordinateur : maquette « noel-pc-equilibre » ── */
@media (min-width:1024px){
  .nv-sec{margin-top:52px}
  .nv-secH,.nv-secH1{align-items:flex-end;gap:20px;padding:0 0 16px}
  .nv-secHc{align-items:center}
  .nv-h2{line-height:1.15;padding:2px 0}
  .nv-p{margin-top:4px;font-size:13.5px}
  .nv-pPc{display:block}.nv-pTel{display:none}
  .nv-l{gap:12px}
  .nv-ico{width:40px;height:40px;border-radius:12px}
  .nv-ico svg{width:18px;height:18px}
  .nv-tous{font-size:13.5px;gap:5px;margin-right:6px}
  .nv-voir{display:inline}.nv-les{display:none}
  .nv-nav{width:36px;height:36px;border-radius:50%;border:1px solid #E8E0D4;background:#fff;color:#1A1209;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
  .nv-nav:hover{border-color:#2D5A3D;color:#2D5A3D}
  .nv-rail{padding:0}
  /* Immanquables : grille 3 × 2. */
  .nv-imm{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 2*16px)/3);gap:16px;scroll-behavior:smooth}
  .nv-big{width:auto;height:280px;box-shadow:0 8px 24px rgba(44,28,16,.14)}
  .nv-big img{transition:transform .3s}
  .nv-big:hover img{transform:scale(1.03)}
  .nv-big::after{background:linear-gradient(180deg,rgba(16,10,4,0) 30%,rgba(16,10,4,.55) 58%,rgba(16,10,4,.92) 100%)}
  .nv-in{left:18px;right:18px;bottom:16px}
  .nv-tag{font-size:10px;padding:3px 8px}
  .nv-big b{margin-top:8px;font-size:20px}
  .nv-m{margin-top:6px;font-size:13px;opacity:.92}
  .nv-hrt{top:12px;right:12px;width:34px;height:34px}
  /* Rangées : une seule ligne de 6, défilement par les flèches. */
  .nv-railRg{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 5*16px)/6);gap:16px;scroll-behavior:smooth}
  .nv-sm{width:auto}
  .nv-im{height:auto;aspect-ratio:4/3}
  .nv-im img{transition:transform .3s}
  .nv-sm:hover .nv-im img{transform:scale(1.04)}
  .nv-d{left:8px;top:8px;padding:3px 8px;font-size:11px}
  .nv-sm b{margin-top:9px;font-size:14px}
  .nv-v{margin-top:3px;font-size:12px}
}
`
