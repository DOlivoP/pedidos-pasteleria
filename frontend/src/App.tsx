import { useEffect, type ReactNode } from 'react'
import { DemoNotice } from './components/DemoNotice'
import { LogoFull } from './components/Logo'
import { ServerWakingNotice } from './components/ServerWakingNotice'
import { SideNav } from './components/SideNav'
import { Toast } from './components/Toast'
import { useRoute } from './router'
import { CalendarDeskScreen } from './screens/CalendarDeskScreen'
import { CalendarScreen } from './screens/CalendarScreen'
import { LoginScreen } from './screens/LoginScreen'
import { OrderDetailScreen } from './screens/OrderDetailScreen'
import { OrderFormScreen } from './screens/OrderFormScreen'
import { OrdersDeskScreen } from './screens/OrdersDeskScreen'
import { ModelFormScreen } from './screens/ModelFormScreen'
import { ProductFormScreen } from './screens/ProductFormScreen'
import { ProductsDeskScreen } from './screens/ProductsDeskScreen'
import { ProductsScreen } from './screens/ProductsScreen'
import { PublicOrderScreen } from './screens/PublicOrderScreen'
import { RequestDetailScreen } from './screens/RequestDetailScreen'
import { RequestsDeskScreen } from './screens/RequestsDeskScreen'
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
import { hasDesktopDesign } from './utils/sections'
import { useIsDesktop } from './utils/useIsDesktop'

function CurrentScreen() {
  const route = useRoute()
  const isDesktop = useIsDesktop()
  switch (route.name) {
    case 'today':
      return isDesktop ? <OrdersDeskScreen view={route.view} openId={route.order} /> : <TodayScreen />
    case 'calendar':
      return isDesktop ? <CalendarDeskScreen day={route.day} openId={route.order} /> : <CalendarScreen day={route.day} />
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
      return isDesktop ? <ProductsDeskScreen /> : <ProductsScreen />
    case 'product': {
      // La clave no incluye el grupo: abrir un grupo no debe borrar el borrador del producto.
      const form = <ProductFormScreen key={route.id ?? 'nuevo'} id={route.id} group={route.group} />
      return isDesktop ? <ProductsDeskScreen selectedId={route.id}>{form}</ProductsDeskScreen> : form
    }
    case 'model': {
      const form = <ModelFormScreen key={route.id ?? `nuevo-${route.productId ?? ''}-${route.photo ?? ''}`} productId={route.productId} id={route.id} fromOrder={route.fromOrder} photo={route.photo} />
      return isDesktop ? <ProductsDeskScreen selectedId={route.productId}>{form}</ProductsDeskScreen> : form
    }
    case 'unpaid':
      return <UnpaidScreen />
    case 'stats':
      return <StatsScreen period={route.period} from={route.from} />
    case 'requests':
      return isDesktop ? <RequestsDeskScreen /> : <RequestsScreen />
    case 'request':
      return isDesktop ? <RequestsDeskScreen selectedId={route.id} /> : <RequestDetailScreen key={route.id} id={route.id} />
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
  const route = useRoute()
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
    // La configuración inicial va sin barra lateral: todavía no hay nada a dónde ir.
    if (setup === 'pending') {
      // En computadora va en una tarjeta centrada, como en el inicio de sesión.
      return (
        <div className="flex h-full justify-center lg:items-center lg:p-8">
          <div className="relative h-full w-full max-w-[480px] lg:h-[min(760px,100%)] lg:max-w-[600px] lg:overflow-hidden lg:rounded-xl lg:border lg:border-line lg:bg-surface lg:shadow-sm">
            <SetupScreen />
            <Toast />
          </div>
        </div>
      )
    }
  }
  return (
    <div className="flex h-full">
      <SideNav />
      <Column wide={hasDesktopDesign(route)}>
        <CurrentScreen />
      </Column>
    </div>
  )
}

/**
 * La columna donde va cada pantalla. En el celular ocupa todo el ancho, hasta 480 px. En
 * computadora, junto a la barra lateral, llega a 672 px si la pantalla todavía está pensada
 * para el celular, para que no se estire mientras llega su diseño de computadora. Las que ya
 * lo tienen (`wide`) usan todo el ancho. Los avisos se centran sobre ella.
 */
function Column({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <div className={`relative mx-auto h-full max-w-[480px] ${wide ? 'lg:max-w-none' : 'lg:max-w-2xl'}`}>
        {children}
        <Toast />
      </div>
    </div>
  )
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
  if (route.name === 'public') {
    return (
      <div className="mx-auto h-full max-w-[480px] lg:max-w-[1080px]">
        <PublicOrderScreen key={route.slug} slug={route.slug} />
      </div>
    )
  }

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
          </ProductsProvider>
        </CatalogProvider>
      </RequestsProvider>
    </OrdersProvider>
  )
}

/** Toda la ventana. Cada parte decide su ancho: la entrada, el link para clientes y la app. */
function Screen() {
  return (
    <div className="flex h-dvh flex-col">
      <DemoNotice />
      <div className="relative min-h-0 flex-1">
        <Shell />
        <ServerWakingNotice />
      </div>
    </div>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <BrandProvider>
        <Screen />
      </BrandProvider>
    </SessionProvider>
  )
}
