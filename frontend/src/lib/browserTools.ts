// Tools that run on the visitor's own device. What they type isn't sent to
// SpectraOps.

export interface Row {
  label: string
  value: string
  state?: 'good' | 'bad'
}

export interface Answer {
  verdict: 'good' | 'bad' | 'info'
  message: string
  rows: Row[]
  note?: string
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
const digest = async (algorithm: string, data: BufferSource) => hex(await crypto.subtle.digest(algorithm, data))

export async function checkPassword(password: string): Promise<Answer> {
  // Have I Been Pwned gets the first 5 characters of the fingerprint and sends
  // back every match. The full comparison happens here.
  const fingerprint = (await digest('SHA-1', new TextEncoder().encode(password))).toUpperCase()
  let list: string
  try {
    const response = await fetch(`https://api.pwnedpasswords.com/range/${fingerprint.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } })
    if (!response.ok) throw new Error()
    list = await response.text()
  } catch {
    throw new Error('We couldn’t reach the list of leaked passwords, so we can’t say if this one is safe. Try again in a minute.')
  }
  const match = list.split(/\r?\n/).find((line) => line.startsWith(`${fingerprint.slice(5)}:`))
  const count = match ? Number(match.split(':')[1]) : 0
  const long = password.length >= 14
  const rows: Row[] = [
    { label: 'Seen in leaks', value: count ? `${count.toLocaleString('en')} times` : 'Never', state: count ? 'bad' : 'good' },
    { label: 'Length', value: `${password.length} characters`, state: long ? 'good' : 'bad' },
  ]
  if (count) return { verdict: 'bad', message: 'This password has leaked. Attackers try leaked passwords first.', rows, note: 'Change it everywhere you use it.' }
  if (!long) return { verdict: 'bad', message: 'It hasn’t leaked, but it’s short.', rows, note: 'Use 14 characters or more. Four random words work well.' }
  return { verdict: 'good', message: 'It’s long and it isn’t in any known leak.', rows, note: 'Use it for one account only. A password manager makes that easy.' }
}

const fromBase64 = (text: string) => {
  const plain = text.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '')
  const bytes = Uint8Array.from(atob(plain), (c) => c.charCodeAt(0))
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

export function decodeJwt(token: string, now = Date.now()): Answer {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.')
  if (parts.length !== 3) throw new Error('A token has three parts with dots between them.')
  let header: Record<string, unknown>
  let payload: Record<string, unknown>
  try {
    header = JSON.parse(fromBase64(parts[0]))
    payload = JSON.parse(fromBase64(parts[1]))
  } catch {
    throw new Error('That isn’t a readable token. Check that you copied all of it.')
  }
  const rows: Row[] = [{ label: 'Signed with', value: String(header.alg ?? 'Not given'), state: String(header.alg).toLowerCase() === 'none' ? 'bad' : undefined }]
  const expires = typeof payload.exp === 'number' ? payload.exp * 1000 : null
  for (const [key, value] of Object.entries(payload)) {
    const isTime = ['exp', 'iat', 'nbf'].includes(key) && typeof value === 'number'
    rows.push({ label: key, value: isTime ? new Date(value * 1000).toLocaleString('en-GB') : typeof value === 'string' ? value : JSON.stringify(value) })
  }
  const unsigned = rows[0].state === 'bad'
  const expired = expires !== null && expires < now
  return {
    verdict: unsigned || expires === null ? 'bad' : 'info',
    message: unsigned ? 'This token isn’t signed, so anyone could have written it.' : expires === null ? 'This token never runs out.' : expired ? 'This token has run out.' : 'This token hasn’t run out yet.',
    rows,
    note: 'We only read the token. We can’t tell if its signature is real without the key.',
  }
}

export async function hashText(text: string): Promise<Answer> {
  const data = new TextEncoder().encode(text)
  const [sha256, sha512, sha1] = await Promise.all(['SHA-256', 'SHA-512', 'SHA-1'].map((name) => digest(name, data)))
  return {
    verdict: 'info',
    message: 'Fingerprints of your text:',
    rows: [
      { label: 'SHA-256', value: sha256 },
      { label: 'SHA-512', value: sha512 },
      { label: 'SHA-1', value: sha1 },
    ],
    note: 'SHA-1 is broken and only here for older systems. None of these is right for storing passwords. Use bcrypt or Argon2 for that.',
  }
}

export async function hashFile(file: File): Promise<string> {
  if (file.size > 200 * 1024 * 1024) throw new Error('Choose a file smaller than 200 MB.')
  return digest('SHA-256', await file.arrayBuffer())
}

export function convertBase64(text: string, direction: string): Answer {
  if (direction === 'decode') {
    try {
      return { verdict: 'info', message: 'Decoded text:', rows: [{ label: 'Text', value: fromBase64(text) }] }
    } catch {
      throw new Error('That isn’t Base64 text.')
    }
  }
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return { verdict: 'info', message: 'Encoded text:', rows: [{ label: 'Base64', value: btoa(binary) }], note: 'Base64 isn’t encryption. Anyone can turn it back.' }
}

const WEIGHTS: Record<string, Record<string, number>> = {
  AV: { N: 0.85, A: 0.62, L: 0.55, P: 0.2 },
  AC: { L: 0.77, H: 0.44 },
  UI: { N: 0.85, R: 0.62 },
  C: { H: 0.56, L: 0.22, N: 0 },
  I: { H: 0.56, L: 0.22, N: 0 },
  A: { H: 0.56, L: 0.22, N: 0 },
}
const PRIVILEGES: Record<string, Record<string, number>> = { U: { N: 0.85, L: 0.62, H: 0.27 }, C: { N: 0.85, L: 0.68, H: 0.5 } }

// The standard's own rounding, which avoids floating point surprises.
const roundUp = (value: number) => {
  const whole = Math.round(value * 100000)
  return whole % 10000 === 0 ? whole / 100000 : (Math.floor(whole / 10000) + 1) / 10
}

// CVSS 3.1 base score, as first.org defines it.
export function scoreCvss(vector: string): number {
  const metrics = new Map(vector.trim().toUpperCase().replace(/^CVSS:3\.[01]\//, '').split('/').map((part) => part.split(':') as [string, string]))
  const scope = metrics.get('S') ?? ''
  const read = (name: string) => {
    const value = WEIGHTS[name][metrics.get(name) ?? '']
    if (value === undefined) throw new Error(`The ${name} part is missing or wrong. A full vector looks like AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H.`)
    return value
  }
  const privileges = PRIVILEGES[scope]?.[metrics.get('PR') ?? '']
  if (privileges === undefined) throw new Error('The S or PR part is missing or wrong. A full vector looks like AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H.')
  const lost = 1 - (1 - read('C')) * (1 - read('I')) * (1 - read('A'))
  const impact = scope === 'U' ? 6.42 * lost : 7.52 * (lost - 0.029) - 3.25 * (lost - 0.02) ** 15
  const ease = 8.22 * read('AV') * read('AC') * privileges * read('UI')
  if (impact <= 0) return 0
  return roundUp(Math.min(scope === 'U' ? impact + ease : 1.08 * (impact + ease), 10))
}

export function describeCvss(vector: string): Answer {
  const score = scoreCvss(vector)
  const severity = score === 0 ? 'None' : score < 4 ? 'Low' : score < 7 ? 'Medium' : score < 9 ? 'High' : 'Critical'
  return { verdict: score >= 7 ? 'bad' : 'info', message: `${score.toFixed(1)} out of 10. Severity: ${severity.toLowerCase()}.`, rows: [] }
}

export function readEmailHeaders(raw: string): Answer {
  const lines = raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)
  const all = (name: string) => lines.filter((l) => l.toLowerCase().startsWith(`${name}:`)).map((l) => l.slice(name.length + 1).trim())
  // The newest result is on top. Lower ones could have been added by the sender.
  const results = all('authentication-results')[0] ?? ''
  const received = all('received')
  if (!results && !received.length) throw new Error('We couldn’t find any email headers in that text. In Gmail, open the message menu and choose “Show original”.')
  const outcome = (name: string) => results.match(new RegExp(`\\b${name}\\s*=\\s*([a-z]+)`, 'i'))?.[1].toLowerCase()
  const rows: Row[] = ['spf', 'dkim', 'dmarc'].map((name) => {
    const value = outcome(name)
    return { label: name.toUpperCase(), value: value ? value[0].toUpperCase() + value.slice(1) : 'No result', state: value === 'pass' ? 'good' : value ? 'bad' : undefined }
  })
  const dmarc = outcome('dmarc')
  for (const [label, name] of [['From', 'from'], ['Reply to', 'reply-to'], ['Bounces go to', 'return-path']]) {
    const value = all(name)[0]
    if (value) rows.push({ label, value })
  }
  received.slice().reverse().forEach((hop, i) => rows.push({ label: `Stop ${i + 1}`, value: hop.slice(0, 220) }))
  return {
    verdict: dmarc === 'pass' ? 'good' : dmarc ? 'bad' : 'info',
    message: dmarc === 'pass' ? 'The sender’s address is genuine.' : dmarc ? 'The sender’s address may be forged.' : 'The headers don’t say if the sender was checked.',
    rows,
    note: dmarc === 'pass' ? 'That proves the domain, and not that the message is honest. Check the domain’s spelling too.' : undefined,
  }
}
