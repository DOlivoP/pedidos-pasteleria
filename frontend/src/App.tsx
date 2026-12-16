import { useEffect } from 'react'
import { DemoShowcase } from './components/DemoShowcase'
import { LogoFull } from './components/Logo'
import { ServerWakingNotice } from './components/ServerWakingNotice'
import { Toast } from './components/Toast'
import { useRoute } from './router'
import { CalendarScreen } from './screens/CalendarScreen'
import { LoginScreen } from './screens/LoginScreen'
import { OrderDetailScreen } from './screens/OrderDetailScreen'
import { OrderFormScreen } from './screens/OrderFormScreen'
import { ModelFormScreen } from './screens/ModelFormScreen'
import { ProductFormScreen } from './screens/ProductFormScreen'
import { ProductsScreen } from './screens/ProductsScreen'
import { PublicOrderScreen } from './screens/PublicOrderScreen'
import { RequestDetailScreen } from './screens/RequestDetailScreen'
import { RequestsScreen } from './screens/RequestsScreen'
import { SearchScreen } from './screens/SearchScreen'
import { AiConnectionScreen } from './screens/AiConnectionScreen'
import { BrandScreen } from './screens/BrandScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { StatsScreen } from './screens/StatsScreen'
import { UnpaidScreen } from './screens/UnpaidScreen'
import { SetupScreen } from './screens/SetupScreen'
import { TeamScreen } from './screens/TeamScreen'
import { TodayScreen } from './screens/TodayScreen'
import { BrandProvider } from './store/BrandProvider'
import { useBrand, useSession } from './store/context'
import { OrdersProvider } from './store/OrdersProvider'
import { CatalogProvider } from './store/CatalogProvider'
import { ProductsProvider } from './store/ProductsProvider'
import { RequestsProvider } from './store/RequestsProvider'
import { SessionProvider } from './store/SessionProvider'

function CurrentScreen() {
  const route = useRoute()
  switch (route.name) {
    case 'today':
      return <TodayScreen />
    case 'calendar':
      return <CalendarScreen day={route.day} />
    case 'order':
      return <OrderDetailScreen key={route.id} id={route.id} />
    case 'edit':
      return <OrderFormScreen key={`editar-${route.id}`} orderId={route.id} />
    case 'new':
      return <OrderFormScreen key={`nuevo-${route.day ?? ''}-${route.requestId ?? ''}`} day={route.day} requestId={route.requestId} />
    case 'search':
      return <SearchScreen initialQuery={route.q} />
    case 'settings':
      return <SettingsScreen />
    case 'brand':
      return <BrandScreen />
    case 'team':
      return <TeamScreen />
    case 'ai':
      return <AiConnectionScreen />
    case 'products':
      return <ProductsScreen />
    case 'product':
      // La clave no incluye el grupo: abrir un grupo no debe borrar el borrador del producto.
      return <ProductFormScreen key={route.id ?? 'nuevo'} id={route.id} group={route.group} />
    case 'model':
      return <ModelFormScreen key={route.id ?? `nuevo-${route.productId ?? ''}-${route.photo ?? ''}`} productId={route.productId} id={route.id} fromOrder={route.fromOrder} photo={route.photo} />
    case 'unpaid':
      return <UnpaidScreen />
    case 'stats':
      return <StatsScreen period={route.period} from={route.from} />
    case 'requests':
      return <RequestsScreen />
    case 'request':
      return <RequestDetailScreen key={route.id} id={route.id} />
    case 'public':
      // Se atiende en Shell, antes de revisar la sesión.
      return null
  }
}

/**
 * La pantalla de la ruta, o la configuración inicial si la dueña todavía no la hace. Mientras
 * llega la pastelería se muestra el logo, para que no aparezca Hoy y luego cambie de golpe.
 */
function Main() {
  const { user } = useSession()
  const { setup } = useBrand()
  if (user?.role === 'owner') {
    if (setup === 'unknown') {
      return (
        <div className="flex h-full items-center justify-center" aria-busy="true">
          <LogoFull />
        </div>
      )
    }
    if (setup === 'pending') return <SetupScreen />
  }
  return <CurrentScreen />
}

function Shell() {
  const { status, expire } = useSession()
  const { refresh: refreshBrand } = useBrand()
  const route = useRoute()

  // Al entrar, la marca de la pastelería reemplaza la que estaba guardada en este dispositivo.
  useEffect(() => {
    if (status === 'signed-in') refreshBrand()
  }, [status, refreshBrand])

  // El link para clientes no pide sesión.
  if (route.name === 'public') return <PublicOrderScreen key={route.slug} slug={route.slug} />

  if (status === 'checking') {
    return (
      <div className="flex h-full items-center justify-center" aria-busy="true">
        <LogoFull />
      </div>
    )
  }
  if (status === 'signed-out') return <LoginScreen />

  // Los pedidos se cargan solo con la sesión abierta (la API pedirá el token).
  return (
    <OrdersProvider onUnauthorized={expire}>
      <RequestsProvider onUnauthorized={expire}>
        <CatalogProvider>
          <ProductsProvider>
            <Main />
            <Toast />
          </ProductsProvider>
        </CatalogProvider>
      </RequestsProvider>
    </OrdersProvider>
  )
}

/** La app tal cual, del ancho de un celular. */
function Screen() {
  return (
    <div className="relative mx-auto h-dvh max-w-[480px]">
      <Shell />
      <ServerWakingNotice />
    </div>
  )
}

/**
 * En computadora la app se ve dentro de un marco de celular con un panel que
 * explica el proyecto. En el celular se ve igual que siempre.
 */
function DemoLayout() {
  return (
    <div className="lg:flex lg:min-h-dvh lg:py-6 lg:items-center lg:justify-center lg:gap-16 lg:px-10">
      <DemoShowcase />
      <div
        className="bg-canvas lg:h-[min(844px,calc(100dvh-48px))] lg:w-[410px] lg:shrink-0 lg:overflow-hidden lg:rounded-[52px] lg:border-[10px] lg:border-ink lg:shadow-2xl lg:*:h-full"
      >
        <Screen />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <BrandProvider>
        <DemoLayout />
      </BrandProvider>
    </SessionProvider>
  )
}
