import type { Service } from '../data/services'
import { Field, SendForm, Sent } from './Form'

export function ServiceForm({ service }: { service: Service }) {
  const { form } = service
  return (
    <section className="split" id="ask">
      <div className="split-side">
        <h2>{form.heading}</h2>
        <p>{form.intro}</p>
      </div>
      <SendForm
        endpoint="/crm/leads"
        button="Send request"
        toBody={(v) => ({ ...v, subject: `${service.name}: ${v.choice}`, source: service.source })}
        sent={(reference) => <Sent reference={reference} />}
      >
        <div className="pair">
          <Field label="Name" name="name" autoComplete="name" maxLength={100} />
          <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} />
        </div>
        <Field label="Company" name="company" autoComplete="organization" maxLength={150} optional />
        <Field as="select" label={form.choiceLabel} name="choice" defaultValue="">
          <option value="" disabled>Choose one</option>
          {form.choices.map((c) => <option key={c}>{c}</option>)}
        </Field>
        <Field as="textarea" label="Details" name="message" rows={6} maxLength={5000} placeholder={form.placeholder} />
      </SendForm>
    </section>
  )
}
