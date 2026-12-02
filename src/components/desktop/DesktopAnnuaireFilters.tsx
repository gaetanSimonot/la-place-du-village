'use client'

import { useMemo } from 'react'
import { ETAB_TYPE_LIST } from '@/lib/etablissement-types'
import { PRODUIT_CATS } from '@/lib/produit-cats'
import type { EtablissementType, EtablissementCard, ProducerCard } from '@/lib/types'
import { GrosBouton, EntreeMenu } from '@/components/desktop/DesktopMapFilters'

/**
 * FILTRE DE L'ANNUAIRE — version ordinateur, dans la barre d'outils.
 *
 * Le pendant de `DesktopMapFilters` pour les commerces et les producteurs :
 * un gros bouton (« COMMERCES · Tout ») et son menu, avec le nombre derrière
 * chaque entrée.
 *
 * ÉTAT PARTAGÉ avec les pastilles de la feuille du téléphone.
 *
 * LES COMPTEURS se lisent sur la liste AVANT filtrage : la seule qui puisse
 * dire ce qu'il y a derrière une entrée qu'on n'a pas choisie.
 */

export default function DesktopAnnuaireFilters({
  onglet, etablissements, producteurs,
  typeActif, onTypeChange,
  catsActives, onCatsChange,
}: {
  /** 1 = commerces, 0 = producteurs. Les deux n'ont pas les mêmes filtres. */
  onglet: number
  /** Commerces de la zone, TOUS types confondus. */
  etablissements: EtablissementCard[]
  /** Producteurs de la zone, toutes catégories confondues. */
  producteurs: ProducerCard[]
  typeActif: EtablissementType | null
  onTypeChange: (t: EtablissementType | null) => void
  catsActives: string[]
  onCatsChange: (c: string[]) => void
}) {
  const parType = useMemo(() => {
    const m = new Map<string, number>()
    etablissements.forEach(e => { if (e.type) m.set(e.type, (m.get(e.type) ?? 0) + 1) })
    return m
  }, [etablissements])

  /** Un producteur peut relever de plusieurs catégories de produits. */
  const parCategorie = useMemo(() => {
    const m = new Map<string, number>()
    producteurs.forEach(p => {
      new Set(p.produit_categories ?? []).forEach(c => { if (c) m.set(c, (m.get(c) ?? 0) + 1) })
    })
    return m
  }, [producteurs])

  const catActive = catsActives[0] ?? null

  if (onglet === 1) {
    const t = ETAB_TYPE_LIST.find(x => x.id === typeActif)
    return (
      <GrosBouton titre="Commerces" valeur={t?.label ?? 'Tout'} filtre={!!t}>
        {fermer => (
          <>
            <EntreeMenu on={!typeActif} label="Tout" n={etablissements.length} onClick={() => { onTypeChange(null); fermer() }} />
            {ETAB_TYPE_LIST.map(x => (
              <EntreeMenu key={x.id} on={typeActif === x.id} label={x.label} n={parType.get(x.id) ?? 0}
                pastille={<span className="pcv-fltIco" style={{ background: `${x.color}1F`, color: x.color }}>{x.emoji}</span>}
                onClick={() => { onTypeChange(x.id); fermer() }} />
            ))}
          </>
        )}
      </GrosBouton>
    )
  }

  const c = PRODUIT_CATS.find(x => x.id === catActive)
  return (
    <GrosBouton titre="Producteurs" valeur={c?.label ?? 'Tout'} filtre={!!c}>
      {fermer => (
        <>
          <EntreeMenu on={!catActive} label="Tout" n={producteurs.length} onClick={() => { onCatsChange([]); fermer() }} />
          {PRODUIT_CATS.map(x => (
            <EntreeMenu key={x.id} on={catActive === x.id} label={x.label} n={parCategorie.get(x.id) ?? 0}
              // Pas de couleur propre aux catégories de produits : l'emoji suffit.
              pastille={<span className="pcv-fltIco" style={{ background: '#E8F2EB', color: '#2D5A3D' }}>{x.emoji}</span>}
              onClick={() => { onCatsChange([x.id]); fermer() }} />
          ))}
        </>
      )}
    </GrosBouton>
  )
}
