import { createHash, randomBytes } from 'node:crypto'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const CODE_LENGTH = 16
const DEVICE_BYTES = 32
const CODE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

export function createActivationCode() {
  const characters = Array.from(randomBytes(CODE_LENGTH), (byte) => ALPHABET[byte % ALPHABET.length])
  return characters.join('').match(/.{4}/g)!.join('-')
}

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
}

export const createDeviceCredential = () => randomBytes(DEVICE_BYTES).toString('base64url')

export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex')

export function issueCode() {
  const code = createActivationCode()
  return {
    code,
    hash: hashSecret(normalizeCode(code)),
    expiresAt: new Date(Date.now() + CODE_LIFETIME_MS).toISOString(),
  }
}
