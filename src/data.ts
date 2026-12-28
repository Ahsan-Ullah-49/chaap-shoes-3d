export type Tone = { name: string; hex: string | null } // null keeps the leather as it was scanned
export type Note = { foot: 0 | 1; at: [number, number, number]; to: [number, number]; text: string }
export type Shoe = {
  id: string
  name: string
  ground: string
  kind: string
  line: string
  price: number // in rupees; 0 hides every price on the site
  tones: Tone[]
  notes: Note[]
  sink: number
  top: number
}
// Order matters: it is also the order of the ground bands and the texture channels.
// A note is a point on the shoe (10 cm units: across, up, along with the toe at minus) and where its label sits, in percent of the screen height.
export const SHOES: Shoe[] = [
  {
    id: 'thal',
    name: 'Thal',
    ground: 'Dry sand',
    kind: 'Ankle boot',
    line: 'An easy ankle boot with a soft collar and a sole that lets the sand go.',
    price: 0,
    tones: [
      { name: 'Burnt orange', hex: null },
      { name: 'Walnut', hex: '#6b3f25' },
      { name: 'Olive', hex: '#5f6136' },
    ],
    notes: [
      { foot: 0, at: [0.26, 1.3, 1.1], to: [10, -14], text: 'Padded collar' },
      { foot: 0, at: [0.5, 0.15, -0.7], to: [12, 12], text: 'Deep open lugs' },
    ],
    sink: 0.16,
    top: 1.5,
  },
  {
    id: 'potohar',
    name: 'Potohar',
    ground: 'Red clay',
    kind: 'Low lace-up',
    line: 'A light canvas lace-up for warm days, with a thin sole you can feel the ground through.',
    price: 0,
    tones: [
      { name: 'Bone', hex: null },
      { name: 'Ink blue', hex: '#2b3c58' },
      { name: 'Mustard', hex: '#c08a2c' },
    ],
    notes: [
      { foot: 0, at: [-0.1, 0.85, 1.0], to: [-12, -12], text: 'Striped lining' },
      { foot: 0, at: [-0.5, 0.2, -0.7], to: [-14, 8], text: 'One dark line around the sole' },
    ],
    sink: 0.1,
    top: 1.01,
  },
  {
    id: 'skardu',
    name: 'Skardu',
    ground: 'Packed snow',
    kind: 'Tall lace boot',
    line: 'A tall boot that laces up over the ankle and bites before you slide.',
    price: 0,
    tones: [
      { name: 'Coal', hex: null },
      { name: 'Oxblood', hex: '#5d1b20' },
      { name: 'Tan', hex: '#94613a' },
    ],
    notes: [
      { foot: 0, at: [0.14, 1.4, 0.12], to: [12, -12], text: 'Brass hooks' },
      { foot: 0, at: [0.53, 0.32, -0.6], to: [12, 9], text: 'Stitched welt' },
    ],
    sink: 0.2,
    top: 2.05,
  },
  {
    id: 'lahore',
    name: 'Lahore',
    ground: 'Wet cement',
    kind: 'Six-inch boot',
    line: 'A clean six-inch boot for long days in the city, on one flat white sole.',
    price: 0,
    tones: [
      { name: 'Brick red', hex: null },
      { name: 'Camel', hex: '#b58149' },
      { name: 'Black', hex: '#2b2928' },
    ],
    notes: [
      { foot: 0, at: [0.29, 1.9, 0.9], to: [-12, -10], text: 'Padded cuff' },
      { foot: 0, at: [0.38, 0.75, 0.4], to: [-14, 6], text: 'Double white stitch' },
    ],
    sink: 0.09,
    top: 2.12,
  },
]
export const SIZES = [39, 40, 41, 42, 43, 44, 45, 46]
// Paris points: the inside of the shoe is size / 1.5 cm long, with about 1.5 cm of room for the toes.
export const footLength = (eu: number) => (Math.round((eu / 1.5 - 1.5) * 2) / 2).toString()
export const rupees = (n: number) => 'Rs\u00a0' + n.toLocaleString('en-US')
