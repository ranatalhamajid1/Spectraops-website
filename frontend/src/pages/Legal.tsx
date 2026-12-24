import type { ReactNode } from 'react'
import { Intro } from '../components/Intro'

const email = <a href="mailto:spectraopsofficial@gmail.com">spectraopsofficial@gmail.com</a>

const pages: Record<'privacy' | 'terms' | 'cookies', { title: string; body: ReactNode }> = {
  privacy: {
    title: 'Privacy',
    body: (
      <>
        <p>This page says what this website collects and what we do with it.</p>
        <h2>What you send us</h2>
        <p>When you fill in a form we save what you typed: your name, email address and message, and your phone number, company or CV link if you gave them. We use it to answer you and to do the work you ask for. We don’t sell it.</p>
        <p>We also send a copy to our own inbox, so that we see it quickly. A service called Resend delivers that email.</p>
        <p>This site doesn’t take payments. Please don’t send passwords, card numbers, tax numbers or ID scans through a form.</p>
        <h2>The free tools</h2>
        <p>We count how often each tool runs and whether it worked. We don’t save what you type or your address.</p>
        <p>The password, token, text fingerprint, Base64, CVSS and email header tools run on your own device. The password tool sends the first 5 characters of your password’s fingerprint to Have I Been Pwned, which isn’t enough to work out the password.</p>
        <p>The other tools ask outside services on your behalf, such as domain registries, crt.sh, VirusTotal, AbuseIPDB and Have I Been Pwned. They see the domain, address or fingerprint you want checked, and that the question came from our server.</p>
        <h2>Protection against abuse</h2>
        <p>Our server keeps your internet address in memory for up to an hour to limit how many requests one person can make. Our forms may use Cloudflare Turnstile to tell people from robots.</p>
        <h2>Your data</h2>
        <p>To see, correct or delete what we have about you, email {email}.</p>
      </>
    ),
  },
  terms: {
    title: 'Terms',
    body: (
      <>
        <p>By using this website or its tools, you agree to these terms.</p>
        <h2>Use the tools with permission</h2>
        <p>Only scan systems that you own or have clear permission to test. Scanning other people’s systems without permission is against the law in many countries. We limit how often the tools can run, and we may block people who misuse them.</p>
        <h2>What a result means</h2>
        <p>The tools check a few things from the outside. A good result doesn’t prove that a site is secure.</p>
        <h2>Company filings</h2>
        <p>Government offices process the filings and decide the outcome. We rely on the details you give us. We aren’t responsible for delays or penalties caused by wrong details.</p>
        <h2>Our work</h2>
        <p>The design, text and code of this site belong to SpectraOps. Ask us before you copy them.</p>
        <h2>Limits</h2>
        <p>We provide the site and the free tools as they are. As far as the law allows, we aren’t liable for losses that come from relying on them. Paid work has its own agreement.</p>
      </>
    ),
  },
  cookies: {
    title: 'Cookies',
    body: (
      <>
        <p>This site doesn’t use advertising or tracking cookies, which is why we don’t show a cookie banner.</p>
        <h2>What’s saved on your device</h2>
        <ul>
          <li>If you change the light or dark theme, your browser remembers it.</li>
          <li>If you’re SpectraOps staff and sign in, one cookie keeps you signed in for up to 7 days.</li>
          <li>If a form shows the “I’m human” check, Cloudflare may save what it needs to run it.</li>
        </ul>
        <p>You can clear all of these in your browser’s settings.</p>
      </>
    ),
  },
}

const Legal = ({ page }: { page: keyof typeof pages }) => (
  <article>
    <title>{`${pages[page].title} | SpectraOps`}</title>
    <Intro plain title={pages[page].title}><p>Last updated 24 December 2026</p></Intro>
    <div className="prose">{pages[page].body}</div>
  </article>
)

export default Legal
