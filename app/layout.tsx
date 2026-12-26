import type { ReactNode } from 'react'

export const metadata = { title: 'Prueba de conexión' }
export const viewport = { width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: 'system-ui, sans-serif', fontSize: 20, margin: 16 }}>{children}</body>
    </html>
  )
}
