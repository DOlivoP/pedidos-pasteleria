import { ServiceError, type ServiceErrorCode } from './errors'
import { readSession } from './session'

/*
  Cliente HTTP para la API. Convierte las respuestas de error (ProblemDetail, con un
  "detail" en español) en ServiceError, el mismo error que ya usan las pantallas.
*/

/** Si hay API configurada. Sin ella, los servicios usan los datos de ejemplo. */
export function isApiEnabled(): boolean {
  return Boolean(import.meta.env.VITE_API_URL)
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

type Options = {
  /**
   * false para el link de clientes: nunca manda el token. Si alguien del equipo abre el link con
   * una sesión vencida, Spring Security rechazaría el token aunque la ruta sea pública.
   */
  auth?: boolean
}

export async function apiRequest<T>(method: Method, path: string, body?: unknown, { auth = true }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  // El JWT de quien entró. La API lo revisa en cada petición; si venció, responde 401.
  const token = auth ? readSession()?.token : undefined
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    // fetch solo falla así cuando no hubo respuesta: sin internet o con el servidor apagado.
    throw new ServiceError('unknown', 'No hay conexión con el servidor. Revisa tu internet y vuelve a intentarlo.')
  }
  if (response.ok) return (await response.json()) as T
  throw await toServiceError(response)
}

const CODES: Record<number, ServiceErrorCode> = {
  400: 'invalid',
  401: 'unauthorized',
  404: 'not-found',
  409: 'conflict',
  429: 'invalid',
}

const FALLBACK_MESSAGES: Record<ServiceErrorCode, string> = {
  invalid: 'Revisa los datos.',
  unauthorized: 'Tu sesión terminó. Vuelve a entrar.',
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
