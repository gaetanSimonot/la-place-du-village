import type { Metadata } from 'next'
import AppRedirect from './AppRedirect'
import { SITE } from '@/lib/site'

// Page d'aiguillage (derrière le QR code de com) : on ne veut pas qu'elle
// concurrence l'accueil dans l'index Google.
export const metadata: Metadata = {
  title: 'Installer La Place',
  description: 'Installez l\'application La Place sur votre téléphone.',
  robots: { index: false, follow: false },
  alternates: { canonical: `${SITE}/` },
}

export default function Page() {
  return <AppRedirect />
}
