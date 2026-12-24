import { Intro } from '../components/Intro'
import { TeamPhotos } from '../components/TeamPhotos'

const Team = () => (
  <>
    <title>Team | SpectraOps</title>
    <Intro title="The seven people behind SpectraOps">
      <p>We work from Multan and Islamabad. Each photo links to that person’s LinkedIn profile.</p>
    </Intro>
    <TeamPhotos roles />
  </>
)

export default Team
