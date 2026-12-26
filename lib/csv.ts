const FORMULA_START = /^[=+\-@\t\r]/
// Without the byte order mark Excel reads the accents wrong.
const BYTE_ORDER_MARK = '\uFEFF'

type Cell = string | number | null

function toCell(value: Cell) {
  const text = String(value ?? '')
  const safe = typeof value === 'string' && FORMULA_START.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export const toCsv = (rows: Cell[][]) =>
  BYTE_ORDER_MARK + rows.map((row) => row.map(toCell).join(',')).join('\r\n') + '\r\n'
