// First admin: npm run admin -- crear "Familia" "Nombre"
// Lost PIN or phone: npm run admin -- restablecer "Nombre"
import { adminClient } from '@/lib/server/pin/admin'
import { bootstrapFamily, resetAccess } from '@/lib/server/pin/members'

const USAGE = 'Uso: npm run admin -- crear "Familia" "Nombre"  |  npm run admin -- restablecer "Nombre"'

async function findAdmin(name: string) {
  const { data } = await adminClient().from('members').select('id').eq('role', 'admin').eq('display_name', name).is('removed_at', null)
  if (data?.length !== 1) throw new Error(`Se esperaba un solo admin llamado ${name}; hay ${data?.length ?? 0}.`)
  return data[0].id as string
}

async function main([command, first, second]: string[]) {
  if (command === 'crear' && first && second) {
    const { activationCode } = await bootstrapFamily(first, second)
    return console.log(`Código de activación (vence en 7 días): ${activationCode}`)
  }
  if (command === 'restablecer' && first) {
    const { activation_code } = await resetAccess(null, await findAdmin(first))
    return console.log(`Código nuevo (vence en 7 días): ${activation_code}`)
  }
  throw new Error(USAGE)
}

main(process.argv.slice(2)).catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
