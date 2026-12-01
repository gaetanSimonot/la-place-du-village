'use client'
import Link from 'next/link'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useFavorites } from '@/hooks/useFavorites'
import ImageVignette from '@/components/ImageVignette'
import TitreVivant, { useTitresVivants } from '@/components/village/TitreVivant'

/**
 * LA VITRINE DE LA PAGE DE NOËL (maquette « B — Les immanquables ») : la
 * sélection en grandes cartes, puis une rangée par catégorie. Les données
 * arrivent toutes préparées du serveur (app/agenda/[territoire]/noel) ;
 * « Les N → » ouvre LA CARTE DE NOËL (mode Noël de la carte, ?noel=1) sur
 * cette catégorie, date « Tout ».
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
  cle: 'marche' | 'fete' | 'atelier' | 'concert'
  titre: string
  sousTitre: string
  fond: string
  n: number
  hrefCarte: string
  cartes: CarteNoel[]
}

const ICONES: Record<RangeeNoel['cle'], ReactNode> = {
  marche: <><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  fete: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" /></>,
  atelier: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><line x1="20" y1="4" x2="8.12" y2="15.88" /><line x1="14.47" y1="14.48" x2="20" y2="20" /><line x1="8.12" y1="8.12" x2="12" y2="12" /></>,
  concert: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
}
const TEINTE: Record<RangeeNoel['cle'], string> = { marche: '#C77A0A', fete: '#C2185B', atelier: '#2471A3', concert: '#C0392B' }

/** Vers la carte : on saute l'accueil de la carte, comme le 📍 des cartouches. */
const versLaCarte = () => { try { sessionStorage.setItem('pdv-vers-evenement', '1') } catch {} }

const Fleche = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />
  </svg>
)

export default function NoelVitrine({ immanquables, rangees }: { immanquables: CarteNoel[]; rangees: RangeeNoel[] }) {
  const { isFav, toggle } = useFavorites()
  /* Les titres vivants, comme sur le Village : toute la page (vitrine,
     « Tout le programme », « Noël par commune »…), pas seulement la vitrine.
     La racine est le <main> du gabarit, trouvé avant l'effet du crochet. */
  const vitrineRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    ;(pageRef as { current: HTMLElement | null }).current = vitrineRef.current?.closest('main') ?? vitrineRef.current
  }, [])
  useTitresVivants(pageRef)
  return (
    <div className="nv" ref={vitrineRef}>
      <style>{CSS}</style>

      {immanquables.length >= 3 && (
        <section aria-labelledby="nv-imm">
          <div className="nv-secH" style={{ paddingTop: 18 }}>
            <div>
              <h2 id="nv-imm" className="nv-h2"><TitreVivant texte="Les immanquables" /></h2>
              <p className="nv-p">Notre sélection de la saison</p>
            </div>
          </div>
          <div className="nv-rail">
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

      {rangees.map(r => (
        <section key={r.cle} aria-labelledby={`nv-${r.cle}`}>
          <div className="nv-secH">
            <div style={{ minWidth: 0 }}>
              <div className="nv-l">
                <span className="nv-ico" style={{ background: r.fond, color: TEINTE[r.cle] }} aria-hidden>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{ICONES[r.cle]}</svg>
                </span>
                <h2 id={`nv-${r.cle}`} className="nv-h2 nv-rg"><TitreVivant texte={r.titre} /></h2>
              </div>
              <p className="nv-p">{r.sousTitre}</p>
            </div>
            <Link href={r.hrefCarte} onClick={versLaCarte} className="nv-tous" aria-label={`${r.titre} : les ${r.n} sur la carte`}>
              Les {r.n} <Fleche />
            </Link>
          </div>
          <div className="nv-rail">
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
      ))}
    </div>
  )
}

const CSS = `
.nv-h2{margin:0;font-family:var(--font-title),'Plus Jakarta Sans',sans-serif;font-weight:500;font-size:18px;line-height:1.2;letter-spacing:-.01em;color:#1A1209}
.nv-p{margin:2px 0 0;font-size:12px;color:#6B5E4E}
.nv-secH{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:26px 16px 10px}
.nv-l{display:flex;align-items:center;gap:8px}
.nv-ico{width:26px;height:26px;flex:none;border-radius:8px;display:flex;align-items:center;justify-content:center}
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
@media (min-width:1024px){
  .nv-rail{flex-wrap:wrap;overflow:visible;scroll-snap-type:none}
}
/* Titre de rangée à côté de « Les N → » : un cran plus petit, pour que
   « Illuminations & fêtes » grossi ne passe pas sur le lien. */
@media (max-width:1023px){
  .nv-rg .lpv-titre{font-size:19px}
}
`
