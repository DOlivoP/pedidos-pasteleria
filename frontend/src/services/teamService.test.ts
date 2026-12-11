import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentSession, requestLoginCode, verifyCode } from './authService'
import { getPriceList, updatePriceList } from './pricesService'
import { writeSession } from './session'
import { addMember, changeRole, getTeam, LAST_OWNER, removeMember } from './teamService'

async function signIn(contact: string) {
  const { demoCode } = await requestLoginCode(contact)
  return verifyCode(contact, demoCode!)
}

beforeEach(() => {
  window.localStorage.clear()
})

describe('roles en modo muestra', () => {
  it('Ana es la dueña y Luis del equipo', async () => {
    expect((await signIn('ana@ejemplo.com')).user.role).toBe('owner')
    expect((await signIn('5512345678')).user.role).toBe('staff')
  })

  it('solo la dueña guarda los precios', async () => {
    await signIn('5512345678')
    const list = await getPriceList()
    await expect(updatePriceList(list)).rejects.toMatchObject({
      code: 'forbidden',
      message: 'Solo la dueña de la pastelería puede hacer esto.',
    })
    await signIn('ana@ejemplo.com')
    await expect(updatePriceList(list)).resolves.toBeDefined()
  })
})

describe('teamService', () => {
  it('la dueña ve el equipo con contactos; el resto, sin ellos', async () => {
    await signIn('ana@ejemplo.com')
    expect(await getTeam()).toEqual([
      {
        id: 'ana',
        name: 'Ana',
        contact: 'ana@ejemplo.com',
        role: 'owner',
        you: true,
      },
      {
        id: 'luis',
        name: 'Luis',
        contact: '55 1234 5678',
        role: 'staff',
        you: false,
      },
    ])
    await signIn('5512345678')
    expect((await getTeam()).map((m) => m.contact)).toEqual([null, null])
  })

  it('agrega a alguien que luego entra con su código', async () => {
    await signIn('ana@ejemplo.com')
    const marta = await addMember({
      name: ' Marta ',
      contact: '55 9999 8888',
      role: 'staff',
    })
    expect(marta).toMatchObject({
      name: 'Marta',
      contact: '55 9999 8888',
      role: 'staff',
    })
    await expect(addMember({ name: 'Luis', contact: '5512345678', role: 'staff' })).rejects.toMatchObject({ code: 'conflict' })
    expect((await signIn('5599998888')).user).toMatchObject({
      name: 'Marta',
      role: 'staff',
    })
  })

  it('nunca deja a la pastelería sin dueña', async () => {
    await signIn('ana@ejemplo.com')
    await expect(changeRole('ana', 'staff')).rejects.toMatchObject({
      code: 'conflict',
      message: LAST_OWNER,
    })
    await changeRole('luis', 'owner')
    await expect(changeRole('ana', 'staff')).resolves.toMatchObject({
      role: 'staff',
    })
  })

  it('el resto del equipo no puede cambiarlo', async () => {
    await signIn('5512345678')
    await expect(addMember({ name: 'Marta', contact: 'marta@ejemplo.com', role: 'staff' })).rejects.toMatchObject({ code: 'forbidden' })
    await expect(removeMember('ana')).rejects.toMatchObject({
      code: 'forbidden',
    })
  })

  it('quitar a alguien cierra su sesión y ya no puede pedir código', async () => {
    const luis = await signIn('5512345678')
    await signIn('ana@ejemplo.com')
    await expect(removeMember('ana')).rejects.toMatchObject({
      code: 'conflict',
    })
    await removeMember('luis')
    expect((await getTeam()).map((m) => m.name)).toEqual(['Ana'])
    await expect(requestLoginCode('5512345678')).rejects.toMatchObject({
      code: 'not-found',
    })

    // Con la sesión que Luis ya tenía abierta en su celular.
    writeSession(luis)
    expect(await getCurrentSession()).toBeNull()

    // Si la dueña lo vuelve a agregar, regresa con su misma cuenta.
    await signIn('ana@ejemplo.com')
    expect(
      await addMember({
        name: 'Luis Pérez',
        contact: '5512345678',
        role: 'staff',
      }),
    ).toMatchObject({ id: 'luis', name: 'Luis Pérez' })
  })
})

describe('teamService con la API', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_URL', '/api')
    writeSession({
      token: 'jwt-de-prueba',
      user: { id: 'u1', name: 'Ana', role: 'owner' },
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('manda el contacto limpio y convierte el 403 en forbidden', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'm1',
            name: 'Marta',
            contact: '55 9999 8888',
            role: 'staff',
            you: false,
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            detail: 'Solo la dueña de la pastelería puede hacer esto.',
          }),
          { status: 403 },
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    await addMember({
      name: ' Marta ',
      contact: '55 9999 8888',
      role: 'staff',
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/team')
    expect(JSON.parse(init.body)).toEqual({
      name: 'Marta',
      contact: '5599998888',
      role: 'staff',
    })

    await expect(removeMember('m1')).rejects.toMatchObject({
      code: 'forbidden',
    })
  })
})
