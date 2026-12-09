import { DemoShowcase } from './components/DemoShowcase'
import { CloseIcon } from './components/icons'
import marmol from './assets/marmol-rosa.jpg'
import { firebase } from './firebase'
import { LogoFull } from './components/Logo'
import { useRoute } from './router'
import { CalendarScreen } from './screens/CalendarScreen'
import { LoginScreen } from './screens/LoginScreen'
import { OrderDetailScreen } from './screens/OrderDetailScreen'
import { OrderFormScreen } from './screens/OrderFormScreen'
import { SearchScreen } from './screens/SearchScreen'
import { TodayScreen } from './screens/TodayScreen'
import { useOrders, useSession } from './store/context'
import { OrdersProvider } from './store/OrdersProvider'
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
      return <OrderFormScreen key={`nuevo-${route.day ?? ''}`} day={route.day} />
    case 'search':
      return <SearchScreen initialQuery={route.q} />
  }
}

/** Aviso arriba de la pantalla cuando algo no se pudo guardar. */
function WriteErrorToast() {
  const { writeError, clearWriteError } = useOrders()
  if (!writeError) return null
  return (
    <div role="alert" className="absolute inset-x-3 top-3 z-10 flex items-start gap-2 rounded-md bg-sin-pago px-4 py-3 text-etiqueta font-normal text-white shadow-lg">
      <span className="grow">{writeError}</span>
      <button type="button" aria-label="Cerrar aviso" onClick={clearWriteError} className="-m-2 inline-flex size-10 shrink-0 items-center justify-center">
        <CloseIcon size={18} />
      </button>
    </div>
  )
}

function Shell() {
  const { status } = useSession()

  if (status === 'checking') {
    return (
      <div className="flex h-full items-center justify-center" aria-busy="true">
        <LogoFull />
      </div>
    )
  }
  if (status === 'signed-out') return <LoginScreen />

  // Los pedidos se cargan solo con la sesión abierta (Firebase no los deja ver sin ella).
  return (
    <OrdersProvider>
      <CurrentScreen />
      <WriteErrorToast />
    </OrdersProvider>
  )
}

/** La app tal cual, del ancho de un celular. */
function Screen() {
  return (
    <div className="relative mx-auto h-dvh max-w-[480px]">
      <Shell />
    </div>
  )
}

/**
 * En el modo muestra, en computadora la app se ve dentro de un marco de celular
 * con un panel que explica el proyecto. En el celular se ve igual que siempre.
 */
function DemoLayout() {
  return (
    <div className="lg:flex lg:min-h-dvh lg:py-6 lg:items-center lg:justify-center lg:gap-16 lg:px-10">
      <DemoShowcase />
      <div
        className="bg-cover bg-center lg:h-[min(844px,calc(100dvh-48px))] lg:w-[410px] lg:shrink-0 lg:overflow-hidden lg:rounded-[52px] lg:border-[10px] lg:border-tinta lg:shadow-2xl lg:*:h-full"
        style={{ backgroundImage: `url(${marmol})` }}
      >
        <Screen />
      </div>
    </div>
  )
}

export default function App() {
  return <SessionProvider>{firebase ? <Screen /> : <DemoLayout />}</SessionProvider>
}
