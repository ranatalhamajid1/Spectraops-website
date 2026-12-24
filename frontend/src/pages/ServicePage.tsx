import { Intro } from '../components/Intro'
import type { Service } from '../data/services'
import { DomainSearch } from '../components/DomainSearch'
import { ServiceForm } from '../components/ServiceForm'

export const ServicePage = ({ service }: { service: Service }) => (
  <>
    <title>{`${service.name} | SpectraOps`}</title>
    <Intro title={service.title}>
      <p>{service.lead}</p>
      {service.path === '/readytitles' ? <DomainSearch /> : <a className="button" href="#ask">{service.form.heading}</a>}
    </Intro>
    <div className="offer">
      {service.groups.map((group) => (
        <section key={group.heading}>
          <h2>{group.heading}</h2>
          <dl>
            {group.items.map(([name, description]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{description}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
    <ServiceForm service={service} />
  </>
)
