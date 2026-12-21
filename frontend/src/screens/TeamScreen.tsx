import { useEffect, useState } from 'react'
import { ListSkeleton, LoadError } from '../components/states'
import { BackHeader, Card, Choice, Field, FormSection, PrimaryButton, SecondaryButton, TextInput } from '../components/ui'
import { errorMessage } from '../services/errors'
import * as teamService from '../services/teamService'
import type { TeamMember } from '../services/teamService'
import { useSession } from '../store/context'
import type { Role } from '../types/user'

const ROLE_LABELS: Record<Role, string> = { owner: 'Admin', staff: 'Equipo' }

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'staff', label: 'Equipo' },
  { value: 'owner', label: 'Admin' },
]

/**
 * Equipo: quién trabaja en la pastelería y con qué rol. Todos lo ven; solo la dueña agrega,
 * cambia el rol o quita a alguien.
 */
export function TeamScreen() {
  const { user, refreshUser } = useSession()
  const isOwner = user?.role === 'owner'
  const [team, setTeam] = useState<TeamMember[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string>()

  useEffect(() => {
    let cancelled = false
    teamService.getTeam().then(
      (found) => !cancelled && setTeam(found),
      (e) => {
        console.error('No se pudo cargar el equipo', e)
        if (!cancelled) setFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  async function run(id: string, action: () => Promise<void>) {
    setError('')
    setBusyId(id)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e, 'No pudimos guardar el cambio. Intenta otra vez.'))
    } finally {
      setBusyId(undefined)
    }
  }

  const toggleRole = (member: TeamMember) =>
    run(member.id, async () => {
      const updated = await teamService.changeRole(member.id, member.role === 'owner' ? 'staff' : 'owner')
      setTeam((list) => list?.map((m) => (m.id === updated.id ? updated : m)))
      // Si cambió su propio rol, la app tiene que saberlo para mostrar u ocultar lo de la dueña.
      // La lista también se vuelve a pedir, porque los correos solo se le muestran a la dueña.
      if (member.you) {
        await refreshUser()
        setAttempt((n) => n + 1)
      }
    })

  const remove = (member: TeamMember) => {
    if (!window.confirm(`¿Quitar a ${member.name} del equipo? Ya no podrá entrar. Sus pedidos y pagos conservan su nombre.`)) return
    void run(member.id, async () => {
      await teamService.removeMember(member.id)
      setTeam((list) => list?.filter((m) => m.id !== member.id))
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <BackHeader title="Equipo" fallback="/ajustes" />
      <main className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-2 pb-6 *:shrink-0">
        {!team ? (
          failed ? (
            <LoadError
              title="No pudimos cargar tu equipo"
              onRetry={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            />
          ) : (
            <ListSkeleton label="Cargando el equipo…" />
          )
        ) : (
          <>
            {error && (
              <p role="alert" className="rounded-md bg-unpaid-soft px-3 py-2 text-label font-bold text-unpaid">
                {error}
              </p>
            )}
            <ul aria-label="Personas del equipo" className="overflow-hidden rounded-lg border border-line bg-surface">
              {team.map((member, index) => (
                <li key={member.id} className={`flex flex-col gap-2 px-4 py-3 ${index > 0 ? 'border-t border-line' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold break-words">
                        {member.name}
                        {member.you && <span className="font-normal text-ink-muted"> (tú)</span>}
                      </div>
                      {member.email && <div className="text-caption break-all text-ink-muted">{member.email}</div>}
                    </div>
                    <span
                      className={`shrink-0 rounded-pill px-2.5 py-1 text-caption font-bold ${member.role === 'owner' ? 'bg-primary-soft text-primary-ink' : 'bg-muted text-ink-muted'}`}
                    >
                      {ROLE_LABELS[member.role]}
                    </span>
                  </div>
                  {isOwner && (
                    <div className="flex gap-2">
                      <SecondaryButton type="button" disabled={busyId === member.id} onClick={() => void toggleRole(member)} className="h-10 flex-1 basis-0">
                        {member.role === 'owner' ? 'Quitar como admin' : 'Hacer admin'}
                      </SecondaryButton>
                      {!member.you && (
                        <SecondaryButton
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() => remove(member)}
                          className="h-10 flex-1 basis-0 text-unpaid"
                        >
                          Quitar del equipo
                        </SecondaryButton>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {isOwner ? (
              <AddMemberForm onAdded={(member) => setTeam((list) => [...(list ?? []), member])} />
            ) : (
              <Card>
                <p className="text-label font-normal text-ink-muted">Solo el administrador puede agregar o quitar personas y cambiar su rol.</p>
              </Card>
            )}
          </>
        )}
      </main>
    </div>
  )
}

function AddMemberForm({ onAdded }: { onAdded: (member: TeamMember) => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('staff')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [added, setAdded] = useState('')

  async function submit() {
    if (saving) return
    setError('')
    setAdded('')
    setSaving(true)
    try {
      const member = await teamService.addMember({ name, email, role })
      onAdded(member)
      setAdded(`Agregamos a ${member.name}. Avísale que ya puede entrar con su correo.`)
      setName('')
      setEmail('')
      setRole('staff')
    } catch (e) {
      setError(errorMessage(e, 'No pudimos agregar a esa persona. Intenta otra vez.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <FormSection title="Agregar a alguien">
        <Field label="Nombre" htmlFor="equipo-nombre">
          <TextInput id="equipo-nombre" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Correo" htmlFor="equipo-correo" hint="Con este correo entra a la cuenta. No le mandamos aviso: díselo tú.">
          <TextInput
            id="equipo-correo"
            type="email"
            inputMode="email"
            value={email}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Choice label="Rol" value={role} options={ROLE_OPTIONS} onChange={setRole} hint="El administrador también cambia productos, precios y el equipo." />
        <div aria-live="polite">
          {error && <p className="text-label font-bold text-unpaid">{error}</p>}
          {added && <p className="text-label text-paid">{added}</p>}
        </div>
        <PrimaryButton type="submit" disabled={saving}>
          {saving ? 'Agregando…' : 'Agregar al equipo'}
        </PrimaryButton>
      </FormSection>
    </form>
  )
}
