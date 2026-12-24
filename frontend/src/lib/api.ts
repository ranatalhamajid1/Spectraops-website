export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export interface StaffUser {
  id: number
  username: string
  fullName: string
  role: string
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
type Refreshed = { accessToken: string; user: StaffUser }

// Kept in memory only. The longer-lived session key is in a cookie that
// scripts can't read.
let accessToken: string | null = null
export const setAccessToken = (token: string | null) => {
  accessToken = token
}

async function send(path: string, method: Method, body?: unknown) {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('We couldn’t reach the server. Check your connection and try again.', 0)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new ApiError(data?.error ?? 'The server didn’t answer properly. Try again in a minute.', response.status)
  return data
}

export function api<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  return send(path, method, body)
}

let refreshing: Promise<Refreshed> | null = null

// Two callers at once share one request, because a session key works only once.
export function refreshSession(): Promise<Refreshed> {
  refreshing ??= send('/auth/refresh', 'POST')
    .then((data: Refreshed) => {
      setAccessToken(data.accessToken)
      return data
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

// For staff pages: when the short-lived token runs out, get a new one and retry once.
export async function staffApi<T>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  try {
    return await send(path, method, body)
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 401) throw err
    await refreshSession()
    return send(path, method, body)
  }
}

export const messageOf = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.')
