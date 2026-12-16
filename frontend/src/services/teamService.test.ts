import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentSession, requestLoginCode, verifyCode } from './authService'
import { readStoredProducts, updateProduct } from './productsService'
import { writeSession } from './session'
import { addMember, changeRole, getTeam, LAST_OWNER, removeMember } from './teamService'

async function signIn(email: string) {
  const { demoCode } = await requestLoginCode(email)
  return verifyCode(email, demoCode!)
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('roles en modo muestra', () => {
  it('Ana es la dueña y Luis del equipo', async () => {
    expect((await signIn('ana@ejemplo.com')).user.role).toBe('owner')
    expect((await signIn('luis@ejemplo.com')).user.role).toBe('staff')
  })

  it('solo la dueña cambia los productos', async () => {
    await signIn('luis@ejemplo.com')
    const [product] = readStoredProducts()
    await expect(updateProduct(product.id, product)).rejects.toMatchObject({ code: 'forbidden', message: 'Solo un admin de la pastelería puede hacer esto.' })
    await signIn('ana@ejemplo.com')
    await expect(updateProduct(product.id, product)).resolves.toBeDefined()
  })
})

describe('teamService', () => {
  it('la dueña ve el equipo con correos; el resto, sin ellos', async () => {
    await signIn('ana@ejemplo.com')
    expect(await getTeam()).toEqual([
      { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', you: true },
      { id: 'luis', name: 'Luis', email: 'luis@ejemplo.com', role: 'staff', you: false },
    ])
    await signIn('luis@ejemplo.com')
    expect((await getTeam()).map((m) => m.email)).toEqual([null, null])
  })

  it('agrega a alguien que luego entra con su código', async () => {
    await signIn('ana@ejemplo.com')
    const marta = await addMember({ name: ' Marta ', email: ' Marta@Ejemplo.com ', role: 'staff' })
    expect(marta).toMatchObject({ name: 'Marta', email: 'marta@ejemplo.com', role: 'staff' })
    await expect(addMember({ name: 'Luis', email: 'luis@ejemplo.com', role: 'staff' })).rejects.toMatchObject({ code: 'conflict' })
    await expect(addMember({ name: 'Pepe', email: '55 1234 5678', role: 'staff' })).rejects.toMatchObject({ code: 'invalid' })
    expect((await signIn('marta@ejemplo.com')).user).toMatchObject({ name: 'Marta', role: 'staff' })
  })

  it('nunca deja a la pastelería sin dueña', async () => {
    await signIn('ana@ejemplo.com')
    await expect(changeRole('ana', 'staff')).rejects.toMatchObject({ code: 'conflict', message: LAST_OWNER })
    await changeRole('luis', 'owner')
    await expect(changeRole('ana', 'staff')).resolves.toMatchObject({ role: 'staff' })
  })

  it('el resto del equipo no puede cambiarlo', async () => {
    await signIn('luis@ejemplo.com')
    await expect(addMember({ name: 'Marta', email: 'marta@ejemplo.com', role: 'staff' })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(removeMember('ana')).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('quitar a alguien cierra su sesión y ya no puede pedir código', async () => {
    const luis = await signIn('luis@ejemplo.com')
    await signIn('ana@ejemplo.com')
    await expect(removeMember('ana')).rejects.toMatchObject({ code: 'conflict' })
    await removeMember('luis')
    expect((await getTeam()).map((m) => m.name)).toEqual(['Ana'])
    await expect(requestLoginCode('luis@ejemplo.com')).rejects.toMatchObject({ code: 'not-found' })

    // Con la sesión que Luis ya tenía abierta en su celular.
    writeSession(luis)
    expect(await getCurrentSession()).toBeNull()

    // Si la dueña lo vuelve a agregar, regresa con su misma cuenta.
    await signIn('ana@ejemplo.com')
    expect(await addMember({ name: 'Luis Pérez', email: 'luis@ejemplo.com', role: 'staff' })).toMatchObject({ id: 'luis', name: 'Luis Pérez' })
  })

  it('las cuentas guardadas cuando se entraba con teléfono toman el correo de ejemplo', async () => {
    window.localStorage.setItem(
      'pedidos.accounts.v1',
      JSON.stringify([
        { id: 'ana', name: 'Ana', email: 'ana@ejemplo.com', phone: null, role: 'owner' },
        { id: 'luis', name: 'Luis', email: null, phone: '5512345678', role: 'staff' },
      ]),
    )
    expect((await signIn('luis@ejemplo.com')).user).toMatchObject({ id: 'luis', role: 'staff' })
  })
})

describe('teamService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({ token: 'jwt-de-prueba', user: { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'owner', hasPassword: false } })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('manda el correo limpio y convierte el 403 en forbidden', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'm1', name: 'Marta', email: 'marta@ejemplo.com', role: 'staff', you: false }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Solo un admin de la pastelería puede hacer esto.' }), { status: 403 }))
    vi.stubGlobal('fetch', fetchMock)

    await addMember({ name: ' Marta ', email: ' Marta@Ejemplo.com ', role: 'staff' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/team')
    expect(JSON.parse(init.body)).toEqual({ name: 'Marta', email: 'marta@ejemplo.com', role: 'staff' })

    await expect(removeMember('m1')).rejects.toMatchObject({ code: 'forbidden' })
  })
})
