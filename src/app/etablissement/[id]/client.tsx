'use client'
import { useState, useEffect, useRef } from 'react'
import { lienEvenement } from '@/lib/lienEvenement'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { signalerFavori } from '@/hooks/useFavori'
import { useAuth } from '@/hooks/useAuth'
import { useAuthModal } from '@/contexts/AuthModalContext'
import { useAdminSession } from '@/hooks/useAdminSession'
import { ETAB_TYPES, descriptionsFiche } from '@/lib/etablissement-types'
import { CATEGORIES } from '@/lib/categories'
import EtabEditDrawer from '@/components/EtabEditDrawer'
import EtabProductsSection from '@/components/EtabProductsSection'
import ImageLightbox from '@/components/ImageLightbox'
import { useTirerPourAgrandir } from '@/hooks/useTirerPourAgrandir'
import AlAfficheEtab from '@/components/cinema/AlAfficheEtab'
import type { Etablissement } from '@/lib/types'
import { can, toUserContext } from '@/lib/capabilities'
import { QuotaReachedModal } from '@/components/HubModals'
import PromotionsManager, { PromotionForm } from '@/components/PromotionsManager'
import EtabPostForm from '@/components/EtabPostForm'
import ClientPortal from '@/components/ClientPortal'
import EmbedPicker, { type EmbedItem } from '@/components/EmbedPicker'
import FeatureButton from '@/components/FeatureButton'
import SubscriptionModal from '@/components/SubscriptionModal'
import BottomNavBar from '@/components/BottomNavBar'
import { useSmartBack } from '@/hooks/useSmartBack'
import TexteRiche from '@/components/TexteRiche'

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
const DAY_KEYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

interface Comment {
  id: string; user_id: string; content: string; parent_id: string | null; created_at: string
  profile: { user_id: string; display_name: string | null; avatar_url: string | null } | null
}

interface EtabEvent {
  id: string; titre: string; date_debut: string | null; heure: string | null
  image_url: string | null; categorie: string
}
interface EtabPost {
  id: string; type: string; titre: string | null; contenu: string
  image_url: string | null; image_position: string; created_at: string
}

function timeAgo(d: string) {
  const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000)
  if (m < 1) return 'à l\'instant'; if (m < 60) return `${m} min`
  const h = Math.floor(m / 60); if (h < 24) return `${h}h`; return `${Math.floor(h / 24)}j`
}

/** Libellé lisible selon le service (affiché à la place de l'URL brute). */
function linkLabel(url: string): string {
  let host = ''
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { return 'Ouvrir le lien' }
  if (host.includes('chat.whatsapp.com')) return 'Rejoindre le groupe WhatsApp'
  if (host === 'wa.me' || host.includes('whatsapp'))    return 'Écrire sur WhatsApp'
  if (host.includes('signal.group'))                    return 'Rejoindre le groupe Signal'
  if (host.includes('signal.'))                         return 'Contacter sur Signal'
  if (host === 't.me' || host.includes('telegram'))     return 'Rejoindre sur Telegram'
  if (host.includes('facebook') || host.startsWith('fb.')) return 'Voir sur Facebook'
  if (host.includes('instagram'))                       return 'Voir sur Instagram'
  if (host.includes('youtu'))                           return 'Voir la vidéo'
  if (host.includes('google') && url.includes('map'))   return 'Voir sur la carte'
  return host   // sinon : le domaine, propre (ex. exemple.com)
}

/** Transforme les URLs d'un texte en boutons-liens cliquables (libellé lisible). */
function linkify(text: string): React.ReactNode {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    /^https?:\/\//.test(part)
      ? (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#E8F2EB', color: '#2D5A3D', fontWeight: 700, fontSize: 12.5, padding: '3px 9px', borderRadius: 8, textDecoration: 'none', verticalAlign: 'middle', overflowWrap: 'anywhere' }}>
          {linkLabel(part)}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M7 17 17 7" /><path d="M8 7h9v9" /></svg>
        </a>
      )
      : part,
  )
}
function Avatar({ name, url, size = 32 }: { name: string; url?: string | null; size?: number }) {
  if (url) return <img src={url} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
  return <div style={{ width: size, height: size, borderRadius: '50%', backgroundColor: '#2D5A3D', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size * 0.38, flexShrink: 0 }}>{(name || '?')[0].toUpperCase()}</div>
}

function AddTile({ emoji, color, title, desc, onClick }: { emoji: string; color: string; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8,
      width: '100%', minHeight: 110, padding: '14px', borderRadius: 16,
      border: `1px solid ${color}33`, backgroundColor: color + '0F',
      cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body), sans-serif',
    }}>
      <div style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, boxShadow: '0 1px 3px rgba(44,28,16,0.08)' }}>{emoji}</div>
      <div style={{ marginTop: 'auto' }}>
        <p style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: '#1A1209' }}>{title}</p>
        <p style={{ margin: '2px 0 0', fontSize: 11, color: '#8A7A6A', lineHeight: 1.3 }}>{desc}</p>
      </div>
    </button>
  )
}

/**
 * `initial` : la fiche lue par le serveur (page.tsx, accès direct). Le
 * premier rendu est la fiche complète — le HTML que lisent les moteurs.
 * Ouverte par-dessus l'app (route interceptée), elle n'en a pas et se charge
 * comme avant.
 */
export default function EtablissementPageClient({ id, onBack, initial }: { id: string; onBack?: () => void; initial?: Etablissement }) {
  const { user, profile } = useAuth()
  const { openAuthModal } = useAuthModal()
  const isAdmin = useAdminSession()
  const goBack = useSmartBack('/')
  const router = useRouter()
  const [etab, setEtab]             = useState<Etablissement | null>(initial ?? null)
  const [etabPromos, setEtabPromos] = useState<Array<{ id: string; title: string; description: string | null; image_url: string | null; conditions: string | null; valid_until: string | null }>>([])
  const [etabEvents, setEtabEvents] = useState<EtabEvent[]>([])
  const [etabPosts, setEtabPosts]   = useState<EtabPost[]>([])
  // Menu "+ Ajouter" (propriétaire) et formulaires qu'il ouvre
  const [addMenuOpen, setAddMenuOpen]   = useState(false)
  const [linkPickerOpen, setLinkPickerOpen] = useState(false)
  const [promoFormOpen, setPromoFormOpen] = useState(false)
  const [postFormType, setPostFormType] = useState<'actu' | 'autre' | null>(null)
  const [editingPost, setEditingPost]   = useState<EtabPost | null>(null)
  // Aperçu "mode public" : masque les affordances d'édition pour voir la fiche
  // telle que la voient les visiteurs.
  const [publicPreview, setPublicPreview] = useState(false)
  const [loading, setLoading]       = useState(!initial)
  const [photoIdx, setPhotoIdx]     = useState(0)
  // Ordinateur : « À propos » replié tant qu'on ne demande pas la suite.
  const [aproposOuvert, setAproposOuvert] = useState(false)
  /** Loupe sur la photo regardée — le carrousel garde le balayage. */
  const [zoomOuvert, setZoomOuvert] = useState(false)
  // Même loupe en tirant la fiche vers le bas quand elle est tout en haut.
  const heroRef = useRef<HTMLDivElement | null>(null)
  useTirerPourAgrandir(heroRef, () => setZoomOuvert(true), !loading && (etab?.photos?.length ?? 0) > 0 && !zoomOuvert)
  /**
   * Comment chaque photo occupe le cadre. Rempli au chargement de l'image,
   * parce qu'on ne connaît ses proportions qu'à ce moment-là.
   */
  const [ajustPhoto, setAjustPhoto] = useState<Record<number, 'cover' | 'contain'>>({})
  const [isFav, setIsFav]           = useState(false)
  const [isFollowing, setIsFollowing] = useState(false)
  const [comments, setComments]     = useState<Comment[]>([])
  const [commentText, setCommentText] = useState('')
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editCommentText, setEditCommentText] = useState('')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [claimOpen, setClaimOpen]   = useState(false)
  const [quotaModalOpen, setQuotaModalOpen] = useState(false)
  const [editing, setEditing]       = useState(false)
  const [manageLoading, setManageLoading] = useState(false)
  const commentsRef      = useRef<HTMLDivElement>(null)
  const photosScrollerRef = useRef<HTMLDivElement | null>(null)

  const handleRelease = async () => {
    if (!confirm('Êtes-vous sûr de ne plus vouloir gérer cette fiche ? Vous perdrez l\'accès à son édition.')) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const res = await fetch(`/api/etablissements/${id}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    })
    if (res.ok) {
      toast.success('Fiche libérée')
      setEtab(prev => prev ? { ...prev, user_id: null, plan: 'basic', is_featured: false } : prev)
    } else {
      const d = await res.json().catch(() => ({}))
      toast.error(d.error ?? 'Erreur')
    }
  }

  const refreshEtab = async () => {
    const r = await fetch(`/api/etablissements/${id}`)
    const d = await r.json()
    if (d.etablissement) setEtab(d.etablissement)
  }

  const deletePost = async (postId: string) => {
    if (!confirm('Supprimer cette actu ?')) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const r = await fetch(`/api/etablissement-posts/${postId}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` },
    })
    if (r.ok) { setEtabPosts(prev => prev.filter(p => p.id !== postId)); toast.success('Actu supprimée') }
    else toast.error('Erreur')
  }

  // Routing 3-voies pour "Revendiquer cette fiche" :
  // - pas connecté → modal auth
  // - connecté + plan Pro/Max ou admin → claim direct (envoie commerce_request)
  // - connecté basic → modal d'abonnement Stripe
  const handleClaimClick = async () => {
    if (!user) {
      openAuthModal(`/etablissement/${id}`)
      return
    }
    const ctx = toUserContext(profile, isAdmin)
    if (!can(ctx, 'claim_etablissement')) {
      setClaimOpen(true)
      return
    }
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const res = await fetch(`/api/etablissements/${id}/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({}),
    })
    if (res.ok) {
      const data = await res.json().catch(() => ({}))
      if (data.autoApproved) {
        toast.success('Vous gérez cette fiche')
        await refreshEtab()
      } else {
        toast.success('Demande envoyée')
      }
    } else {
      const d = await res.json().catch(() => ({}))
      if (d.quotaReached) {
        setQuotaModalOpen(true)
      } else {
        toast.error(d.error ?? 'Erreur lors de la demande')
      }
    }
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('subscribed') === '1') {
      toast.success('Abonnement activé — vous gérez cette fiche')
      window.history.replaceState({}, '', window.location.pathname)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetch(`/api/etablissements/${id}`).then(r => r.json())
      .then(d => { setEtab(d.etablissement); setLoading(false) })
      .catch(() => setLoading(false))
  }, [id])

  // Promotions actives de cette fiche (visibles par tous les visiteurs)
  const refetchPromos = () => fetch(`/api/promotions?etab=${id}`)
    .then(r => r.json()).then(d => setEtabPromos(d.promotions ?? [])).catch(() => {})
  useEffect(() => { refetchPromos() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Événements à venir rattachés à cette fiche (publiés). Date locale pour
  // inclure aujourd'hui (cf. règle TZ : getFullYear/Month/Date côté client OK).
  const refetchEvents = () => {
    const now = new Date()
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    return supabase.from('evenements')
      .select('id, titre, date_debut, heure, image_url, categorie')
      .eq('etablissement_id', id).eq('statut', 'publie').gte('date_debut', todayStr)
      .order('date_debut', { ascending: true }).limit(20)
      .then(({ data }) => setEtabEvents((data as EtabEvent[]) ?? []))
  }
  useEffect(() => { refetchEvents() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lier / délier un événement existant à la fiche (propriétaire).
  const handleLinkEvent = async (item: EmbedItem) => {
    setLinkPickerOpen(false)
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const r = await fetch(`/api/etablissements/${id}/link-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ eventId: item.id }),
    })
    if (r.ok) { toast.success('Événement lié à votre fiche'); refetchEvents() }
    else { const d = await r.json().catch(() => ({})); toast.error(d.error ?? 'Erreur') }
  }
  const handleUnlinkEvent = async (eventId: string) => {
    if (!confirm('Détacher cet événement de votre fiche ?')) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    const r = await fetch(`/api/etablissements/${id}/link-event?eventId=${eventId}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${session.access_token}` },
    })
    if (r.ok) { setEtabEvents(prev => prev.filter(e => e.id !== eventId)); toast.success('Détaché') }
    else toast.error('Erreur')
  }

  // Actus / publications de la fiche
  const refetchPosts = () => fetch(`/api/etablissement-posts?etab=${id}`)
    .then(r => r.json()).then(d => setEtabPosts(d.posts ?? [])).catch(() => {})
  useEffect(() => { refetchPosts() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetch(`/api/etablissements/${id}/comments`)
      .then(r => r.json()).then(d => setComments(d.comments ?? []))
  }, [id])

  useEffect(() => {
    const ch = supabase.channel(`etab-comments-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'etablissement_comments', filter: `etablissement_id=eq.${id}` },
        async ({ new: c }) => {
          const row = c as { id: string; user_id: string; content: string; parent_id: string | null; created_at: string }
          const { data: prof } = await supabase.from('profiles').select('user_id, display_name, avatar_url').eq('user_id', row.user_id).maybeSingle()
          setComments(prev => prev.some(x => x.id === row.id) ? prev : [...prev, { ...row, profile: prof ?? null }])
        })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'etablissement_comments', filter: `etablissement_id=eq.${id}` },
        ({ old: c }) => setComments(prev => prev.filter(x => x.id !== (c as { id: string }).id)))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [id])

  useEffect(() => {
    if (!user) { setIsFav(false); setIsFollowing(false); return }
    supabase.auth.getSession().then(({ data: { session } }) => {
      const token = session?.access_token; if (!token) return
      Promise.all([
        fetch(`/api/etablissements/${id}/favorite`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
        fetch(`/api/etablissements/${id}/follow`,   { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      ]).then(([fav, fol]) => { setIsFav(!!fav.favorited); setIsFollowing(!!fol.following) })
    })
  }, [user?.id, id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleFav() {
    if (!user) { openAuthModal(); return }
    const next = !isFav; setIsFav(next); toast.success(next ? 'Ajouté aux favoris' : 'Retiré des favoris')
    const { data: { session } } = await supabase.auth.getSession(); const token = session?.access_token; if (!token) { setIsFav(!next); return }
    const res = await fetch(`/api/etablissements/${id}/favorite`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) setIsFav(!next)
    // L'écran des favoris se recharge en l'entendant, les autres cœurs de
    // cette fiche s'alignent, et celui de la barre du bas bat.
    else signalerFavori('etab', id, next)
  }
  async function toggleFollow() {
    if (!user) { openAuthModal(); return }
    const next = !isFollowing; setIsFollowing(next); toast.success(next ? 'Vous suivez cette fiche' : 'Abonnement retiré')
    const { data: { session } } = await supabase.auth.getSession(); const token = session?.access_token; if (!token) { setIsFollowing(!next); return }
    const res = await fetch(`/api/etablissements/${id}/follow`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) setIsFollowing(!next)
  }
  function share() {
    const url = window.location.href
    if (navigator.share) navigator.share({ title: etab?.nom ?? '', url }).catch(() => {})
    else { navigator.clipboard.writeText(url).catch(() => {}); toast.success('Lien copié') }
  }
  function scrollToComments() {
    if (!commentsRef.current) return
    let parent: HTMLElement | null = commentsRef.current.parentElement
    while (parent) {
      const ov = window.getComputedStyle(parent).overflowY
      if (ov === 'auto' || ov === 'scroll') { parent.scrollTo({ top: commentsRef.current.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop - 12, behavior: 'smooth' }); return }
      parent = parent.parentElement
    }
    commentsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  async function sendComment() {
    if (!user) { openAuthModal(); return }
    if (!commentText.trim()) return
    const text = commentText.trim(); setCommentText('')
    const tempId = `temp-${Date.now()}`
    setComments(prev => [...prev, { id: tempId, user_id: user.id, content: text, parent_id: null, created_at: new Date().toISOString(), profile: profile ? { user_id: user.id, display_name: profile.display_name, avatar_url: profile.avatar_url } : null }])
    const { data: { session } } = await supabase.auth.getSession(); const token = session?.access_token; if (!token) return
    const res = await fetch(`/api/etablissements/${id}/comments`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text }) })
    if (res.ok) { const d = await res.json(); setComments(prev => prev.map(c => c.id === tempId ? d.comment : c)) }
    else setComments(prev => prev.filter(c => c.id !== tempId))
  }
  async function deleteComment(commentId: string) {
    const { data: { session } } = await supabase.auth.getSession(); const token = session?.access_token; if (!token) return
    const res = await fetch(`/api/etablissements/${id}/comments/${commentId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
    if (res.ok) setComments(prev => prev.filter(c => c.id !== commentId))
  }
  async function saveEditComment(commentId: string) {
    if (!editCommentText.trim()) return
    const { data: { session } } = await supabase.auth.getSession(); const token = session?.access_token; if (!token) return
    const res = await fetch(`/api/etablissements/${id}/comments/${commentId}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: editCommentText.trim() }) })
    if (res.ok) { const d = await res.json(); setComments(prev => prev.map(c => c.id === commentId ? { ...c, content: d.content } : c)); setEditingCommentId(null) }
  }

  async function openManage() {
    setManageLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) return
      const res = await fetch('/api/stripe/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ etabId: id }),
      })
      const data = await res.json()
      if (data.url) window.location.href = data.url
      else toast.error(data.error ?? 'Erreur portail')
    } catch { toast.error('Erreur de connexion') }
    setManageLoading(false)
  }

  if (loading) return <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F0E8' }}><div style={{ width: 32, height: 32, borderRadius: '50%', border: '4px solid #E0D8CE', borderTopColor: '#2D5A3D', animation: 'spin 0.7s linear infinite' }} /></div>
  if (!etab) return <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F0E8' }}><p style={{ color: '#8A8A8A', fontFamily: 'var(--font-body), sans-serif' }}>Établissement introuvable</p></div>

  const typeInfo = ETAB_TYPES[etab.type]
  const photos = etab.photos ?? []
  // Photo agrandissable, comme sur la fiche événement : on garde le
  // carrousel pour passer d'une photo à l'autre, et un tap ouvre la loupe
  // sur celle qu'on regarde.
  const isOwner = !!user && etab.user_id === user.id
  const canEdit = isAdmin || isOwner
  // En aperçu public, on masque toutes les affordances d'édition (l'œil et la
  // bannière restent pour pouvoir en sortir).
  const ownerUI = isOwner && !publicPreview
  const editUI  = canEdit && !publicPreview
  const adminUI = isAdmin && !publicPreview
  const horaires = etab.horaires ? DAY_KEYS.map((k, i) => ({ day: DAYS[i], val: (etab.horaires as Record<string, string>)[k] ?? null })) : []
  const mapsUrl = etab.lat && etab.lng ? `https://www.google.com/maps/dir/?api=1&destination=${etab.lat},${etab.lng}` : etab.adresse ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(etab.adresse)}` : null
  const commentCount = comments.length

  const BTN: React.CSSProperties = { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '12px 4px', border: 'none', backgroundColor: 'transparent', cursor: 'pointer', WebkitTapHighlightColor: 'transparent', minWidth: 0 }
  const LBL: React.CSSProperties = { fontSize: 10, fontWeight: 600, fontFamily: 'var(--font-body), sans-serif', lineHeight: 1 }
  // V3 — card unifiée
  const CARD: React.CSSProperties = { backgroundColor: '#fff', borderRadius: 16, padding: '16px 18px', border: '1px solid #F0EAE0', boxShadow: '0 1px 4px rgba(44,28,16,0.04)' }

  return (
    <div className="pcv-fiche pcv-ficheEt" style={{ minHeight: '100dvh', backgroundColor: '#FDFAF5', fontFamily: 'var(--font-body), sans-serif' }}>

      {/* Bannière aperçu public — masque l'édition, bouton pour en sortir */}
      {publicPreview && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
          backgroundColor: '#2D5A3D', color: '#fff', padding: '8px 14px',
          fontSize: 12.5, fontWeight: 700,
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            Aperçu public
          </span>
          <button onClick={() => setPublicPreview(false)} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', borderRadius: 8, padding: '4px 10px', fontSize: 11.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body), sans-serif' }}>
            Quitter
          </button>
        </div>
      )}

      {/* Ordinateur : la colonne de gauche (galerie + vignettes). Sur
          téléphone, l'enveloppe n'existe pas (display: contents). */}
      <div className="pcv-etGauche">
      {/* Photo / Carousel swipable */}
      <div ref={heroRef} className="pcv-etHero" style={{ position: 'relative', height: 290, backgroundColor: typeInfo.bg, overflow: 'hidden' }}>
        {/* Floating top actions */}
        <div style={{ position: 'absolute', top: 48, left: 0, right: 0, padding: '0 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 6 }}>
          <button onClick={() => onBack ? onBack() : goBack()} aria-label="Retour" style={{
            width: 38, height: 38, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#1A1209', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
            </svg>
          </button>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {adminUI && <FeatureButton contentType="etablissement" contentId={etab.id} ownerUserId={etab.user_id ?? null} />}
            {isOwner && (
              <button onClick={() => setPublicPreview(p => !p)} aria-label={publicPreview ? 'Quitter l’aperçu public' : 'Voir en mode public'} style={{
                width: 38, height: 38, borderRadius: '50%',
                backgroundColor: publicPreview ? '#2D5A3D' : 'rgba(255,255,255,0.92)',
                backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: publicPreview ? '#fff' : '#1A1209', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
              }}>
                {publicPreview ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            )}
            {editUI && (
              <button onClick={() => setEditing(true)} aria-label="Éditer" style={{
                width: 38, height: 38, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.92)',
                backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#1A1209', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
              }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9"/>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/>
                </svg>
              </button>
            )}
            <button onClick={share} aria-label="Partager" style={{
              width: 38, height: 38, borderRadius: '50%', backgroundColor: 'rgba(255,255,255,0.92)',
              backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#1A1209', boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                <polyline points="16 6 12 2 8 6"/>
                <line x1="12" y1="2" x2="12" y2="15"/>
              </svg>
            </button>
          </div>
        </div>
        {photos.length > 0 ? (
          <div
            ref={photosScrollerRef}
            onScroll={() => {
              const el = photosScrollerRef.current
              if (!el || el.clientWidth === 0) return
              const idx = Math.round(el.scrollLeft / el.clientWidth)
              if (idx !== photoIdx) setPhotoIdx(idx)
            }}
            style={{
              display: 'flex', width: '100%', height: '100%',
              overflowX: 'auto', overflowY: 'hidden',
              scrollSnapType: 'x mandatory',
              WebkitOverflowScrolling: 'touch',
              scrollbarWidth: 'none',
              touchAction: 'pan-x',
            }}
            className="pdv-hscroll"
          >
            {photos.map((url, i) => (
              <div
                key={i}
                onClick={() => setZoomOuvert(true)}
                style={{
                  position: 'relative', flex: '0 0 100%', width: '100%', height: '100%',
                  overflow: 'hidden', scrollSnapAlign: 'start', cursor: 'zoom-in',
                }}
              >
                {/* Fond flou tiré de la photo elle-même : le cadre reste plein
                    sans qu'on ait à couper les bords d'une image panoramique. */}
                {ajustPhoto[i] === 'contain' && (
                  <img
                    src={url}
                    alt=""
                    aria-hidden
                    draggable={false}
                    style={{
                      position: 'absolute', inset: 0, width: '100%', height: '100%',
                      objectFit: 'cover', filter: 'blur(22px) brightness(.65)',
                      transform: 'scale(1.15)', userSelect: 'none',
                    }}
                  />
                )}
                <img
                  src={url}
                  alt=""
                  draggable={false}
                  onLoad={e => {
                    // Une photo nettement plus large que le cadre perdrait la
                    // moitié de sa scène en « cover ». Au-delà d'un quart
                    // d'écart, on la montre en entier plutôt que centrée sur
                    // rien.
                    const img = e.currentTarget
                    if (!img.naturalHeight) return
                    const cadre = (img.parentElement?.clientWidth || 1) / (img.parentElement?.clientHeight || 1)
                    const ajust = img.naturalWidth / img.naturalHeight > cadre * 1.25 ? 'contain' : 'cover'
                    setAjustPhoto(prev => prev[i] === ajust ? prev : { ...prev, [i]: ajust })
                  }}
                  style={{
                    position: 'relative', width: '100%', height: '100%',
                    objectFit: ajustPhoto[i] ?? 'cover', userSelect: 'none',
                  }}
                />
              </div>
            ))}
          </div>
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 72 }}>{typeInfo.emoji}</div>
        )}
        <div style={{ position: 'absolute', inset: 'auto 0 0 0', height: 120, background: 'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.35) 100%)', pointerEvents: 'none' }} />
        {/* Type chip + featured chip — bottom-left, remontés au-dessus de la card V3 */}
        <div style={{ position: 'absolute', bottom: 36, left: 14, display: 'flex', gap: 6, pointerEvents: 'none', zIndex: 5 }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            backgroundColor: 'rgba(232,242,235,0.95)', backdropFilter: 'blur(4px)',
            color: '#2D5A3D', borderRadius: 999, padding: '5px 10px',
            fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase',
          }}>{typeInfo.label}</span>
          {(etab.is_featured || etab.plan === 'pro') && (
            <span style={{
              backgroundColor: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(4px)',
              color: '#8B6914', borderRadius: 999, padding: '5px 10px',
              fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase',
            }}>★ À la une</span>
          )}
        </div>
        {photos.length > 1 && (
          <div
            style={{
              position: 'absolute', bottom: 36, right: 14,
              display: 'flex', alignItems: 'center', gap: 5, zIndex: 5,
              background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(6px)',
              padding: '5px 10px', borderRadius: 999,
              pointerEvents: 'none',
            }}
          >
            {photos.map((_, i) => (
              i === photoIdx
                ? <span key={i} style={{ width: 14, height: 4, background: '#fff', borderRadius: 2 }} />
                : <span key={i} style={{ width: 4, height: 4, background: 'rgba(255,255,255,0.55)', borderRadius: '50%' }} />
            ))}
          </div>
        )}
      </div>
      {/* Ordinateur : les vignettes, cliquables (l'active entourée de vert). */}
      {photos.length > 1 && (
        <div className="pcv-only pcv-etVignettes">
          {photos.map((url, i) => (
            <button key={i} type="button" className={i === photoIdx ? 'on' : undefined} aria-label={`Photo ${i + 1}`}
                    aria-pressed={i === photoIdx}
                    onClick={() => { const el = photosScrollerRef.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); setPhotoIdx(i) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      </div>

      {/* ContentCard sliding up */}
      <div style={{ position: 'relative', zIndex: 4, marginTop: -20, backgroundColor: '#fff', borderRadius: '24px 24px 0 0', paddingBottom: 24 }}>

        {/* Title + meta */}
        <div style={{ padding: '18px 16px 0' }}>
          <h1 className="font-title" style={{
            margin: 0,
            fontSize: 28, lineHeight: 1.1, color: '#1A1209',
            letterSpacing: '-0.02em',
          }}>{etab.nom}</h1>
          {(etab.note_google || etab.commune) && (
            <div style={{ marginTop: 6, fontSize: 13, color: '#7A6A5A', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {etab.note_google != null && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#D4A93C' }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"/>
                  </svg>
                  <span style={{ color: '#1A1209', fontWeight: 700 }}>{etab.note_google.toFixed(1)}</span>
                  <span style={{ color: '#7A6A5A', fontWeight: 500 }}>Google</span>
                </span>
              )}
            </div>
          )}
          {etab.commune && (
            <div style={{ marginTop: 8, fontSize: 12, color: '#7A6A5A', display: 'flex', alignItems: 'center', gap: 5 }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z"/>
                <circle cx="12" cy="10" r="2.5"/>
              </svg>
              {etab.adresse ?? etab.commune}
            </div>
          )}
          {/* Ordinateur : Appeler / Itinéraire juste sous le nom (au lieu de
              la barre collante qui flottait au milieu du texte). */}
          {(etab.contact_tel || mapsUrl) && (
            <div className="pcv-only pcv-etContact">
              <BoutonsContact tel={etab.contact_tel} mapsUrl={mapsUrl} />
            </div>
          )}
        </div>

        {/* Action bar V3 */}
        <div style={{ padding: '18px 16px 0' }}>
          <div style={{ display: 'flex', alignItems: 'stretch', backgroundColor: '#fff', border: '1px solid #F0EAE0', borderRadius: 14, overflow: 'hidden', boxShadow: '0 1px 4px rgba(44,28,16,0.04)' }}>
            <button style={{ ...BTN, color: isFav ? '#C84B2F' : '#1A1209' }} onClick={toggleFav}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              <span style={{ ...LBL, color: isFav ? '#C84B2F' : '#7A6A5A' }}>Favori</span>
            </button>
            {etab.user_id !== user?.id && (
              <>
                <div style={{ width: 1, alignSelf: 'stretch', backgroundColor: '#F0EAE0', margin: '10px 0' }} />
                <button style={{ ...BTN, color: isFollowing ? '#2D5A3D' : '#1A1209' }} onClick={toggleFollow}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {isFollowing ? <path d="M20 6L9 17l-5-5"/> : <><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="16" y1="11" x2="22" y2="11"/></>}
                  </svg>
                  <span style={{ ...LBL, color: isFollowing ? '#2D5A3D' : '#7A6A5A' }}>{isFollowing ? 'Suivi' : 'Suivre'}</span>
                </button>
              </>
            )}
            <div style={{ width: 1, alignSelf: 'stretch', backgroundColor: '#F0EAE0', margin: '10px 0' }} />
            <button style={BTN} onClick={scrollToComments}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              <span style={{ ...LBL, color: '#7A6A5A' }}>Avis</span>
              {commentCount > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: '#1A1209', lineHeight: 1 }}>{commentCount}</span>}
            </button>
            <div style={{ width: 1, alignSelf: 'stretch', backgroundColor: '#F0EAE0', margin: '10px 0' }} />
            <button style={BTN} onClick={share}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                <polyline points="16 6 12 2 8 6"/>
                <line x1="12" y1="2" x2="12" y2="15"/>
              </svg>
              <span style={{ ...LBL, color: '#7A6A5A' }}>Partager</span>
            </button>
          </div>
        </div>

      <div style={{ padding: '20px 16px 96px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Description — l'accroche n'est affichée que si elle n'est pas déjà
            reprise par la présentation (cf. descriptionsFiche). Sans ça, une
            fiche créée depuis l'app répétait deux fois le même texte. */}
        {(() => {
          const { accroche, presentation } = descriptionsFiche(etab.description_courte, etab.description_longue)
          if (!accroche && !presentation) return null
          return (
            // Ordinateur : replié à ~200 px, dégradé, « Lire la suite » (pcv-etApropos).
            <div style={CARD} className={`pcv-etApropos${aproposOuvert ? ' ouvert' : ''}`}>
              <button type="button" className="pcv-only pcv-etLire" aria-expanded={aproposOuvert}
                      onClick={() => setAproposOuvert(o => !o)}>
                {aproposOuvert ? 'Réduire' : 'Lire la suite'}
              </button>
              <h3 style={{ fontSize: 11, fontWeight: 800, color: '#8A7A6A', margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>À propos</h3>
              {accroche && (
                <TexteRiche
                  texte={accroche}
                  style={{ fontSize: 14, color: '#4A3728', lineHeight: 1.7, marginBottom: 6 }}
                />
              )}
              {presentation && (
                <TexteRiche
                  texte={presentation}
                  style={{ fontSize: 13, color: '#6B5E4E', lineHeight: 1.7 }}
                />
              )}
            </div>
          )
        })()}

        {/* Horaires */}
        {horaires.some(h => h.val) && (
          <div style={CARD}>
            <h3 style={{ fontSize: 11, fontWeight: 800, color: '#8A7A6A', margin: '0 0 12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Horaires</h3>
            {horaires.map(({ day, val }) => val && (
              <div key={day} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#3C2C20', padding: '4px 0', borderBottom: '1px solid #F0EDE8' }}>
                <span style={{ fontWeight: 600 }}>{day}</span>
                <span style={{ color: '#6B5E4E' }}>{val}</span>
              </div>
            ))}
          </div>
        )}

        {/* Contacts */}
        {(etab.contact_tel || etab.contact_whatsapp || etab.site_web || mapsUrl) && (
          // Sélectionnable : un numéro, une adresse, on veut pouvoir les copier.
          <div className="lpv-selectionnable" style={{ ...CARD, padding: '16px 18px' }}>
            <p style={{ fontSize: 11, fontWeight: 800, color: '#8A7A6A', margin: '0 0 12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Contact</p>
            {etab.contact_tel && <a href={`tel:${etab.contact_tel}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textDecoration: 'none', borderBottom: '1px solid #F0E8DC' }}>
              <PastilleIcone><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.4-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg></PastilleIcone>
              <span style={{ flex: 1, fontSize: 14, color: '#2D5A3D', fontWeight: 600 }}>{etab.contact_tel}</span>
              <span style={{ color: '#C8B8A8', fontSize: 20 }}>›</span>
            </a>}
            {etab.contact_whatsapp && <a href={`https://wa.me/${etab.contact_whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textDecoration: 'none', borderBottom: '1px solid #F0E8DC' }}>
              <PastilleIcone><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.9-.9L3 20.5l1.5-4.4A8.4 8.4 0 0 1 3.6 11.5a8.4 8.4 0 0 1 8.9-8.4 8.4 8.4 0 0 1 8.5 8.4z"/></svg></PastilleIcone>
              <span style={{ flex: 1, fontSize: 14, color: '#2D5A3D', fontWeight: 600 }}>WhatsApp</span>
              <span style={{ color: '#C8B8A8', fontSize: 20 }}>›</span>
            </a>}
            {etab.site_web && <a href={etab.site_web.startsWith('http') ? etab.site_web : `https://${etab.site_web}`} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textDecoration: 'none', borderBottom: mapsUrl ? '1px solid #F0E8DC' : 'none' }}>
              <PastilleIcone><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.5.6l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.6l-3 3a5 5 0 0 0 7 7L12.2 19"/></svg></PastilleIcone>
              <span style={{ flex: 1, fontSize: 14, color: '#2D5A3D', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{etab.site_web.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span>
              <span style={{ color: '#C8B8A8', fontSize: 20 }}>›</span>
            </a>}
            {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', textDecoration: 'none' }}>
              <PastilleIcone><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></PastilleIcone>
              <span style={{ flex: 1, fontSize: 14, color: '#2D5A3D', fontWeight: 600 }}>Voir l&apos;itinéraire</span>
              <span style={{ color: '#C8B8A8', fontSize: 20 }}>›</span>
            </a>}
          </div>
        )}

        {/* Claim */}
        {!isOwner && !etab.user_id && (
          <div style={{ padding: '14px 16px', borderRadius: 16, backgroundColor: '#F8F4EE', border: '1.5px dashed #D0C8C0' }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: '#3C2C20', margin: '0 0 4px' }}>Vous gérez cet établissement ?</p>
            <p style={{ fontSize: 12, color: '#8A8A8A', lineHeight: 1.5, margin: '0 0 12px' }}>Revendiquez cette fiche pour la compléter et la gérer.</p>
            <button onClick={handleClaimClick}
              style={{ padding: '10px 20px', borderRadius: 999, backgroundColor: '#2D5A3D', color: '#fff', border: 'none', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body), sans-serif' }}>
              Revendiquer cette fiche
            </button>
          </div>
        )}
        {ownerUI && (() => {
          // Le plan affiche est celui du USER (profile.plan) sinon fallback sur etab.plan
          // pour absorber un éventuel décalage de sync.
          const userPlan = (profile?.plan ?? 'basic') as 'basic' | 'habitants' | 'pro'
          const effectivePlan: 'basic' | 'habitants' | 'pro' =
            userPlan === 'pro' || etab.plan === 'pro' ? 'pro'
            : userPlan === 'habitants' ? 'habitants'
            : 'basic'
          const isPaid = effectivePlan !== 'basic'
          return (
            <div style={{ padding: '14px 16px', borderRadius: 16, backgroundColor: '#E8F2EB' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: 13, fontWeight: 700, color: '#2D5A3D', margin: '0 0 4px' }}>✓ Vous gérez cette fiche</p>
                  <span style={{ display: 'inline-block', fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', borderRadius: 999, padding: '2px 8px',
                    backgroundColor: effectivePlan === 'pro' ? '#3A5BC7' : effectivePlan === 'habitants' ? '#4A8B5C' : '#D0C8C0',
                    color: effectivePlan === 'basic' ? '#666' : '#fff',
                  }}>{effectivePlan === 'pro' ? 'Partenaire' : effectivePlan === 'habitants' ? 'Habitants' : 'Basic'}</span>
                </div>
                {isPaid ? (
                  <button onClick={openManage} disabled={manageLoading} style={{ padding: '9px 14px', borderRadius: 10, border: '1.5px solid #2D5A3D', backgroundColor: 'transparent', color: '#2D5A3D', fontSize: 12, fontWeight: 700, cursor: manageLoading ? 'default' : 'pointer', opacity: manageLoading ? 0.6 : 1, fontFamily: 'var(--font-body), sans-serif' }}>
                    {manageLoading ? '…' : 'Gérer l\'abonnement'}
                  </button>
                ) : (
                  <button onClick={() => setClaimOpen(true)} style={{ padding: '9px 14px', borderRadius: 10, border: 'none', backgroundColor: '#2D5A3D', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body), sans-serif' }}>
                    Passer à Pro / Max
                  </button>
                )}
              </div>
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid #D0E0D5', textAlign: 'right' }}>
                <button onClick={handleRelease}
                  style={{ background: 'none', border: 'none', color: '#A0654E', fontSize: 11, cursor: 'pointer', textDecoration: 'underline', fontFamily: 'var(--font-body), sans-serif', padding: 0 }}>
                  Ne plus gérer cette fiche
                </button>
              </div>
            </div>
          )
        })()}

        {/* À l'affiche — la porte d'entrée de la salle, posée dans la fiche.
            Le composant se retire de lui-même si le programme est vide. */}
        {(etab as { module_cinema?: boolean }).module_cinema && (
          <AlAfficheEtab etabId={etab.id} isAdmin={isAdmin} />
        )}

        {/* Module Cinéma — ADMIN uniquement. Ce n'est pas une option publique :
            elle ne s'achète pas, elle s'accorde. */}
        {adminUI && <ModuleCinemaAdmin etab={etab} />}

        {/* Ajouter / Lier du contenu — propriétaire de la fiche uniquement */}
        {ownerUI && (
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => setAddMenuOpen(true)}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
                padding: '14px', borderRadius: 16, border: '1.5px dashed #2D5A3D', backgroundColor: '#F0F7F2', textAlign: 'left', fontFamily: 'var(--font-body), sans-serif',
              }}
            >
              <div style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: '#2D5A3D', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: '#2D5A3D' }}>Ajouter du contenu</p>
                <p style={{ margin: '2px 0 0', fontSize: 11, color: '#5A7A64' }}>Promotion, événement, actu…</p>
              </div>
            </button>
            <button
              onClick={() => setLinkPickerOpen(true)}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, cursor: 'pointer',
                padding: '14px', borderRadius: 16, border: '1.5px dashed #2D5A3D', backgroundColor: '#F0F7F2', textAlign: 'left', fontFamily: 'var(--font-body), sans-serif',
              }}
            >
              <div style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: '#2D5A3D', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: '#2D5A3D' }}>Lier du contenu</p>
                <p style={{ margin: '2px 0 0', fontSize: 11, color: '#5A7A64' }}>Un événement déjà en ligne</p>
              </div>
            </button>
          </div>
        )}

        {/* Agenda — événements à venir rattachés à la fiche (tous visiteurs) */}
        {etabEvents.length > 0 && (
          <div style={CARD}>
            <p style={{ fontSize: 11, fontWeight: 800, color: '#2D5A3D', margin: '0 0 12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              📅 Agenda
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {etabEvents.map(ev => {
                const cat = (CATEGORIES as Record<string, { label: string; emoji: string; color: string }>)[ev.categorie] ?? (CATEGORIES as Record<string, { label: string; emoji: string; color: string }>)['autre']
                return (
                  <Link key={ev.id} href={lienEvenement(ev)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 12, backgroundColor: '#F0F7F2', border: '1px solid #C5DCC9', textDecoration: 'none', color: 'inherit' }}>
                    {ev.image_url ? (
                      <img src={ev.image_url} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                    ) : (
                      <div style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: cat.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>{cat.emoji}</div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#1A1209', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ev.titre}</p>
                      {ev.date_debut && (
                        <p style={{ margin: '3px 0 0', fontSize: 11, color: '#2D5A3D', fontWeight: 700 }}>
                          {new Date(ev.date_debut + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                          {ev.heure ? ` · ${ev.heure.slice(0, 5)}` : ''}
                        </p>
                      )}
                    </div>
                    {ownerUI ? (
                      <button
                        onClick={e => { e.preventDefault(); e.stopPropagation(); handleUnlinkEvent(ev.id) }}
                        aria-label="Détacher"
                        style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 8, border: '1px solid #C5DCC9', background: '#fff', color: '#A0654E', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </button>
                    ) : (
                      <span style={{ color: '#2D5A3D', fontSize: 18, flexShrink: 0 }}>›</span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Bons plans actuels — visibles par tous les visiteurs */}
        {etabPromos.length > 0 && (
          // Ordinateur : remonté en tête de colonne, sous les actions (order).
          <div style={CARD} className="pcv-etBonPlan">
            <p style={{ fontSize: 11, fontWeight: 800, color: '#E8622A', margin: '0 0 12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              🎁 Bons plans
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {etabPromos.map(p => (
                <Link
                  key={p.id}
                  href={`/promotions?id=${p.id}`}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '10px 12px', borderRadius: 12,
                    backgroundColor: '#FFF1E8', border: '1px solid #F5C9A8',
                    textDecoration: 'none', color: 'inherit',
                  }}
                >
                  {p.image_url ? (
                    <img src={p.image_url} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: '#E8622A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, flexShrink: 0 }}>🎁</div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: '#1A1209', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</p>
                    {p.description && (
                      <p style={{ margin: '2px 0 0', fontSize: 11, color: '#7A5614', lineHeight: 1.35, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{p.description}</p>
                    )}
                    {p.conditions && (
                      <p style={{ margin: '3px 0 0', fontSize: 10.5, color: '#8A4A1F', fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                        <span style={{ fontWeight: 800 }}>Conditions&nbsp;:</span> {p.conditions}
                      </p>
                    )}
                    {p.valid_until && (
                      <p style={{ margin: '4px 0 0', fontSize: 10, color: '#E8622A', fontWeight: 700 }}>
                        Jusqu&apos;au {new Date(p.valid_until).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                      </p>
                    )}
                  </div>
                  <span style={{ color: '#E8622A', fontSize: 18, flexShrink: 0 }}>›</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Actualités — publications de la fiche (tous visiteurs) */}
        {etabPosts.length > 0 && (
          <div style={CARD}>
            <p style={{ fontSize: 11, fontWeight: 800, color: '#8A7A6A', margin: '0 0 12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              📣 Actualités
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {etabPosts.map(p => (
                <div key={p.id} style={{ padding: '12px 14px', borderRadius: 12, backgroundColor: '#FAF7F2', border: '1px solid #F0EAE0' }}>
                  {p.image_url && (
                    <img src={p.image_url} alt="" style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 10, marginBottom: 10 }} />
                  )}
                  {p.titre && <p style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 800, color: '#1A1209', overflowWrap: 'break-word' }}>{p.titre}</p>}
                  <p className="lpv-selectionnable" style={{ margin: 0, fontSize: 13, color: '#4A3728', lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'break-word', wordBreak: 'break-word' }}>{linkify(p.contenu)}</p>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <span style={{ fontSize: 10.5, color: '#AAA' }}>{timeAgo(p.created_at)}</span>
                    {ownerUI && (
                      <div style={{ display: 'flex', gap: 14 }}>
                        <button onClick={() => setEditingPost(p)} style={{ background: 'none', border: 'none', color: '#2D5A3D', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body), sans-serif', textDecoration: 'underline', padding: 0 }}>
                          Modifier
                        </button>
                        <button onClick={() => deletePost(p.id)} style={{ background: 'none', border: 'none', color: '#B53A22', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'var(--font-body), sans-serif', textDecoration: 'underline', padding: 0 }}>
                          Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Mes promotions — visible uniquement pour le Partenaire Local propriétaire */}
        {ownerUI && (() => {
          const userPlan = (profile?.plan ?? 'basic') as 'basic'|'habitants'|'pro'
          const canCreatePromo = userPlan === 'pro' || isAdmin
          if (!canCreatePromo) return null
          return (
            // id : cible du bouton « Créer ma première promotion » de l'e-mail
            // de bienvenue Partenaire (lien /etablissement/<id>#promotions).
            <div id="promotions" style={{ ...CARD, scrollMarginTop: 70 }}>
              <PromotionsManager etablissementId={etab.id} etablissementPhotos={etab.photos ?? []} />
            </div>
          )
        })()}

        {/* Commentaires */}
        <div ref={commentsRef} style={CARD}>
          <p style={{ fontSize: 11, fontWeight: 800, color: '#8A7A6A', margin: '0 0 14px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Avis {commentCount > 0 && `(${commentCount})`}</p>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <Avatar name={profile?.display_name || user?.email || '?'} url={profile?.avatar_url} size={34} />
            <div style={{ flex: 1, display: 'flex', gap: 8 }}>
              <input value={commentText} onChange={e => setCommentText(e.target.value)} onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendComment()}
                placeholder={user ? 'Votre avis…' : 'Connectez-vous pour commenter'}
                style={{ flex: 1, padding: '9px 13px', borderRadius: 12, border: '1.5px solid #E8E0D5', fontSize: 13, fontFamily: 'var(--font-body), sans-serif', outline: 'none', color: '#2C1810', backgroundColor: '#FAF7F2' }}
                onClick={() => { if (!user) openAuthModal() }} />
              <button onClick={sendComment} disabled={!commentText.trim()}
                style={{ padding: '9px 16px', borderRadius: 12, border: 'none', backgroundColor: commentText.trim() ? '#2D5A3D' : '#D8D0C8', color: '#fff', fontWeight: 700, fontSize: 13, cursor: commentText.trim() ? 'pointer' : 'default' }}>→</button>
            </div>
          </div>
          {comments.length === 0 && <p style={{ fontSize: 13, color: '#AAA', textAlign: 'center', margin: 0 }}>Soyez le premier à donner votre avis !</p>}
          {comments.map(c => (
            <div key={c.id} style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
              <Avatar name={c.profile?.display_name || '?'} url={c.profile?.avatar_url} size={32} />
              <div style={{ flex: 1, backgroundColor: '#FAF7F2', borderRadius: 12, padding: '9px 13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <a href={`/profil/${c.user_id}`} style={{ fontSize: 13, fontWeight: 700, color: '#2C1810', textDecoration: 'none' }}>{c.profile?.display_name ?? 'Anonyme'}</a>
                  <span style={{ fontSize: 11, color: '#AAA' }}>{timeAgo(c.created_at)}</span>
                  {c.user_id === user?.id && editingCommentId !== c.id && (
                    <div style={{ marginLeft: 'auto', position: 'relative' }}>
                      <button onClick={() => setOpenMenuId(openMenuId === c.id ? null : c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8A7A6A', fontSize: 18 }}>⋮</button>
                      {openMenuId === c.id && (
                        <div style={{ position: 'absolute', right: 0, top: '110%', backgroundColor: '#fff', borderRadius: 12, boxShadow: '0 4px 24px rgba(0,0,0,0.13)', zIndex: 20, minWidth: 150, overflow: 'hidden' }}>
                          <button onClick={() => { setEditingCommentId(c.id); setEditCommentText(c.content); setOpenMenuId(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '12px 16px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#2C1810', fontFamily: 'var(--font-body), sans-serif' }}>✏️ Modifier</button>
                          <div style={{ height: 1, backgroundColor: '#F0EDE8', margin: '0 14px' }} />
                          <button onClick={() => { deleteComment(c.id); setOpenMenuId(null) }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '12px 16px', border: 'none', background: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#E8622A', fontFamily: 'var(--font-body), sans-serif' }}>🗑️ Supprimer</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {editingCommentId === c.id ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input value={editCommentText} onChange={e => setEditCommentText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveEditComment(c.id); if (e.key === 'Escape') setEditingCommentId(null) }} autoFocus style={{ flex: 1, padding: '6px 10px', borderRadius: 8, border: '1.5px solid #2D5A3D', fontSize: 13, fontFamily: 'var(--font-body), sans-serif', outline: 'none', backgroundColor: '#fff' }} />
                    <button onClick={() => saveEditComment(c.id)} style={{ padding: '6px 12px', borderRadius: 8, border: 'none', backgroundColor: '#2D5A3D', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>✓</button>
                    <button onClick={() => setEditingCommentId(null)} style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #DDD', backgroundColor: 'transparent', fontSize: 12, cursor: 'pointer' }}>✕</button>
                  </div>
                ) : <p style={{ fontSize: 13, color: '#4A3728', margin: 0, lineHeight: 1.55 }}>{c.content}</p>}
              </div>
            </div>
          ))}
        </div>

        {/* Produits — Partenaire Local uniquement (anciennement Max) */}
        {ownerUI && etab.plan === 'pro' && (
          <EtabProductsSection etabId={etab.id} />
        )}

      </div>
      </div>

      {/* Sticky bottom bar V3 — Appeler + Itinéraire. Téléphone seulement
          (pcv-hide) : sur ordinateur, les mêmes boutons sont sous le nom. */}
      {(etab.contact_tel || mapsUrl) && (
        <div className="pcv-hide" style={{
          position: 'sticky', bottom: 0, left: 0, right: 0, zIndex: 30,
          backgroundColor: '#fff', borderTop: '1px solid #EDE8E0',
          padding: '12px 16px 16px', display: 'flex', alignItems: 'center', gap: 10,
          boxShadow: '0 -4px 16px rgba(44,28,16,0.04)',
        }}>
          <BoutonsContact tel={etab.contact_tel} mapsUrl={mapsUrl} />
        </div>
      )}

      {/* Menu "+ Ajouter" — bottom sheet (portail pour passer au-dessus de la nav) */}
      {addMenuOpen && (
        <ClientPortal>
          <div onClick={() => setAddMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 3000, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
            <div className="pcv-sheet" onClick={e => e.stopPropagation()} style={{ width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: '24px 24px 0 0', padding: '18px 18px 24px', paddingBottom: 'max(24px, env(safe-area-inset-bottom, 24px))', fontFamily: 'var(--font-body), sans-serif' }}>
              <div style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: '#E0D8CE', margin: '0 auto 16px' }} />
              <p style={{ margin: '0 0 14px', fontSize: 16, fontWeight: 800, color: '#1A1209' }}>Que voulez-vous ajouter ?</p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {((profile?.plan === 'pro') || isAdmin) && (
                  <AddTile emoji="🎁" color="#C4622D" title="Promotion" desc="Une offre"
                    onClick={() => { setAddMenuOpen(false); setPromoFormOpen(true) }} />
                )}
                <AddTile emoji="📅" color="#2D5A3D" title="Événement" desc="Affiche, dictée ou à la main"
                  onClick={() => { setAddMenuOpen(false); router.push(`/ajouter?etab=${id}`) }} />
                <AddTile emoji="📣" color="#3A5BC7" title="Actu" desc="Texte + photo"
                  onClick={() => { setAddMenuOpen(false); setPostFormType('actu') }} />
                <AddTile emoji="✏️" color="#B8860B" title="Autre" desc="Menu, service, info"
                  onClick={() => { setAddMenuOpen(false); setPostFormType('autre') }} />
              </div>
            </div>
          </div>
        </ClientPortal>
      )}

      {promoFormOpen && (
        <PromotionForm
          etablissementId={etab.id}
          etablissementPhotos={etab.photos ?? []}
          promo={null}
          onClose={() => setPromoFormOpen(false)}
          onSaved={() => { setPromoFormOpen(false); refetchPromos() }}
        />
      )}

      {linkPickerOpen && (
        <EmbedPicker
          lockKind="event"
          onSelect={handleLinkEvent}
          onClose={() => setLinkPickerOpen(false)}
        />
      )}

      {postFormType && (
        <EtabPostForm
          etablissementId={etab.id}
          etablissementPhotos={etab.photos ?? []}
          type={postFormType}
          onClose={() => setPostFormType(null)}
          onSaved={() => { setPostFormType(null); refetchPosts() }}
        />
      )}

      {editingPost && (
        <EtabPostForm
          etablissementId={etab.id}
          etablissementPhotos={etab.photos ?? []}
          type={editingPost.type === 'autre' ? 'autre' : 'actu'}
          post={editingPost}
          onClose={() => setEditingPost(null)}
          onSaved={() => { setEditingPost(null); refetchPosts() }}
        />
      )}

      {claimOpen && (
        <SubscriptionModal
          context={{ kind: 'claim', etabId: etab.id, etabNom: etab.nom }}
          onClose={() => setClaimOpen(false)}
          currentPlan={(profile?.plan as 'basic' | 'habitants' | 'pro') ?? 'basic'}
        />
      )}
      {quotaModalOpen && (
        <QuotaReachedModal
          onClose={() => setQuotaModalOpen(false)}
          etablissementId={etab.id}
          etablissementNom={etab.nom}
        />
      )}
      {editing && <EtabEditDrawer etab={etab} isAdmin={isAdmin} onClose={() => setEditing(false)} onSaved={patch => setEtab(prev => prev ? { ...prev, ...patch } : prev)} />}
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      {/* Loupe sur la photo courante. Mode controlled : le composant ne
          rend pas d'image, seulement la surimpression — le carrousel
          existant reste donc intact. */}
      {photos.length > 0 && (
        <ImageLightbox
          src={photos[photoIdx]}
          alt={etab.nom}
          controlled={{ open: zoomOuvert, onClose: () => setZoomOuvert(false) }}
        />
      )}

      <BottomNavBar />
    </div>
  )
}


/**
 * Pastille d'icône des lignes de contact — même vocabulaire visuel que les
 * icônes de la fiche événement : un trait, pas un emoji.
 */
function PastilleIcone({ children }: { children: React.ReactNode }) {
  return (
    <span style={{
      width: 36, height: 36, borderRadius: 10, backgroundColor: '#E8F2EB',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: '#2D5A3D', flexShrink: 0,
    }}>{children}</span>
  )
}


/* ─── Module Cinéma (admin) ───────────────────────────────────────────── */

/**
 * Accorde ou retire le module Cinéma à cette fiche.
 *
 * Rappelle les deux autres conditions plutôt que de se contenter d'un
 * interrupteur : accorder le module à une fiche non revendiquée ou non Pro ne
 * produit rien de visible, et sans ce rappel on chercherait longtemps.
 */
function ModuleCinemaAdmin({ etab }: {
  etab: { id: string; user_id?: string | null; plan?: string | null; module_cinema?: boolean; slug?: string | null }
}) {
  const [actif, setActif]   = useState(!!etab.module_cinema)
  const [busy, setBusy]     = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const revendiquee = !!etab.user_id
  const pro         = etab.plan === 'pro'

  async function bascule(next: boolean) {
    if (busy) return
    const avant = actif
    setActif(next); setBusy(true); setErreur(null)
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch(`/api/admin/etablissements/${etab.id}/module-cinema`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
      body: JSON.stringify({ actif: next }),
    }).catch(() => null)
    if (!res?.ok) { setActif(avant); setErreur('Enregistrement impossible.') }
    setBusy(false)
  }

  return (
    <div style={{ padding: 14, borderRadius: 16, border: `1.5px solid ${actif ? '#F0B08A' : '#E8E0D4'}`, background: actif ? '#FFF8F3' : '#fff' }}>
      <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: busy ? 'default' : 'pointer' }}>
        <input type="checkbox" checked={actif} disabled={busy} onChange={e => bascule(e.target.checked)}
          style={{ accentColor: '#C84B2F', marginTop: 2, cursor: 'pointer' }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>Module Cinéma</div>
          <div style={{ fontSize: 11, color: '#7A6A5A', marginTop: 2, lineHeight: 1.45 }}>
            Ouvre « Mon cinéma » à cette fiche et la fait apparaître sur /cinema.
            Accordé à la main, jamais acheté.
          </div>
          <div style={{ fontSize: 10.5, color: '#8A7A6A', marginTop: 6, lineHeight: 1.6 }}>
            {revendiquee ? '✓' : '✗'} fiche revendiquée &nbsp;·&nbsp; {pro ? '✓' : '✗'} abonnement Pro
            {(!revendiquee || !pro) && actif && (
              <div style={{ color: '#B53A22', fontWeight: 700, marginTop: 2 }}>
                Module accordé, mais sans effet tant que ces deux conditions ne sont pas remplies.
              </div>
            )}
          </div>
          {actif && (
            <div style={{ display: 'flex', gap: 14, marginTop: 8 }}>
              <a href={`/cinema?cinema=${etab.slug ?? etab.id}`} style={{ fontSize: 12, fontWeight: 800, color: '#C84B2F' }}>
                Voir l&apos;expérience →
              </a>
              <a href={`/cinema/admin?cinema=${etab.id}`} style={{ fontSize: 12, fontWeight: 800, color: '#2D5A3D' }}>
                Mon cinéma →
              </a>
            </div>
          )}
          {erreur && <div style={{ fontSize: 11, color: '#C0392B', marginTop: 6 }}>{erreur}</div>}
        </div>
      </label>
    </div>
  )
}

/** Appeler + Itinéraire : la barre collante du téléphone, et sous le nom sur ordinateur. */
function BoutonsContact({ tel, mapsUrl }: { tel?: string | null; mapsUrl?: string | null }) {
  return (
    <>
      {tel && (
        <a href={`tel:${tel}`} style={{
          flex: 1, height: 46, borderRadius: 13,
          backgroundColor: '#fff', border: '1px solid #E8E0D4',
          fontSize: 12, fontWeight: 700, color: '#1A1209',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          textDecoration: 'none',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
          </svg>
          Appeler
        </a>
      )}
      {mapsUrl && (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{
          flex: tel ? 1.5 : 1, height: 46, borderRadius: 13,
          backgroundColor: '#2D5A3D', color: '#fff', border: 'none',
          fontSize: 13, fontWeight: 700,
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          textDecoration: 'none',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 11 22 2 13 21 11 13 3 11"/>
          </svg>
          Itinéraire
        </a>
      )}
    </>
  )
}
