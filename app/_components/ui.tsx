import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

const BUTTON_STYLES = {
  primary: 'bg-leaf text-white',
  soft: 'bg-leaf-pale text-leaf',
  plain: 'border border-edge bg-sheet',
  quiet: 'text-muted underline underline-offset-4',
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTON_STYLES }

export function Button({ look = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`min-h-12 rounded-xl px-4 font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 ${BUTTON_STYLES[look]} ${className}`}
      {...props}
    />
  )
}

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-soft">{label}</span>
      <input className="min-h-12 w-full rounded-xl border border-edge bg-sheet px-4" {...props} />
    </label>
  )
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: Record<string, string> }

export function Select({ label, options, ...props }: SelectProps) {
  return (
    <label className="block">
      <span className="mb-1 block text-soft">{label}</span>
      <select className="min-h-12 w-full rounded-xl border border-edge bg-sheet px-3" {...props}>
        {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  )
}

export function Notice({ tone = 'error', children }: { tone?: 'error' | 'success'; children: ReactNode }) {
  if (!children) return null
  const style = tone === 'error' ? 'bg-alert-pale text-alert' : 'bg-leaf-pale text-leaf'
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl p-4 font-semibold ${style}`}>{children}</p>
}

export const Title = ({ children, detail }: { children: ReactNode; detail?: string }) => (
  <header className="pt-4">
    <h1 className="font-title text-3xl font-semibold">{children}</h1>
    {detail && <p className="mt-1 text-soft">{detail}</p>}
  </header>
)

export const Welcome = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="pt-10">
    <p className="font-title text-xl text-leaf">Comida para la abuela</p>
    <Title>{title}</Title>
    <div className="mt-6 space-y-4">{children}</div>
  </main>
)
