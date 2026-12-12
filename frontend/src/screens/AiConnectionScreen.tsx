import { useEffect, useState } from 'react'
import { AlertIcon, CopyIcon } from '../components/icons'
import { FormSection } from '../components/OrderFields'
import { ListSkeleton, StateMessage } from '../components/states'
import { BackHeader, Card, PrimaryButton, SecondaryButton } from '../components/ui'
import * as connectionService from '../services/connectionService'
import type { ConnectionKey } from '../services/connectionService'
import { errorMessage } from '../services/errors'
import { formatLongDate, formatTime } from '../utils/dates'

const EXAMPLES = [
  '¿Qué pedidos tengo el sábado?',
  '¿Quién me debe dinero esta semana?',
  'Te pego un chat de WhatsApp con un cliente: cotízalo y crea el pedido.',
]

/**
 * Conectar con IA: la dueña crea la llave con la que Claude, u otro asistente compatible con MCP,
 * consulta y captura pedidos de su pastelería.
 */
export function AiConnectionScreen() {
  // undefined: cargando. null: no tiene llave.
  const [current, setCurrent] = useState<ConnectionKey | null>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const serverUrl = connectionService.mcpServerUrl()

  useEffect(() => {
    let cancelled = false
    connectionService.getConnectionKey().then(
      (found) => !cancelled && setCurrent(found),
      (e) => {
        console.error('No se pudo cargar la llave de conexión', e)
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e, 'No pudimos guardar el cambio. Intenta otra vez.'))
    } finally {
      setBusy(false)
    }
  }

  const create = () => {
    if (current && !window.confirm('¿Crear una llave nueva? La anterior deja de servir y tendrás que pegar la nueva en tu asistente.')) return
    void run(async () => setCurrent(await connectionService.createConnectionKey()))
  }

  const revoke = () => {
    if (!window.confirm('¿Borrar la llave? El asistente conectado ya no podrá ver ni crear pedidos.')) return
    void run(async () => {
      await connectionService.revokeConnectionKey()
      setCurrent(null)
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Conectar con IA" fallback="/ajustes" />
      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        <p className="text-ink-muted">
          Conecta Claude, o cualquier asistente compatible con MCP, para preguntarle por tus pedidos o pedirle que capture uno a partir de un chat
          con tu cliente. Usa la cuenta de IA que ya tengas; la app no cobra nada extra.
        </p>

        {current === undefined ? (
          failed ? (
            <StateMessage
              icon={<AlertIcon size={24} />}
              tone="danger"
              title="No pudimos cargar tu llave"
              action={
                <SecondaryButton
                  type="button"
                  onClick={() => {
                    setFailed(false)
                    setAttempt((n) => n + 1)
                  }}
                >
                  Intentar de nuevo
                </SecondaryButton>
              }
            >
              Puede ser el internet. Vuelve a intentarlo.
            </StateMessage>
          ) : (
            <ListSkeleton label="Cargando tu llave…" rows={2} />
          )
        ) : (
          <>
            {error && (
              <p role="alert" className="rounded-md bg-unpaid-soft px-3 py-2 text-label font-bold text-unpaid">
                {error}
              </p>
            )}

            <FormSection title="Tu llave">
              {!serverUrl && (
                <p className="rounded-md bg-muted px-3 py-2 text-caption">
                  Estás en el modo muestra: la llave es de ejemplo y no conecta nada. Funciona en la app conectada a la API.
                </p>
              )}
              {current === null ? (
                <Card>
                  <div className="text-ink-muted">Todavía no tienes una llave.</div>
                  <PrimaryButton type="button" onClick={create} disabled={busy}>
                    {busy ? 'Creando…' : 'Crear llave'}
                  </PrimaryButton>
                </Card>
              ) : (
                <Card>
                  {current.key ? (
                    <>
                      <div className="font-bold">Copia tu llave ahora</div>
                      <div className="text-caption text-ink-muted">Por seguridad, no la volverás a ver. Si la pierdes, crea otra.</div>
                      <CopyValue value={current.key} label="Copiar llave" />
                    </>
                  ) : (
                    <>
                      <div className="font-bold">
                        Llave que empieza con <span className="font-mono">{current.keyPrefix}</span>
                      </div>
                      <div className="text-caption text-ink-muted">{usageText(current)}</div>
                    </>
                  )}
                  <div className="flex gap-2">
                    <SecondaryButton type="button" onClick={create} disabled={busy} className="flex-1">
                      Crear otra
                    </SecondaryButton>
                    <SecondaryButton type="button" onClick={revoke} disabled={busy} className="flex-1 text-unpaid">
                      Borrar llave
                    </SecondaryButton>
                  </div>
                </Card>
              )}
            </FormSection>

            {serverUrl && (
              <FormSection title="Cómo conectarla en Claude">
                <ol className="flex list-decimal flex-col gap-2 pl-5">
                  <li>En claude.ai, abre Configuración, luego Conectores, y agrega un conector personalizado.</li>
                  <li>
                    Pega esta dirección del servidor:
                    <CopyValue value={serverUrl} label="Copiar dirección" />
                  </li>
                  <li>
                    Para entrar, escoge la llave (API key) enviada como Authorization: Bearer y pega tu llave. Si en su lugar te pide encabezados, agrega
                    Authorization con el valor Bearer, un espacio y tu llave.
                  </li>
                </ol>
              </FormSection>
            )}

            <FormSection title="Qué le puedes pedir">
              <ul className="flex list-disc flex-col gap-1 pl-5">
                {EXAMPLES.map((example) => (
                  <li key={example}>{example}</li>
                ))}
              </ul>
              <p className="text-caption text-ink-muted">
                Puede ver tus pedidos, lo que falta por cobrar y las solicitudes nuevas, cotizar con tu lista de precios y crear pedidos. No puede
                borrar ni cambiar pedidos que ya existen.
              </p>
            </FormSection>
          </>
        )}
      </main>
    </div>
  )
}

/** "Creada el viernes 2 de octubre. Usada por última vez el …" */
function usageText(key: ConnectionKey): string {
  const created = `Creada el ${formatLongDate(new Date(key.createdAt))}.`
  if (!key.lastUsedAt) return `${created} Todavía no se ha usado.`
  const used = new Date(key.lastUsedAt)
  // Sin punto final: la hora ya termina en "p. m."
  return `${created} Usada por última vez el ${formatLongDate(used)} a las ${formatTime(used)}`
}

/** Un valor para copiar, a la vista por si el portapapeles no deja. */
function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Cópialo:', value)
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      <div className="rounded-md bg-muted px-3 py-2 font-mono text-label font-normal break-all">{value}</div>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex h-11 items-center justify-center gap-2 rounded-md border-[1.5px] border-line-strong bg-surface text-label text-ink"
      >
        <CopyIcon size={18} />
        <span aria-live="polite">{copied ? 'Copiado' : label}</span>
      </button>
    </div>
  )
}
