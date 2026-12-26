import { hash, verify } from '@node-rs/argon2'

const isSequence = (pin: string, step: number) =>
  [...pin].every((digit, index) => index === 0 || Number(digit) === (Number(pin[index - 1]) + step + 10) % 10)

const isRepeatedBlock = (pin: string) => /^(\d{1,3})\1+$/.test(pin)

export const isObviousPin = (pin: string) => isRepeatedBlock(pin) || isSequence(pin, 1) || isSequence(pin, -1)

// Argon2id is the library default.
export const hashPin = (pin: string) => hash(pin)

export const verifyPin = (pinHash: string, pin: string) => verify(pinHash, pin)
