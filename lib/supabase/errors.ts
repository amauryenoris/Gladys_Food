import { AppError, isErrorCode } from '@/lib/errors'

type DatabaseError = { code?: string; message: string; details?: string | null }

const RAISED_BY_FUNCTION = 'P0001'
const FOREIGN_KEY_VIOLATION = '23503'

export function toAppError(error: DatabaseError) {
  if (error.code === FOREIGN_KEY_VIOLATION) return new AppError('datos_invalidos')
  if (error.code !== RAISED_BY_FUNCTION || !isErrorCode(error.message)) {
    return new Error(`database error ${error.code}`)
  }
  if (error.message === 'ya_reservado') return new AppError('ya_reservado', `Ya lo reservó ${error.details}.`)
  return new AppError(error.message)
}

export function unwrap<Data>({ data, error }: { data: Data; error: DatabaseError | null }) {
  if (error) throw toAppError(error)
  return data
}
