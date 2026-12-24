export interface Person {
  name: string
  role: string
  photo: string
  linkedin: string
  // Where the face is, for cropping.
  focus: string
}

export const team: Person[] = [
  { name: 'Zohaib Ahmad Tariq', role: 'Chief Executive Officer', photo: 'zohaib', linkedin: 'https://linkedin.com/in/zohaib-ahmad-tariq', focus: '50% 30%' },
  { name: 'Ali Haider', role: 'Chief Operating Officer', photo: 'ali-haider', linkedin: 'https://www.linkedin.com/in/ali-haider-96394b2b3', focus: '50% 40%' },
  { name: 'Rana Talha Majid', role: 'Chief Technology Officer', photo: 'talha', linkedin: 'https://www.linkedin.com/in/rana-muhammad-talha-majid-25233228b', focus: '50% 30%' },
  { name: 'Abdullah', role: 'Chief Financial Officer', photo: 'abdullah', linkedin: 'https://www.linkedin.com/in/abdullah-jamil-798105351', focus: '50% 40%' },
  { name: 'Jamshaid Fareed', role: 'Chief Information Security Officer', photo: 'jamshaid', linkedin: 'https://www.linkedin.com/in/jamshaid-fareed-95706a317', focus: '50% 40%' },
  { name: 'Rao Asad', role: 'Chief Marketing Officer', photo: 'rao-asad', linkedin: 'https://www.linkedin.com/in/rao-asad-665605226', focus: '50% 25%' },
  { name: 'Muhammad Ammar', role: 'Country Head', photo: 'ammar', linkedin: 'https://www.linkedin.com/in/muhammad-ammmar', focus: '50% 45%' },
]
