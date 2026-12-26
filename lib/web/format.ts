const pad = (value: number) => String(value).padStart(2, '0')

// Dates are read and written in the time of the phone.
export const dayOf = (value: string | Date) => {
  const date = new Date(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const shiftMonth = (month: string, steps: number) => {
  const [year, number] = month.split('-').map(Number)
  return dayOf(new Date(year, number - 1 + steps, 1)).slice(0, 7)
}

export const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' }).format(new Date(`${month}-15T12:00:00`))

export const dayLabel = (value: string) =>
  new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long' }).format(new Date(value))

export const inviteMessage = (name: string, code: string, origin: string) =>
  `Hola ${name}. Para entrar en "Comida para la abuela":\n1. Abre ${origin}/activar\n2. Escribe este código: ${code}\n3. Elige un PIN de 6 números.\nEl código vence en 7 días y sirve una sola vez.`
