import { checkPassword, convertBase64, decodeJwt, describeCvss, hashText, readEmailHeaders, type Answer } from '../lib/browserTools'

export interface ToolField {
  name: string
  label: string
  kind?: 'text' | 'password' | 'textarea' | 'file' | 'checkbox' | 'choice'
  placeholder?: string
  initial?: string
  choices?: [value: string, label: string][]
  optional?: boolean
}

type Values = Record<string, string>

export interface Tool {
  id: string
  name: string
  description: string
  button: string
  fields: ToolField[]
  // Runs in the browser. Tools without it ask the server at /tools/<id>.
  run?: (values: Values) => Answer | Promise<Answer>
  body?: (values: Values) => unknown
}

const domain: ToolField = { name: 'domain', label: 'Domain', placeholder: 'example.com' }
const address: ToolField = { name: 'url', label: 'Web address', placeholder: 'https://example.com' }

export const toolGroups: { heading: string; tools: Tool[] }[] = [
  {
    heading: 'Websites',
    tools: [
      { id: 'headers', name: 'Security headers', description: 'Shows which protective headers a page sends, and which are missing.', button: 'Read headers', fields: [address] },
      { id: 'certificate', name: 'Certificate', description: 'Who issued a site’s certificate, what it covers and when it runs out.', button: 'Check certificate', fields: [domain] },
      { id: 'technologies', name: 'Built with', description: 'Signs of the software behind a page.', button: 'Look for signs', fields: [address] },
      { id: 'sitemap', name: 'Sitemap', description: 'Counts the pages in a sitemap and finds links that don’t belong.', button: 'Check sitemap', fields: [{ ...address, label: 'Site or sitemap address' }] },
      {
        id: 'robots', name: 'robots.txt', description: 'Whether a crawler may visit a page, and the rule that decides.', button: 'Test rule',
        fields: [{ ...address, label: 'Site' }, { name: 'checkPath', label: 'Path', initial: '/' }, { name: 'userAgent', label: 'Crawler', initial: 'Googlebot' }],
      },
      { id: 'link-scan', name: 'Link scanner', description: 'What VirusTotal’s scanners say about a link.', button: 'Look up link', fields: [address] },
    ],
  },
  {
    heading: 'Domains and servers',
    tools: [
      { id: 'dns', name: 'DNS records', description: 'Every common record for a domain.', button: 'Look up records', fields: [domain] },
      { id: 'whois', name: 'Registration', description: 'When a domain was registered, by which company, and when it runs out.', button: 'Look up domain', fields: [domain] },
      { id: 'subdomains', name: 'Subdomains', description: 'Names that appear in public certificate logs. This can take 20 seconds.', button: 'Find subdomains', fields: [domain] },
      { id: 'blocklists', name: 'Email blocklists', description: 'Whether a mail server is listed for sending spam.', button: 'Check lists', fields: [{ name: 'target', label: 'IP address or domain', placeholder: '203.0.113.10' }] },
      { id: 'ip-reputation', name: 'IP reputation', description: 'Abuse reports about an address in the last 90 days.', button: 'Look up address', fields: [{ name: 'ip', label: 'IP address', placeholder: '203.0.113.10' }] },
      {
        id: 'ports', name: 'Open ports', description: 'Tries 15 common ports on a server. Scanning someone else’s server without permission can be a crime.', button: 'Scan ports',
        fields: [domain, { name: 'allowed', label: 'I own this server or have permission to test it', kind: 'checkbox' }],
        body: (v) => ({ domain: v.domain, allowed: v.allowed === 'yes' }),
      },
    ],
  },
  {
    heading: 'Accounts and email',
    tools: [
      { id: 'password', name: 'Password check', description: 'Whether a password has leaked. It’s checked on your device and never sent.', button: 'Check password', fields: [{ name: 'password', label: 'Password', kind: 'password' }], run: (v) => checkPassword(v.password) },
      { id: 'email-breach', name: 'Email in leaks', description: 'Known data breaches that include an email address.', button: 'Check address', fields: [{ name: 'email', label: 'Email address', placeholder: 'you@example.com' }] },
      { id: 'email-headers', name: 'Email headers', description: 'Whether a sender is genuine, and the route a message took.', button: 'Read headers', fields: [{ name: 'headers', label: 'Full headers', kind: 'textarea', placeholder: 'In Gmail, open the message menu, choose “Show original” and paste everything above the message.' }], run: (v) => readEmailHeaders(v.headers) },
    ],
  },
  {
    heading: 'For developers',
    tools: [
      { id: 'jwt', name: 'Token reader', description: 'What’s inside a JSON Web Token. It stays on your device.', button: 'Read token', fields: [{ name: 'token', label: 'Token', kind: 'textarea' }], run: (v) => decodeJwt(v.token) },
      { id: 'hash', name: 'Text fingerprint', description: 'SHA-256, SHA-512 and SHA-1 of any text.', button: 'Make fingerprints', fields: [{ name: 'text', label: 'Text', kind: 'textarea' }], run: (v) => hashText(v.text) },
      {
        id: 'base64', name: 'Base64', description: 'Turns text into Base64 and back.', button: 'Convert',
        fields: [{ name: 'direction', label: 'Direction', kind: 'choice', initial: 'encode', choices: [['encode', 'Text to Base64'], ['decode', 'Base64 to text']] }, { name: 'text', label: 'Text', kind: 'textarea' }],
        run: (v) => convertBase64(v.text, v.direction),
      },
      { id: 'cvss', name: 'CVSS score', description: 'How severe a vulnerability is, by the CVSS 3.1 standard.', button: 'Work out score', fields: [{ name: 'vector', label: 'Vector', initial: 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' }], run: (v) => describeCvss(v.vector) },
      { id: 'file-scan', name: 'File scanner', description: 'What VirusTotal knows about a file. Only its fingerprint is sent, never the file.', button: 'Look up file', fields: [{ name: 'fileHash', label: 'File', kind: 'file' }] },
    ],
  },
]

export const allTools = toolGroups.flatMap((group) => group.tools)
