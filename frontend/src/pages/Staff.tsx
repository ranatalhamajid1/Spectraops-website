import { Fragment, useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api, messageOf, refreshSession, setAccessToken, staffApi, type StaffUser } from '../lib/api'
import { Field } from '../components/Form'
import { readDate } from '../lib/useLoad'

interface Lead { id: number; name: string; email: string; phone: string | null; company: string | null; source: string; subject: string | null; message: string | null; status: string; notes: string | null; created_at: string }
interface Order { id: number; client_name: string | null; client_email: string | null; company: string | null; order_type: string; status: string; amount: number; payment_status: string; created_at: string }
interface Application { id: number; job_title: string; name: string; email: string; cover_letter: string | null; resume_path: string; status: string; created_at: string }
interface Job { id: number; title: string; department: string; location: string; is_active: number }
interface Post { id: number; title: string; slug: string; category: string; status: string; content: string }

const when = (text: string) => readDate(text).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const values = (event: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)

function SignIn({ onDone }: { onDone: (user: StaffUser) => void }) {
  const [tempToken, setTempToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const sent = values(event)
    setBusy(true)
    setError(null)
    try {
      const answer = await api<{ mfaRequired?: boolean; tempToken: string; accessToken: string; user: StaffUser }>(tempToken ? '/auth/verify-mfa' : '/auth/login', 'POST', { ...sent, tempToken })
      if (answer.mfaRequired) setTempToken(answer.tempToken)
      else {
        setAccessToken(answer.accessToken)
        onDone(answer.user)
      }
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="sign-in">
      <title>Staff sign-in | SpectraOps</title>
      <h1>Staff sign-in</h1>
      <form className="form" onSubmit={submit} key={tempToken ? 'code' : 'password'}>
        {tempToken ? (
          <Field label="Code from your app" name="mfaToken" autoComplete="one-time-code" autoFocus hint="Lost your phone? Enter one of your backup codes." />
        ) : (
          <>
            <Field label="Username" name="username" autoComplete="username" />
            <Field label="Password" name="password" type="password" autoComplete="current-password" />
          </>
        )}
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="button" type="submit" disabled={busy}>{busy ? 'Signing in…' : tempToken ? 'Sign in' : 'Continue'}</button>
      </form>
      <p>{tempToken ? <button type="button" className="link" onClick={() => { setTempToken(null); setError(null) }}>Start again</button> : <Link to="/">Back to the website</Link>}</p>
    </main>
  )
}

// Loads a list, shows problems, and offers a way to load it again.
function useStaff<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reload = useCallback(() => staffApi<T>(path).then((d) => { setData(d); setError(null) }, (err) => setError(messageOf(err))), [path])
  useEffect(() => { void reload() }, [reload])
  // Runs a change, then loads the list again.
  const change = async (action: () => Promise<unknown>) => {
    try {
      await action()
      await reload()
      return true
    } catch (err) {
      setError(messageOf(err))
      return false
    }
  }
  return { data, error, change }
}

const Panel = ({ title, error, ready, children }: { title: string; error: string | null; ready: boolean; children: ReactNode }) => (
  <section>
    <h1>{title}</h1>
    {error && <p className="problem" role="alert">{error}</p>}
    {ready ? children : !error && <p>Loading…</p>}
  </section>
)

const Pick = ({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (value: string) => void }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o} value={o}>{capital(o)}</option>)}</select>
)

interface OverviewData {
  leads: { total: number; waiting: number }
  orders: { total: number; open: number; paid: number }
  applications: { total: number; waiting: number }
  tools: { name: string; runs: number; failed: number }[]
}

function Overview() {
  const { data, error } = useStaff<OverviewData>('/status/overview')
  return (
    <Panel title="Today" error={error} ready={Boolean(data)}>
      {data && (
        <>
          <ul className="plain">
            <li><strong>{data.leads.waiting}</strong> of {data.leads.total} enquiries are waiting for an answer.</li>
            <li><strong>{data.orders.open}</strong> of {data.orders.total} orders are open. Paid so far: <strong>${data.orders.paid.toLocaleString('en')}</strong>.</li>
            <li><strong>{data.applications.waiting}</strong> of {data.applications.total} job applications are unread.</li>
          </ul>
          <h2>Tools in the last 30 days</h2>
          {data.tools.length === 0 ? <p>Nobody has used a tool yet.</p> : (
            <div className="table" role="region" aria-label="Tool use" tabIndex={0}><table>
              <thead><tr><th>Tool</th><th className="number">Runs</th><th className="number">Failed</th></tr></thead>
              <tbody>{data.tools.map((t) => <tr key={t.name}><td>{capital(t.name.replace(/_/g, ' '))}</td><td className="number">{t.runs}</td><td className="number">{t.failed}</td></tr>)}</tbody>
            </table></div>
          )}
        </>
      )}
    </Panel>
  )
}

function Leads() {
  const { data, error, change } = useStaff<{ leads: Lead[] }>('/crm/leads')
  const save = (event: FormEvent<HTMLFormElement>, id: number) => {
    event.preventDefault()
    const body = values(event)
    void change(() => staffApi(`/crm/leads/${id}`, 'PUT', body))
  }
  return (
    <Panel title="Enquiries" error={error} ready={Boolean(data)}>
      {data?.leads.length === 0 && <p>No enquiries yet. They arrive here from the website’s forms.</p>}
      {data?.leads.map((lead) => (
        <details key={lead.id} className="record">
          <summary><strong>{lead.name}</strong><span>{lead.subject ?? lead.source}</span><span>{capital(lead.status)}</span><time>{when(lead.created_at)}</time></summary>
          <p><a href={`mailto:${lead.email}`}>{lead.email}</a>{lead.phone && `, ${lead.phone}`}{lead.company && `, ${lead.company}`}</p>
          {lead.message && <p className="pre">{lead.message}</p>}
          <form className="form" onSubmit={(e) => save(e, lead.id)}>
            <Field as="select" label="Status" name="status" defaultValue={lead.status}>{['new', 'contacted', 'converted', 'lost'].map((s) => <option key={s} value={s}>{capital(s)}</option>)}</Field>
            <Field as="textarea" label="Notes" name="notes" rows={3} defaultValue={lead.notes ?? ''} optional />
            <button className="button small" type="submit">Save</button>
          </form>
        </details>
      ))}
    </Panel>
  )
}

function Orders() {
  const { data, error, change } = useStaff<{ orders: Order[] }>('/crm/orders')
  const update = (id: number, body: object) => void change(() => staffApi(`/crm/orders/${id}`, 'PUT', body))
  return (
    <Panel title="Company formation orders" error={error} ready={Boolean(data)}>
      {data?.orders.length === 0 ? <p>No orders yet.</p> : (
        <div className="table" role="region" aria-label="Orders" tabIndex={0}><table>
          <thead><tr><th>Order</th><th>Client</th><th>Package</th><th className="number">Price</th><th>Payment</th><th>Progress</th><th>Received</th></tr></thead>
          <tbody>
            {data?.orders.map((o) => (
              <tr key={o.id}>
                <td>SO-F{o.id}</td>
                <td>{o.client_name}<br /><a href={`mailto:${o.client_email}`}>{o.client_email}</a></td>
                <td>{{ llc: 'US LLC', ltd: 'UK Ltd', itin: 'US ITIN' }[o.order_type] ?? o.order_type}{o.company && <><br />{o.company}</>}</td>
                <td className="number">${o.amount}</td>
                <td><Pick label={`Payment for order ${o.id}`} value={o.payment_status} options={['unpaid', 'paid', 'refunded']} onChange={(paymentStatus) => update(o.id, { paymentStatus })} /></td>
                <td><Pick label={`Progress of order ${o.id}`} value={o.status} options={['pending', 'processing', 'filed', 'completed', 'cancelled']} onChange={(status) => update(o.id, { status })} /></td>
                <td>{when(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Panel>
  )
}

function Hiring() {
  const jobs = useStaff<{ jobs: Job[] }>('/careers/admin/jobs')
  const applications = useStaff<{ applications: Application[] }>('/careers/admin/applications')
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const body = values(event)
    if (await jobs.change(() => staffApi('/careers/admin/jobs', 'POST', body))) form.reset()
  }
  return (
    <Panel title="Hiring" error={jobs.error ?? applications.error} ready={Boolean(jobs.data && applications.data)}>
      <h2>Applications</h2>
      {applications.data?.applications.length === 0 && <p>No applications yet.</p>}
      {applications.data?.applications.map((a) => (
        <details key={a.id} className="record">
          <summary><strong>{a.name}</strong><span>{a.job_title}</span><span>{capital(a.status)}</span><time>{when(a.created_at)}</time></summary>
          <p><a href={`mailto:${a.email}`}>{a.email}</a>, {/^https?:\/\//.test(a.resume_path) ? <a href={a.resume_path} target="_blank" rel="noreferrer">open CV</a> : 'no CV link'}</p>
          {a.cover_letter && <p className="pre">{a.cover_letter}</p>}
          <Pick label={`Status of ${a.name}’s application`} value={a.status} options={['applied', 'reviewing', 'interviewing', 'offered', 'rejected']} onChange={(status) => void applications.change(() => staffApi(`/careers/admin/applications/${a.id}/status`, 'PUT', { status }))} />
        </details>
      ))}
      <h2>Jobs</h2>
      <ul className="plain">
        {jobs.data?.jobs.map((job) => (
          <li key={job.id}>
            {job.title}, {job.location}{' '}
            <button type="button" className="link" onClick={() => void jobs.change(() => staffApi(`/careers/admin/jobs/${job.id}/open`, 'PUT', { open: !job.is_active }))}>{job.is_active ? 'Close this job' : 'Open again'}</button>
          </li>
        ))}
      </ul>
      <details className="record">
        <summary><strong>Add a job</strong></summary>
        <form className="form" onSubmit={add}>
          <div className="pair"><Field label="Title" name="title" /><Field label="Department" name="department" /></div>
          <div className="pair"><Field label="Location" name="location" defaultValue="Remote" /><Field label="Type" name="employmentType" defaultValue="Full-time" /></div>
          <Field as="textarea" label="Description" name="description" rows={4} />
          <Field as="textarea" label="Requirements" name="requirements" rows={4} optional />
          <button className="button small" type="submit">Publish job</button>
        </form>
      </details>
    </Panel>
  )
}

function PostForm({ post, onSave }: { post?: Post; onSave: (body: object, form: HTMLFormElement) => void }) {
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); onSave(values(e), e.currentTarget) }}>
      <Field label="Title" name="title" defaultValue={post?.title} />
      <div className="pair">
        <Field label="Category" name="category" defaultValue={post?.category ?? 'News'} />
        <Field as="select" label="Status" name="status" defaultValue={post?.status ?? 'draft'}><option value="draft">Draft</option><option value="published">Published</option></Field>
      </div>
      {post && <input type="hidden" name="slug" value={post.slug} />}
      <Field as="textarea" label="Article" name="content" rows={10} defaultValue={post?.content} hint="Leave an empty line between paragraphs. Start a heading with ##." />
      <button className="button small" type="submit">Save</button>
    </form>
  )
}

function Posts() {
  const { data, error, change } = useStaff<{ posts: Post[] }>('/blog/admin')
  const remove = (post: Post) => {
    if (confirm(`Delete “${post.title}”? You can’t undo this.`)) void change(() => staffApi(`/blog/admin/${post.id}`, 'DELETE'))
  }
  return (
    <Panel title="Articles" error={error} ready={Boolean(data)}>
      <details className="record">
        <summary><strong>Write an article</strong></summary>
        <PostForm onSave={async (body, form) => { if (await change(() => staffApi('/blog/admin', 'POST', body))) form.reset() }} />
      </details>
      {data?.posts.map((post) => (
        <details key={post.id} className="record">
          <summary><strong>{post.title}</strong><span>{post.category}</span><span>{capital(post.status)}</span></summary>
          <PostForm post={post} onSave={(body) => void change(() => staffApi(`/blog/admin/${post.id}`, 'PUT', body))} />
          <button type="button" className="link" onClick={() => remove(post)}>Delete article</button>
        </details>
      ))}
    </Panel>
  )
}

function Security() {
  const { data, error, change } = useStaff<{ enabled: boolean; backupCodesLeft: number }>('/auth/mfa')
  const [setup, setSetup] = useState<{ secret: string; qrCode: string } | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const begin = () => change(async () => setSetup(await staffApi('/auth/setup-mfa', 'POST')))
  const finish = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = values(event)
    void change(async () => {
      setCodes((await staffApi<{ backupCodes: string[] }>('/auth/activate-mfa', 'POST', body)).backupCodes)
      setSetup(null)
    })
  }
  const turnOff = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = values(event)
    void change(async () => {
      await staffApi('/auth/disable-mfa', 'POST', body)
      setCodes(null)
    })
  }
  return (
    <Panel title="Two-step sign-in" error={error} ready={Boolean(data)}>
      {codes && (
        <div className="sent">
          <h2>Save these backup codes now</h2>
          <p>Each one works once if you lose your phone. We won’t show them again.</p>
          <ul className="codes">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
      {data?.enabled ? (
        <>
          <p>It’s on. You have {data.backupCodesLeft} backup codes left.</p>
          <form className="form" onSubmit={turnOff}>
            <Field label="Your password" name="password" type="password" autoComplete="current-password" />
            <button className="button small" type="submit">Turn off two-step sign-in</button>
          </form>
        </>
      ) : setup ? (
        <>
          <p>Scan this with an authenticator app, then enter the code it shows.</p>
          <img src={setup.qrCode} width="220" height="220" alt="QR code for your authenticator app" />
          <p>Can’t scan it? Type this key into the app: <strong className="key">{setup.secret}</strong></p>
          <form className="form" onSubmit={finish}>
            <Field label="Code from the app" name="mfaToken" inputMode="numeric" autoComplete="one-time-code" />
            <button className="button small" type="submit">Turn on</button>
          </form>
        </>
      ) : (
        <>
          <p>It’s off. With it on, someone who steals your password still can’t get in.</p>
          <button type="button" className="button small" onClick={begin}>Set it up</button>
        </>
      )}
    </Panel>
  )
}

function Connections() {
  const { data, error } = useStaff<{ failedEmails: number; lastProblem: string | null; office: string; connections: { name: string; on: boolean; settings: string }[] }>('/status/connections')
  const [test, setTest] = useState<{ state: 'idle' | 'sending' | 'sent' | 'failed'; reason?: string }>({ state: 'idle' })
  const tryEmail = async () => {
    setTest({ state: 'sending' })
    try {
      await staffApi('/status/connections/test-email', 'POST')
      setTest({ state: 'sent' })
    } catch (err) {
      setTest({ state: 'failed', reason: messageOf(err) })
    }
  }
  return (
    <Panel title="Connections" error={error} ready={Boolean(data)}>
      <p>Keys are set in the hosting settings and never shown here.</p>
      {data && data.failedEmails > 0 && <p className="problem">{data.failedEmails} notification {data.failedEmails === 1 ? 'email' : 'emails'} couldn’t be sent. The enquiries themselves are saved. The last problem: {data.lastProblem}</p>}
      <div className="table" role="region" aria-label="Connections" tabIndex={0}><table>
        <thead><tr><th>Service</th><th>State</th><th>Setting</th></tr></thead>
        <tbody>{data?.connections.map((c) => <tr key={c.name}><td>{c.name}</td><td>{c.on ? 'Connected' : 'Off'}</td><td>{c.settings.split(/(?<=_)/).map((part) => <Fragment key={part}>{part}<wbr /></Fragment>)}</td></tr>)}</tbody>
      </table></div>
      {data?.connections[0].on && (
        <>
          <button type="button" className="button small" onClick={() => void tryEmail()} disabled={test.state === 'sending'}>{test.state === 'sending' ? 'Sending…' : 'Send a test email'}</button>
          <p role="status">{test.state === 'sent' && `Sent to ${data.office}. Look in the spam folder too.`}</p>
          {test.state === 'failed' && <p className="problem" role="alert">{test.reason}</p>}
        </>
      )}
    </Panel>
  )
}

const TABS = [
  { id: 'overview', name: 'Today', roles: null, View: Overview },
  { id: 'leads', name: 'Enquiries', roles: ['admin', 'sales', 'support'], View: Leads },
  { id: 'orders', name: 'Orders', roles: ['admin', 'sales', 'support', 'finance'], View: Orders },
  { id: 'hiring', name: 'Hiring', roles: ['admin', 'hr'], View: Hiring },
  { id: 'posts', name: 'Articles', roles: ['admin', 'content_manager'], View: Posts },
  { id: 'connections', name: 'Connections', roles: ['admin'], View: Connections },
  { id: 'security', name: 'Two-step sign-in', roles: null, View: Security },
]

export default function Staff() {
  const [user, setUser] = useState<StaffUser | null | undefined>(undefined)
  const [tab, setTab] = useState('overview')
  useEffect(() => {
    refreshSession().then((s) => setUser(s.user), () => setUser(null))
  }, [])

  const signOut = async () => {
    await api('/auth/logout', 'POST').catch(() => {})
    setAccessToken(null)
    setTab('overview')
    setUser(null)
  }

  if (user === undefined) return <p className="loading">Loading…</p>
  if (!user) return <SignIn onDone={setUser} />
  const role = user.role.replace(/-/g, '_')
  const tabs = TABS.filter((t) => !t.roles || role === 'super_admin' || t.roles.includes(role))
  const { View } = tabs.find((t) => t.id === tab) ?? tabs[0]
  return (
    <div className="staff">
      <title>Staff | SpectraOps</title>
      <nav aria-label="Staff">
        <Link to="/" className="brand">SpectraOps</Link>
        {tabs.map((t) => <button key={t.id} type="button" aria-current={t.id === tab ? 'page' : undefined} onClick={() => setTab(t.id)}>{t.name}</button>)}
        <p className="quiet">{user.fullName}</p>
        <button type="button" onClick={signOut}>Sign out</button>
      </nav>
      <main><View /></main>
    </div>
  )
}
