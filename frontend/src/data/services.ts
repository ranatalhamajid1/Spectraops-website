export interface Service {
  path: string
  // The value the server expects as the source of an enquiry.
  source: string
  name: string
  short: string
  title: string
  lead: string
  groups: { heading: string; items: [name: string, description: string][] }[]
  form: { heading: string; intro: string; choiceLabel: string; choices: string[]; placeholder: string }
}

export const services: Service[] = [
  {
    path: '/cybersecurity',
    source: 'security',
    name: 'Security testing',
    short: 'We try to break into your apps, networks and cloud with your permission, then show you how to close what we found.',
    title: 'We look for the way in before someone else does',
    lead: 'You agree what we may touch and when. We test it the way an attacker would, and write up each problem with the steps to repeat it and the fix.',
    groups: [
      {
        heading: 'Finding problems',
        items: [
          ['Penetration testing', 'Hands-on attacks on your web app, API, network or cloud account, inside limits you set.'],
          ['Vulnerability assessment', 'A wider, faster sweep that lists outdated software, open services and weak settings.'],
          ['Red teaming', 'A longer exercise that also tests whether your team notices us, including phishing and physical access.'],
          ['Testing with every release', 'Security checks in your build pipeline, so problems are caught before they ship.'],
        ],
      },
      {
        heading: 'Defending',
        items: [
          ['Hardening', 'Review of servers, firewalls and staff devices, with settings changed for the better.'],
          ['Monitoring setup', 'Wazuh, Splunk or Elastic installed and tuned so that alerts mean something.'],
          ['Security operations advice', 'Playbooks, alert priorities and on-call routines for teams building their own operations centre.'],
          ['Threat hunting', 'A search through your logs and machines for someone who is already inside.'],
        ],
      },
      {
        heading: 'When something has happened',
        items: [
          ['Incident response', 'Contain the attack, find how it started, and get you running again.'],
          ['Digital forensics', 'Preserve and read the evidence on disks, in memory and in logs.'],
        ],
      },
      {
        heading: 'People and paperwork',
        items: [
          ['Audit preparation', 'Gap reviews against ISO 27001, PCI DSS and SOC 2 before the auditor arrives.'],
          ['Staff training', 'Practice phishing emails and short sessions on spotting them.'],
        ],
      },
    ],
    form: {
      heading: 'Ask for a test',
      intro: 'Tell us what you’d like tested. Leave out passwords and customer data.',
      choiceLabel: 'What do you need?',
      choices: ['Penetration test', 'Vulnerability assessment', 'Red teaming', 'Hardening or monitoring', 'Help with an incident', 'Audit preparation', 'Staff training', 'Not sure yet'],
      placeholder: 'For example: a web app with a customer login and an API. We launch in March.',
    },
  },
  {
    path: '/ai-security',
    source: 'ai-security',
    name: 'AI security',
    short: 'We test chatbots, agents and document search for prompt injection, leaked data and tools that do more than they should.',
    title: 'Your AI reads what strangers write',
    lead: 'Anything your model reads can carry instructions: a customer’s message, a web page, a file. We test what happens when those instructions are hostile.',
    groups: [
      {
        heading: 'What we test',
        items: [
          ['Prompt injection', 'Hostile text sent directly, or hidden in the documents, pages and emails your system reads.'],
          ['Data leaks', 'Whether one customer can get at another’s data, your system prompt or your internal files.'],
          ['Tools and agents', 'What your agent can be talked into doing with the tools you gave it, and what stops it.'],
          ['Unsafe answers', 'Attempts to push the model past the limits you set for it.'],
        ],
      },
      {
        heading: 'What we review',
        items: [
          ['Design', 'A map of every place that data enters, where it’s stored and who can change it.'],
          ['Rules and standards', 'Where you stand against the EU AI Act, ISO/IEC 42001 and the NIST AI Risk Management Framework.'],
        ],
      },
    ],
    form: {
      heading: 'Ask for an AI review',
      intro: 'A short description is enough to start.',
      choiceLabel: 'What have you built?',
      choices: ['A chatbot on a public model', 'Search over our own documents', 'An agent that uses tools', 'A model we host ourselves', 'Something else'],
      placeholder: 'What can it read, and what can it do? For example: it reads support emails and can issue refunds.',
    },
  },
  {
    path: '/web-development',
    source: 'web-development',
    name: 'Web development',
    short: 'Websites, web apps, stores and dashboards, built by the same team that tests them.',
    title: 'Built by people who also break things',
    lead: 'We build websites and web software, mostly in React, Node.js and WordPress. Security is part of the build and not a line item at the end.',
    groups: [
      {
        heading: 'What we build',
        items: [
          ['Business websites', 'Fast, readable sites that you can update yourself.'],
          ['Web apps', 'Customer portals, booking systems and internal tools in React, TypeScript and Node.js.'],
          ['Subscription software', 'Multi-customer products with accounts, roles and Stripe billing.'],
          ['Online stores', 'Shopify themes and custom checkouts.'],
          ['WordPress', 'Custom themes and plugins, or a clean-up of the one you have.'],
          ['Mobile apps', 'One codebase for iPhone and Android, in React Native or Flutter.'],
          ['Dashboards', 'Your numbers from different places on one page, with the right access for each person.'],
          ['AI features', 'Search, chat and document handling connected to the software you already use.'],
        ],
      },
    ],
    form: {
      heading: 'Tell us about your project',
      intro: 'We’ll reply with questions, and then with a price.',
      choiceLabel: 'What do you want to build?',
      choices: ['A website', 'A web app', 'Subscription software', 'An online store', 'A WordPress site', 'A mobile app', 'A dashboard', 'An AI feature'],
      placeholder: 'Who will use it, what should it do, and when do you need it? A rough budget helps too.',
    },
  },
  {
    path: '/business-formation',
    source: 'business-formation',
    name: 'Company formation',
    short: 'A US LLC, a UK Ltd or a US tax number for founders who live somewhere else.',
    title: 'Open a US or UK company from where you are',
    lead: 'Pick what you need. We prepare the paperwork, file it, and help you apply for a business account. You pay nothing on this page.',
    groups: [],
    form: { heading: '', intro: '', choiceLabel: '', choices: [], placeholder: '' },
  },
  {
    path: '/tax-compliance',
    source: 'tax',
    name: 'Tax and company upkeep',
    short: 'Yearly US filings, sales tax, and changes to your company’s name, address or registered agent.',
    title: 'Keep your company in good standing',
    lead: 'A company comes with yearly filings and a state that wants to know when things change. We prepare and submit both.',
    groups: [
      {
        heading: 'Every year',
        items: [
          ['US returns for foreign owners', 'Forms 1120 and 5472, and the state’s franchise tax.'],
          ['Sales tax', 'Find out where you owe it, register, and file.'],
          ['UK VAT', 'Registration and returns.'],
          ['Bookkeeping', 'Records and statements that match your filings.'],
        ],
      },
      {
        heading: 'When something changes',
        items: [
          ['Name', 'Amended articles filed with the state, usually in 2 to 4 working days.'],
          ['Address', 'Notice to the state and to the IRS, usually in 1 to 3 working days.'],
          ['Registered agent', 'Move from your current agent, usually within a day.'],
          ['Company type', 'From a partnership to an LLC, or from an LLC to a corporation, usually in 5 to 7 working days.'],
        ],
      },
    ],
    form: {
      heading: 'Ask about a filing',
      intro: 'Don’t send tax numbers or ID scans through this form. We’ll arrange a safe way to share them.',
      choiceLabel: 'What do you need?',
      choices: ['Yearly US return', 'Sales tax', 'UK VAT', 'Bookkeeping', 'Change of name', 'Change of address', 'Change of registered agent', 'Change of company type'],
      placeholder: 'Where is the company registered, and when was the last filing?',
    },
  },
  {
    path: '/ecommerce-compliance',
    source: 'ecommerce',
    name: 'Online seller compliance',
    short: 'Tax and account checks for people who sell on Amazon, eBay, Shopify and their own stores.',
    title: 'Sell across borders without a frozen account',
    lead: 'Marketplaces and payment companies ask for documents, and they can hold your money until you send the right ones. We help you get them ready.',
    groups: [
      {
        heading: 'Where you sell',
        items: [
          ['Amazon', 'VAT registration and returns for UK and EU warehouses, and help with 1099-K forms.'],
          ['eBay', 'Cross-border tax reporting and W-8BEN or W-9 forms.'],
          ['Shopify', 'Shopify Tax or Avalara set up to charge the right sales tax in each state.'],
          ['Your own store', 'Terms, privacy policy and cookie consent that match what the store does.'],
        ],
      },
      {
        heading: 'How you get paid',
        items: [
          ['Stripe and PayPal checks', 'The documents they ask for, checked before you upload them.'],
          ['Card data rules', 'A PCI DSS review of how your checkout handles card details.'],
        ],
      },
    ],
    form: {
      heading: 'Ask about your store',
      intro: 'If an account is already on hold, say so and we’ll look at that first.',
      choiceLabel: 'Where do you sell?',
      choices: ['Amazon', 'eBay', 'Shopify', 'My own store', 'Several places'],
      placeholder: 'Which countries do you sell to, and what has the marketplace asked for?',
    },
  },
  {
    path: '/readytitles',
    source: 'domains',
    name: 'Domains',
    short: 'ReadyTitles, our domain service: find a name, move one you own, and set up its records safely.',
    title: 'Find a name that’s free',
    lead: 'ReadyTitles is our domain service. Type a name and we’ll ask each registry whether it’s taken.',
    groups: [
      {
        heading: 'What ReadyTitles helps with',
        items: [
          ['Registering', 'Your name with WHOIS privacy on.'],
          ['Moving', 'Transfer codes, registry locks and DNS records, moved without your site going down.'],
          ['Setting up records', 'Website, email and the SPF, DKIM and DMARC records that stop people forging your address.'],
          ['Buying a taken name', 'We contact the owner and handle the sale for you.'],
        ],
      },
    ],
    form: {
      heading: 'Ask about a domain',
      intro: 'Tell us the name and what you want to do with it.',
      choiceLabel: 'What do you need?',
      choices: ['Register a name', 'Move a name', 'Set up DNS or email', 'Buy a name that’s taken'],
      placeholder: 'For example: move example.com to you, and keep the email working.',
    },
  },
]
