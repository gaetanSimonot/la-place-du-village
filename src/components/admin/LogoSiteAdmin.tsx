'use client'
import { useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { urlEcritureConfig } from '@/lib/configClient'
import { uploadViaSignedUrl } from '@/lib/clientUpload'
import { CLE_LOGO, LOGO_DEFAUT, appliquerLogo, useLogoSite } from '@/components/LogoSite'

/**
 * Réglage du logo des barres du haut (/admin/hub-carousel). Clé globale
 * `logo_site` : jamais par territoire, c'est l'identité de l'app.
 * Trois logos fournis d'un toucher, ou une image envoyée depuis l'appareil.
 */
const FOURNIS = [
  { src: '/logo-la-place-v3.png',            nom: 'P + La Place' },
  { src: '/logo-la-place-v2.png',            nom: 'Icône + LA PLACE' },
  { src: '/logo-la-place-sud-cevennes.png',  nom: 'La Place Sud Cévennes' },
]
const MAX_OCTETS = 2 * 1024 * 1024
const TYPES = ['image/png', 'image/webp', 'image/jpeg']

export default function LogoSiteAdmin() {
  const actuel = useLogoSite()
  const [enCours, setEnCours] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const fichier = useRef<HTMLInputElement>(null)

  async function enregistrer(url: string) {
    setEnCours(true)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch(urlEcritureConfig(null), {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body:    JSON.stringify({ key: CLE_LOGO, value: url }),
    }).catch(() => null)
    setEnCours(false)
    if (res?.ok) { appliquerLogo(url); setMsg('Logo enregistré') }
    else setMsg('Échec de l’enregistrement')
    setTimeout(() => setMsg(null), 2500)
  }

  async function envoyer(f: File) {
    if (!TYPES.includes(f.type)) { setMsg('PNG, WebP ou JPEG uniquement'); return }
    if (f.size > MAX_OCTETS) { setMsg('Image trop lourde (2 Mo max)'); return }
    setEnCours(true)
    try {
      // Pas de recompression : elle ferait perdre la transparence du PNG.
      const r = await uploadViaSignedUrl({ file: f, kind: 'site-logo' })
      await enregistrer(r.publicUrl)
    } catch {
      setEnCours(false)
      setMsg('Échec de l’envoi')
    }
  }

  const bouton = (actif: boolean) => ({
    display: 'flex', flexDirection: 'column' as const, alignItems: 'center', gap: 6,
    padding: 8, borderRadius: 10, cursor: enCours ? 'wait' : 'pointer', fontFamily: 'inherit',
    border: `1.5px solid ${actif ? '#2D5A3D' : '#E5DDD2'}`,
    background: actif ? '#F4FAF5' : '#FFFFFF',
  })

  return (
    <div style={{ padding: '14px 16px 0' }}>
      <div style={{ padding: 14, borderRadius: 12, background: '#FFFFFF', border: '1px solid #E5DDD2', boxShadow: '0 1px 4px rgba(44,28,16,0.04)' }}>
        <div style={{ fontSize: 11, color: '#7A6A5A', marginBottom: 10 }}>
          Logo des barres du haut (accueil, Village, bons plans, agenda, ordinateur). Image large, fond transparent de préférence.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 8 }}>
          {FOURNIS.map(l => (
            <button key={l.src} type="button" disabled={enCours} onClick={() => enregistrer(l.src)} style={bouton(actuel === l.src)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} alt="" style={{ height: 32, width: 'auto', maxWidth: '100%', objectFit: 'contain' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#3C2C20' }}>{l.nom}</span>
            </button>
          ))}
          {!FOURNIS.some(l => l.src === actuel) && actuel !== LOGO_DEFAUT && (
            <div style={bouton(true)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={actuel} alt="" style={{ height: 32, width: 'auto', maxWidth: '100%', objectFit: 'contain' }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: '#3C2C20' }}>Logo envoyé</span>
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" disabled={enCours} onClick={() => fichier.current?.click()}
            style={{ padding: '9px 16px', borderRadius: 999, fontSize: 13, fontWeight: 800, fontFamily: 'inherit', border: 'none', background: '#2D5A3D', color: '#FFFFFF', cursor: enCours ? 'wait' : 'pointer' }}>
            {enCours ? 'Envoi…' : 'Envoyer un logo'}
          </button>
          {msg && <span style={{ fontSize: 12, color: '#2D5A3D', fontWeight: 700 }}>{msg}</span>}
          <input ref={fichier} type="file" accept="image/png,image/webp,image/jpeg" hidden
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) envoyer(f) }} />
        </div>
      </div>
    </div>
  )
}
