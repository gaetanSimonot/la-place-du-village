export interface Lieu {
  id: string
  nom: string
  adresse: string | null
  lat: number | null
  lng: number | null
  place_id_google: string | null
  commune: string | null
  code_postal: string | null
  created_at: string
}

export interface Evenement {
  id: string
  titre: string
  description: string | null
  date_debut: string | null
  date_fin: string | null
  heure: string | null
  categorie: Categorie
  // Multi-catégories (migration 2026-06-18). categorie reste la principale
  // (= categories[0]) ; categories peut être absent sur d'anciens select.
  categories?: Categorie[]
  statut: 'publie' | 'en_attente' | 'rejete' | 'archive' | 'a_verifier'
  doublon_verifie: boolean
  lieu_id: string | null
  prix: string | null
  contact: string | null
  organisateurs: string | null
  image_url: string | null
  image_position: string | null
  source: string | null
  source_groupe: string | null
  source_auteur: string | null
  source_telephone: string | null
  score_confiance: number | null
  created_at: string
  lieux: Lieu | null
  promotion: 'basic' | 'pro' | 'max' | null
  promo_ordre: number | null
  submitted_by: string | null
  submitted_by_name: string | null
  vote_count: number
  publish_at: string | null
  /**
   * Cité par une émission de Radio Escapades encore en ligne.
   *
   * Tenu par un déclencheur SQL sur `radio_mentions` : ni l'app ni l'admin ne
   * l'écrivent jamais à la main. C'est ce qui permet d'afficher la mention sur
   * la carte et dans les listes sans une requête de plus par événement.
   */
  radio_selection: boolean
}

// Type allégé pour l'affichage public (carte + liste)
// Ne charge pas description, prix, contact, etc.
export interface LieuCard {
  id: string
  nom: string
  commune: string | null
  lat: number | null
  lng: number | null
  place_id_google: string | null
}

export interface EvenementCard {
  id: string
  titre: string
  categorie: Categorie
  categories?: Categorie[]
  date_debut: string | null
  date_fin: string | null
  heure: string | null
  image_url: string | null
  image_position: string | null
  lieux: LieuCard | null
  promotion: 'basic' | 'pro' | 'max' | null
  promo_ordre: number | null
  vote_count: number
  submitted_by_name: string | null
  /**
   * Cité par une émission de Radio Escapades encore en ligne.
   *
   * Tenu par un déclencheur SQL sur `radio_mentions` : ni l'app ni l'admin ne
   * l'écrivent jamais à la main. C'est ce qui permet d'afficher la mention sur
   * la carte et dans les listes sans une requête de plus par événement.
   */
  radio_selection: boolean
}

export function isApproxLocation(lieu: Lieu | LieuCard | null): boolean {
  return !!lieu && lieu.lat !== null && lieu.place_id_google === null
}

export type Categorie = 'concert' | 'theatre' | 'sport' | 'marche' | 'atelier' | 'fete' | 'sante_bien_etre' | 'exposition' | 'autre'
export type FiltreQuand = 'toujours' | 'aujourd_hui' | 'ce_week_end' | 'cette_semaine' | 'ce_mois'

export interface Filtres {
  categories: Categorie[]
  quand: FiltreQuand
  /**
   * Date précise choisie au calendrier, format YYYY-MM-DD.
   * Quand elle est renseignée, elle PRIME sur `quand` (côté /api/agenda).
   * null / absent = pas de date précise, c'est `quand` qui filtre.
   */
  date?: string | null
  /**
   * Fin d'une période choisie au calendrier (« du `date` au `dateFin` »),
   * YYYY-MM-DD. Sans `date`, ignorée. Absente = un seul jour.
   */
  dateFin?: string | null
}

export type AppMode = 'agenda' | 'annuaire'

export type ProduitCategorie =
  | 'fruits_legumes' | 'viandes' | 'fromages_laitages' | 'oeufs'
  | 'pain' | 'miel' | 'panier' | 'plantes' | 'huiles' | 'boissons'
  | 'artisanat' | 'autre'

export type NotifType = 'disponibilite' | 'nouveau_produit' | 'suivi_producteur' | 'commentaire' | 'claim_approved' | 'claim_rejected' | 'claim_pending' | 'promo_used' | 'annonce_interet_recu' | 'annonce_enchere_prise' | 'annonce_expire_bientot' | 'annonce_devient_don' | 'annonce_message' | 'annonce_contact_partage' | 'annonce_vente_close' | 'annonce_note_recue' | 'event_published' | 'event_rappel' | 'support_message' | 'journal_publie' | 'article_like' | 'article_comment' | 'covoit_candidat' | 'covoit_message' | 'covoit_validee' | 'covoit_refusee' | 'covoit_closed' | 'covoit_note_recue' | 'covoit_rate_invitation' | 'feedback_new' | 'friend_request_received' | 'friend_request_accepted' | 'friend_message' | 'post_broadcast' | 'journal_brouillon' | 'correction_proposee' | 'correction_validee' | 'correction_rejetee' | 'moment_nouveau' | 'bienvenue_habitant' | 'bienvenue_partenaire'

export interface AppNotification {
  id: string
  user_id: string
  type: NotifType
  actor_id: string | null
  actor_name: string | null
  target_id: string | null
  target_type: 'producer' | 'event' | 'etablissement' | 'claim' | 'promotion' | 'annonce' | 'conversation' | 'support_conversation' | 'journal' | 'article' | 'friendship' | 'conversation_unified' | 'moment' | null
  lu: boolean
  created_at: string
}

/** Champs d'un événement qu'une correction peut modifier (clés du diff). */
export type CorrectionField =
  | 'titre' | 'description' | 'date_debut' | 'date_fin' | 'heure'
  | 'categories' | 'lieu' | 'prix' | 'contact' | 'organisateurs' | 'image'

/** Correction proposée par un utilisateur sur un événement (cf. table event_corrections). */
export interface EventCorrection {
  id: string
  evenement_id: string
  proposeur_id: string | null
  proposeur_nom: string | null
  changes: Record<string, unknown>
  changed_fields: CorrectionField[]
  statut: 'en_attente' | 'validee' | 'rejetee'
  created_at: string
  traite_at: string | null
  traite_par: string | null
}

export type EtablissementType = 'restaurant_bar' | 'hebergement' | 'artisan_service' | 'sante_bien_etre' | 'activite'

export interface EtablissementCard {
  id: string
  type: EtablissementType
  nom: string
  commune: string | null
  lat: number | null
  lng: number | null
  photos: string[]
  note_google: number | null
  is_featured: boolean
  statut: string
  description_courte: string | null
  plan: string
}

export interface Etablissement extends EtablissementCard {
  user_id: string | null
  description_longue: string | null
  adresse: string | null
  contact_tel: string | null
  contact_whatsapp: string | null
  site_web: string | null
  horaires: Record<string, string> | null
  place_id_google: string | null
  plan: string
  created_at: string
  updated_at: string
}

export interface ProducerCard {
  id: string
  nom: string
  description_courte: string | null
  commune: string | null
  photo_url: string | null
  contact_whatsapp: string | null
  contact_tel: string | null
  site_web: string | null
  produit_categories: ProduitCategorie[]
  produits_disponibles: { nom: string; categorie: string; prix_indicatif: string | null; periode_dispo: string | null }[]
  lat: number | null
  lng: number | null
  is_max: boolean
  is_featured: boolean
  user_id?: string | null
}
