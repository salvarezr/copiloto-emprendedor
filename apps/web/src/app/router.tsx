import type { ReactNode } from 'react'
import { createBrowserRouter } from 'react-router'
import { RequireAdmin, RequireAuth } from '@/features/auth/RequireAuth'
import { AppLayout } from '@/app/layout/AppLayout'
import { LandingPage } from '@/pages/landing/LandingPage'
import { LoginPage } from '@/pages/auth/LoginPage'
import { RegisterPage } from '@/pages/auth/RegisterPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/auth/ResetPasswordPage'
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage'
import { OnboardingPage } from '@/pages/onboarding/OnboardingPage'
import { HomePage } from '@/pages/app/HomePage'
import { BusinessPage } from '@/pages/app/BusinessPage'
import { ProductsPage } from '@/pages/products/ProductsPage'
import { CostsPage } from '@/pages/costs/CostsPage'
import { ConversationsPage } from '@/pages/conversations/ConversationsPage'
import { ContentPage } from '@/pages/content/ContentPage'
import { MarketPage } from '@/pages/market/MarketPage'
import { SubscriptionPage } from '@/pages/billing/SubscriptionPage'
import { MockCheckoutPage } from '@/pages/billing/MockCheckoutPage'
import { AdminPage } from '@/pages/admin/AdminPage'
import { ComingSoonPage } from '@/pages/app/ComingSoonPage'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { NAV_SECTIONS } from '@/app/navigation'

/** Secciones ya construidas. Las que no estén aquí muestran "próximamente". */
const PAGES: Record<string, ReactNode> = {
  '/app/negocio': <BusinessPage />,
  '/app/productos': <ProductsPage />,
  '/app/costos': <CostsPage />,
  '/app/conversaciones': <ConversationsPage />,
  '/app/contenido': <ContentPage />,
  '/app/mercado': <MarketPage />,
  '/app/suscripcion': <SubscriptionPage />,
  '/app/admin': <AdminPage />
}

const sections = NAV_SECTIONS.flatMap(group => group.items).filter(item => item.path !== '/app' && item.adminOnly !== true)

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  { path: '/ingresar', element: <LoginPage /> },
  { path: '/registro', element: <RegisterPage /> },
  { path: '/recuperar', element: <ForgotPasswordPage /> },
  { path: '/restablecer', element: <ResetPasswordPage /> },
  { path: '/verificar-correo', element: <VerifyEmailPage /> },
  {
    element: <RequireAuth />,
    children: [
      { path: '/bienvenida', element: <OnboardingPage /> },
      { path: '/checkout/simulado', element: <MockCheckoutPage /> },
      {
        path: '/app',
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          ...sections.map(item => ({
            path: item.path.replace('/app/', ''),
            element: PAGES[item.path] ?? <ComingSoonPage title={item.label} description={item.description} stage={item.stage} icon={item.icon} />
          })),
          {
            element: <RequireAdmin />,
            children: [
              { path: 'admin', element: PAGES['/app/admin'] ?? <ComingSoonPage title='Administración' description='Usuarios, planes, suscripciones, pagos, consumo de IA y métricas del negocio.' stage='S6' /> }
            ]
          }
        ]
      }
    ]
  },
  { path: '*', element: <NotFoundPage /> }
])
