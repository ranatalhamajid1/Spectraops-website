import { Link } from 'react-router-dom'
import { Field, SendForm, Sent } from '../components/Form'
import { Hero } from '../components/Hero'
import { ServiceKeys } from '../components/ServiceKeys'
import { TeamPhotos } from '../components/TeamPhotos'
import { Wheels } from '../components/Wheels'
import { services } from '../data/services'

export const Home = () => (
  <>
    <title>SpectraOps: is your website missing a pin?</title>
    <Hero />
    <ServiceKeys />
    <Wheels />
    <section className="people">
      <div className="people-text">
        <h2>Who holds the keys</h2>
        <p>There are seven of us, in Multan and Islamabad. <Link viewTransition to="/team">Meet the team</Link></p>
      </div>
      <TeamPhotos />
    </section>
    <section className="split" id="contact">
      <div className="split-side">
        <h2>Write to us</h2>
        <p>Say what you need in your own words. We’ll tell you if we can help, what it would involve and what it costs.</p>
        <p>You can also email <a href="mailto:spectraopsofficial@gmail.com">spectraopsofficial@gmail.com</a>.</p>
      </div>
      <SendForm endpoint="/crm/leads" button="Send message" toBody={(v) => ({ ...v, source: 'home' })} sent={(reference) => <Sent reference={reference} />}>
        <div className="pair">
          <Field label="Name" name="name" autoComplete="name" maxLength={100} />
          <Field label="Email" name="email" type="email" autoComplete="email" maxLength={254} />
        </div>
        <Field as="select" label="What is it about?" name="subject" defaultValue="">
          <option value="" disabled>Choose one</option>
          {services.map((s) => <option key={s.path}>{s.name}</option>)}
          <option>Something else</option>
        </Field>
        <Field as="textarea" label="Message" name="message" rows={6} maxLength={5000} hint="Leave out passwords and customer data." />
      </SendForm>
    </section>
  </>
)
