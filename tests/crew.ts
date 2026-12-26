import { POST as createMember } from '@/app/api/v1/members/route'
import { activateCode, call, createFamily } from './helpers'

export type Person = { id: string; token: string }

export async function addPerson(adminToken: string, role: string, name = role): Promise<Person> {
  const created = await call(createMember, { token: adminToken, body: { display_name: name, role } })
  const session = await activateCode(created.body.activation_code)
  return { id: created.body.member.id, token: session.access_token }
}

export async function createCrew() {
  const family = await createFamily()
  const session = await activateCode(family.activationCode)
  const admin = { id: family.memberId, token: session.access_token }
  return {
    familyId: family.familyId,
    admin,
    gestor: await addPerson(admin.token, 'gestor', 'Mamá'),
    miembro: await addPerson(admin.token, 'miembro', 'Tío'),
    colaborador: await addPerson(admin.token, 'colaborador', 'Prima'),
  }
}
