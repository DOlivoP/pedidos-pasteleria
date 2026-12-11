/**
 * Por qué falló una llamada. Con el backend, cada código corresponde a un
 * estado HTTP: not-found es 404, unauthorized es 401, forbidden es 403, invalid es 400 y
 * conflict es 409 (por ejemplo, una cuenta que ya existe).
 */
export type ServiceErrorCode = 'not-found' | 'unauthorized' | 'forbidden' | 'invalid' | 'conflict' | 'unknown'

/** Error de la capa de servicios. `message` ya viene listo para mostrarse. */
export class ServiceError extends Error {
  readonly code: ServiceErrorCode

  constructor(code: ServiceErrorCode, message: string) {
    super(message)
    this.name = 'ServiceError'
    this.code = code
  }
}

/** El mensaje que ve la persona, sea cual sea el error. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ServiceError ? error.message : fallback
}
