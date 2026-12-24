import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Field, SendForm, Sent } from '../components/Form'
import { Intro } from '../components/Intro'
import { api } from '../lib/api'
import { useLoad } from '../lib/useLoad'

interface Job { id: number; title: string; department: string; location: string; employment_type: string; description: string; requirements: string | null }

export default function Careers() {
  const jobs = useLoad('jobs', () => api<{ jobs: Job[] }>('/careers/jobs').then((r) => r.jobs))
  const [open, setOpen] = useState<number | null>(null)
  return (
    <>
      <title>Careers | SpectraOps</title>
      <Intro title="Work with us">
        <p>We’re a small team that tests, builds and files paperwork for a living. Open jobs are listed here first.</p>
      </Intro>
      <div className="listing">
        {jobs.status === 'loading' && <p>Loading jobs…</p>}
        {jobs.status === 'failed' && <p className="problem">{jobs.message}</p>}
        {jobs.status === 'ready' && jobs.data.length === 0 && (
          <p>There are no open jobs right now. If you think we should know you anyway, email <a href="mailto:spectraopsofficial@gmail.com">spectraopsofficial@gmail.com</a>.</p>
        )}
        {jobs.status === 'ready' && jobs.data.map((job) => (
          <article key={job.id}>
            <h2>{job.title}</h2>
            <p className="quiet">{job.department}, {job.location}, {job.employment_type.toLowerCase()}</p>
            <p className="pre">{job.description}</p>
            {job.requirements && <p className="pre">{job.requirements}</p>}
            <button type="button" className="button" aria-expanded={open === job.id} onClick={() => setOpen(open === job.id ? null : job.id)}>{open === job.id ? 'Close the form' : 'Apply'}</button>
            <AnimatePresence initial={false}>
              {open === job.id && (
                <motion.div className="apply" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 32 }}>
                  <SendForm endpoint="/careers/apply" button="Send application" toBody={(v) => ({ ...v, jobId: job.id })} sent={(reference) => <Sent reference={reference}>We read every application.</Sent>}>
                    <div className="pair">
                      <Field label="Name" name="name" autoComplete="name" maxLength={100} />
                      <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} />
                    </div>
                    <Field label="Link to your CV" name="resumeUrl" type="url" maxLength={500} placeholder="https://" hint="Google Drive, Dropbox or your own site. Make sure that anyone with the link can open it." />
                    <Field as="textarea" label="Why this job?" name="coverLetter" rows={5} maxLength={5000} optional />
                  </SendForm>
                </motion.div>
              )}
            </AnimatePresence>
          </article>
        ))}
      </div>
    </>
  )
}
