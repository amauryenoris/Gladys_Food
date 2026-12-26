export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type Role = 'admin' | 'gestor' | 'miembro' | 'colaborador'
export type Member = { id: string; display_name: string; role: Role }
type Tokens = { access_token: string; refresh_token: string; expires_at: number }
type SignIn = Tokens & { member: Member; device_credential?: string }

export class ApiError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
  }
}

const OFFLINE = () => new ApiError('sin_conexion', 'No hay conexión. Inténtalo otra vez.')
const EXPIRED = () => new ApiError('no_autenticado', 'Tienes que entrar de nuevo.')

export function createClient(store: Store, request: typeof fetch) {
  let renewal: Promise<Tokens> | null = null

  const read = <Value>(key: string) => JSON.parse(store.getItem(key) ?? 'null') as Value | null

  async function send(path: string, init: RequestInit, token?: string) {
    const headers = new Headers(init.headers)
    if (init.body) headers.set('content-type', 'application/json')
    if (token) headers.set('authorization', `Bearer ${token}`)
    return request(`/api/v1${path}`, { ...init, headers }).catch(() => {
      throw OFFLINE()
    })
  }

  async function parse<Result>(response: Response): Promise<Result> {
    if (response.status === 204) return undefined as Result
    const body = await response.json().catch(() => null)
    if (response.ok && body) return body as Result
    throw new ApiError(body?.error?.code ?? 'error_interno', body?.error?.message ?? 'Algo falló. Inténtalo de nuevo.')
  }

  const post = <Result>(path: string, body: unknown) =>
    send(path, { method: 'POST', body: JSON.stringify(body) }).then((response) => parse<Result>(response))

  function save({ access_token, refresh_token, expires_at }: Tokens) {
    const tokens = { access_token, refresh_token, expires_at }
    store.setItem('session', JSON.stringify(tokens))
    return tokens
  }

  async function renew() {
    const session = read<Tokens>('session')
    const device = store.getItem('device')
    if (!session || !device) throw EXPIRED()
    const body = { device_credential: device, refresh_token: session.refresh_token }
    return save(await post<Tokens>('/auth/refresh', body))
  }

  // The refresh token works once, so simultaneous requests share one renewal.
  const renewOnce = () => (renewal ??= renew().finally(() => (renewal = null)))

  async function renewOrForget() {
    try {
      return await renewOnce()
    } catch (error) {
      // A lost connection says nothing about the session.
      if (error instanceof ApiError && (error.code === 'sin_conexion' || error.code === 'error_interno')) throw error
      store.removeItem('session')
      throw EXPIRED()
    }
  }

  async function authorized(path: string, init: RequestInit = {}) {
    const first = await send(path, init, read<Tokens>('session')?.access_token)
    if (first.status !== 401) return first
    const renewed = await renewOrForget()
    return send(path, init, renewed.access_token)
  }

  const api = async <Result>(path: string, init?: RequestInit) => parse<Result>(await authorized(path, init))


  function signIn(result: SignIn) {
    if (result.device_credential) store.setItem('device', result.device_credential)
    store.setItem('member', JSON.stringify(result.member))
    save(result)
    return result.member
  }

  return {
    api,
    activate: async (code: string, pin: string) => signIn(await post<SignIn>('/auth/activate', { code, pin })),
    login: async (pin: string) =>
      signIn(await post<SignIn>('/auth/login', { device_credential: store.getItem('device'), pin })),
    logout: async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
      store.removeItem('session')
    },
    member: () => read<Member>('member'),
    hasDevice: () => store.getItem('device') !== null,
    hasSession: () => store.getItem('session') !== null,
  }
}
