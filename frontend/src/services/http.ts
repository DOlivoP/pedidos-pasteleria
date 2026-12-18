import { isDemo } from './demo'
import { ServiceError, type ServiceErrorCode } from './errors'
import { readSession } from './session'
import { trackServerWait } from './serverWait'

/*
  Cliente HTTP para la API. Convierte las respuestas de error (ProblemDetail, con un
  "detail" en español) en ServiceError, el mismo error que ya usan las pantallas.
*/

/** Si hay API configurada. Sin ella, y siempre en la demo, los servicios usan los datos de ejemplo. */
export function isApiEnabled(): boolean {
  return !isDemo() && Boolean(import.meta.env.VITE_API_URL)
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type Options = {
  /**
   * false para el link de clientes: nunca manda el token. Si alguien del equipo abre el link con
   * una sesión vencida, Spring Security rechazaría el token aunque la ruta sea pública.
   */
  auth?: boolean
}

/**
 * Manda una petición y regresa el JSON de la respuesta. Un FormData (para subir fotos) se manda
 * tal cual: el navegador escribe el Content-Type multipart con su separador. Una respuesta 204
 * no trae cuerpo y regresa undefined.
 */
export async function apiRequest<T>(method: Method, path: string, body?: unknown, options: Options = {}): Promise<T> {
  const response = await send(method, path, body, options)
  if (response.status === 204) return undefined as T
  // La API siempre responde JSON. Otra cosa (por ejemplo, una página HTML del hosting mientras la API
  // despierta) no se puede leer como datos.
  if (!response.headers.get('Content-Type')?.includes('json')) {
    throw new ServiceError('unknown', 'El servidor todavía está despertando. Vuelve a intentarlo en un momento.')
  }
  return (await response.json()) as T
}

/** Pide un archivo, como una foto, y regresa sus bytes. */
export async function apiBlob(path: string, options: Options = {}): Promise<Blob> {
  return (await send('GET', path, undefined, options)).blob()
}

async function send(method: Method, path: string, body: unknown, { auth = true }: Options): Promise<Response> {
  const headers: Record<string, string> = {}
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  // El JWT de quien entró. La API lo revisa en cada petición; si venció, responde 401.
  const token = auth ? readSession()?.token : undefined
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    // trackServerWait avisa si la API tarda, por ejemplo mientras despierta en el hosting.
    response = await trackServerWait(
      fetch(`${import.meta.env.VITE_API_URL}${path}`, {
        method,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      }),
    )
  } catch {
    // fetch solo falla así cuando no hubo respuesta: sin internet o con el servidor apagado.
    throw new ServiceError('unknown', 'No hay conexión con el servidor. Revisa tu internet y vuelve a intentarlo.')
  }
  if (response.ok) return response
  throw await toServiceError(response)
}

const CODES: Record<number, ServiceErrorCode> = {
  400: 'invalid',
  401: 'unauthorized',
  // Tiene sesión, pero su rol no alcanza: por ejemplo, alguien del equipo que intenta cambiar los precios.
  403: 'forbidden',
  404: 'not-found',
  409: 'conflict',
  // La foto pesa más de lo que acepta el servidor.
  413: 'invalid',
  429: 'invalid',
}

const FALLBACK_MESSAGES: Record<ServiceErrorCode, string> = {
  invalid: 'Revisa los datos.',
  unauthorized: 'Tu sesión terminó. Vuelve a entrar.',
  forbidden: 'Solo un admin de la pastelería puede hacer esto.',
  'not-found': 'No encontramos lo que buscas.',
  conflict: 'Alguien más hizo un cambio. Recarga y vuelve a intentarlo.',
  unknown: 'Algo salió mal. Vuelve a intentarlo.',
}

async function toServiceError(response: Response): Promise<ServiceError> {
  const code = CODES[response.status] ?? 'unknown'
  let detail: unknown
  try {
    detail = ((await response.json()) as { detail?: unknown }).detail
  } catch {
    // La respuesta no era JSON (por ejemplo, un proxy que regresó HTML).
  }
  return new ServiceError(code, typeof detail === 'string' && detail ? detail : FALLBACK_MESSAGES[code])
}
