import type { Metadata } from 'next'
import CinemaClient from './client'
import { SITE } from '@/lib/site'

const OG_DESC = 'Les films à l’affiche et les séances près de chez vous.'

export const metadata: Metadata = {
  title: 'Au cinéma — La Place',
  description: OG_DESC,
  openGraph: {
    title: 'Au cinéma — La Place',
    description: 'Les films et les séances, près de chez toi.',
    url: `${SITE}/cinema`,
    siteName: 'La Place',
    locale: 'fr_FR',
    type: 'website',
    images: [{ url: '/og/cinema.jpg', width: 1200, height: 630, alt: 'Au cinéma — les films et les séances près de chez toi' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Au cinéma — La Place',
    description: 'Les films et les séances, près de chez toi.',
    images: ['/og/cinema.jpg'],
  },
}

/**
 * /cinema — l'expérience publique, sans compte.
 *
 * `?cinema=<slug>` ouvre directement une salle : c'est ce que porteront les
 * QR codes affichés dans les cinémas.
 */
export default function CinemaPage() {
  return <CinemaClient />
}
