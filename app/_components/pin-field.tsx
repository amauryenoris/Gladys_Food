import { Field } from './ui'

const PIN_LENGTH = 6

export const PinField = ({ label, value, onChange }: { label: string; value: string; onChange: (pin: string) => void }) => (
  <Field
    label={label}
    type="password"
    inputMode="numeric"
    autoComplete="off"
    maxLength={PIN_LENGTH}
    pattern={`\\d{${PIN_LENGTH}}`}
    title="6 números"
    required
    value={value}
    onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
  />
)
