import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Field, SendForm, Sent } from '../components/Form'
import { Intro } from '../components/Intro'
import { services } from '../data/services'

// The server has its own copy of these prices and charges by that one.
const PACKAGES = [
  {
    id: 'llc', name: 'US LLC', price: '$199', extra: 'plus the state’s own fee', time: '5 to 7 working days',
    about: 'A company in Wyoming, Delaware or New Mexico.',
    includes: ['Registration with the state', 'EIN, the company’s tax number', 'Operating agreement', 'Registered agent and US address', 'US phone number'],
  },
  {
    id: 'ltd', name: 'UK Ltd', price: '$99', extra: 'nothing to add', time: 'About 24 hours',
    about: 'A limited company registered with Companies House.',
    includes: ['Registration with Companies House', 'Articles of association', 'Share certificates', 'UK registered office address', 'Companies House authentication code'],
  },
  {
    id: 'itin', name: 'US ITIN', price: '$199', extra: 'nothing to add', time: '4 to 6 weeks',
    about: 'A personal US tax number for people who can’t get a Social Security number.',
    includes: ['A check that you qualify', 'Form W-7, filled in and sent', 'Help with certifying your passport', 'Updates until the IRS answers'],
  },
]
const ACCOUNTS = [
  ['Bank or money account', ['Wise Business', 'Payoneer', 'Airwallex', 'Revolut Business', 'Sunrate']],
  ['Card payments', ['Stripe', 'PayPal', 'Square']],
] as const

const page = services.find((s) => s.path === '/business-formation')!

export default function Formation() {
  const [chosen, setChosen] = useState('llc')
  const choice = PACKAGES.find((p) => p.id === chosen)!
  return (
    <>
      <title>Company formation | SpectraOps</title>
      <Intro title={page.title}><p>{page.lead}</p></Intro>
      <SendForm
        endpoint="/crm/formation"
        button={`Request ${choice.name}`}
        toBody={(v, form) => ({ ...v, extras: form.getAll('extras') })}
        sent={(reference) => <Sent reference={reference}>We’ll email you within a working day with the documents we need and how to pay.</Sent>}
      >
        <fieldset className="packages">
          <legend>What do you need?</legend>
          {PACKAGES.map((p) => (
            <label key={p.id} data-chosen={p.id === chosen}>
              <input type="radio" name="type" value={p.id} checked={p.id === chosen} onChange={() => setChosen(p.id)} />
              {p.id === chosen && <motion.span layoutId="chosen" className="chosen" transition={{ type: 'spring', stiffness: 380, damping: 34 }} />}
              <span className="package-name">{p.name}</span>
              <span className="package-price">{p.price} <small>{p.extra}</small></span>
              <span>{p.about}</span>
              <span className="quiet">{p.time}</span>
            </label>
          ))}
        </fieldset>
        <div className="package-detail">
          <div>
            <h2>What’s included</h2>
            <AnimatePresence mode="wait" initial={false}>
              <motion.ul key={chosen} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
                {choice.includes.map((item) => <li key={item}>{item}</li>)}
              </motion.ul>
            </AnimatePresence>
          </div>
          <div className="package-form">
            <div className="pair">
              <Field label="Name" name="name" autoComplete="name" maxLength={100} />
              <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} />
            </div>
            <div className="pair">
              <Field key={chosen} label="Company name you’d like" name="companyName" maxLength={150} optional={chosen === 'itin'} />
              <Field label="Phone" name="phone" type="tel" autoComplete="tel" maxLength={40} optional />
            </div>
            <fieldset className="ticks">
              <legend>Help applying for accounts <span className="quiet">(optional)</span></legend>
              {ACCOUNTS.map(([heading, names]) => (
                <div key={heading}>
                  <p>{heading}</p>
                  {names.map((name) => <label key={name}><input type="checkbox" name="extras" value={name} /> {name}</label>)}
                </div>
              ))}
              <p className="hint">Each company decides for itself whether to open an account. We can’t promise their answer.</p>
            </fieldset>
          </div>
        </div>
      </SendForm>
    </>
  )
}
