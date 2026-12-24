import { team } from '../data/team'

export const TeamPhotos = ({ roles = false }: { roles?: boolean }) => (
  <ul className="team" data-roles={roles}>
    {team.map((person) => (
      <li key={person.name}>
        <a href={person.linkedin}>
          <img src={`/team/${person.photo}.webp`} alt="" width="640" height="800" loading="lazy" style={{ objectPosition: person.focus }} />
          <strong>{person.name}</strong>
          {roles && <span>{person.role}</span>}
        </a>
      </li>
    ))}
  </ul>
)
