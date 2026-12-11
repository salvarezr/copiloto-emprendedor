import type { LucideIcon } from 'lucide-react'
import { Calculator, CreditCard, House, Megaphone, MessagesSquare, Package, Search, ShieldCheck, Store } from 'lucide-react'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
  description: string
  /** Etapa del roadmap en que se habilita. */
  stage?: string
  adminOnly?: boolean
}

export interface NavSection {
  title?: string
  items: NavItem[]
}

export const NAV_SECTIONS: NavSection[] = [
  {
    items: [
      { label: 'Inicio', path: '/app', icon: House, description: 'Tu próximo paso y el estado de tu negocio.' }
    ]
  },
  {
    title: 'Tu negocio',
    items: [
      { label: 'Mi emprendimiento', path: '/app/negocio', icon: Store, description: 'Tu perfil, tus objetivos y todo lo que el copiloto sabe de tu negocio, para que lo revises y corrijas.' },
      { label: 'Productos', path: '/app/productos', icon: Package, description: 'Tu catálogo con fotos, materiales, proveedores y tiempos de trabajo.' },
      { label: 'Costos y precios', path: '/app/costos', icon: Calculator, description: 'Cuánto te cuesta hacer cada producto y a cuánto venderlo para ganar.' }
    ]
  },
  {
    title: 'Crecer',
    items: [
      { label: 'Mercado', path: '/app/mercado', icon: Search, description: 'Precios publicados de productos comparables, con fuentes y fecha.' },
      { label: 'Contenido', path: '/app/contenido', icon: Megaphone, description: 'Publicaciones, mensajes de WhatsApp, descripciones, promociones y cotizaciones.' },
      { label: 'Conversaciones', path: '/app/conversaciones', icon: MessagesSquare, description: 'Tu historial con el copiloto.' }
    ]
  },
  {
    title: 'Cuenta',
    items: [
      { label: 'Mi suscripción', path: '/app/suscripcion', icon: CreditCard, description: 'Tu plan, pagos y cambios de plan.' },
      { label: 'Administración', path: '/app/admin', icon: ShieldCheck, description: 'Panel interno.', adminOnly: true }
    ]
  }
]
