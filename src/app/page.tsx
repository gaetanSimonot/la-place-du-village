/**
 * Accueil : coquille serveur qui donne à la page son titre et sa
 * description (la page elle-même, HomeClient, est un composant client et
 * ne peut pas déclarer de metadata). Les autres pages gardent le titre
 * court « La Place » du layout.
 */
import type { Metadata } from 'next'
import HomeClient from './HomeClient'
import { metadata as racine } from './layout'

const TITRE = 'La Place · Agenda et sorties à Ganges et dans le Sud Cévennes'
const DESCRIPTION = 'Concerts, marchés, brocantes, commerces, producteurs et bons plans autour de Ganges. Le bouche-à-oreille du Sud Cévennes, réuni sur une carte. Gratuit.'

export const metadata: Metadata = {
  title: TITRE,
  description: DESCRIPTION,
  openGraph: { ...racine.openGraph, title: TITRE, description: DESCRIPTION },
  twitter: { ...racine.twitter, title: TITRE, description: DESCRIPTION },
}

export default function Page() {
  return <HomeClient />
}
