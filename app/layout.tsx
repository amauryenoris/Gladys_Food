import type { ReactNode } from 'react'
import './globals.css'

export const metadata = { title: 'Comida para la abuela' }
export const viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="mx-auto max-w-md px-4 pb-12">{children}</body>
    </html>
  )
}
