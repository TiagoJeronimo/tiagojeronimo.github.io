import {
  CircleGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, Plane, PointLight, Raycaster, ShadowMaterial, SpotLight, Vector2, Vector3,
  type Light, type PerspectiveCamera, type Scene,
} from 'three'
import { Butterflies } from './Butterflies.ts'
import { mute, note, thump } from '../../sound.ts'
import { Critters, type Critter } from './critters.ts'
import { combos } from './combos.ts'
import { Bits, Cubes, blown } from '../cubes.ts'
import { POINTER } from '../basics.ts'
import { BARK, BLOSSOM, D, FRUIT, GROUND, LAVA, LEAF, NEAR, NEVER, RING, STONE, W, WATER, WOOD, any, deal, drawn, rnd, shade, step, tileAt, tx, tz, type Isle, type Thing, type Tree } from './grid.ts'
import { beach, islet } from './isles/beach.ts'
import { garden } from './isles/garden.ts'
import { island } from './isles/island.ts'
import { meadow } from './isles/meadow.ts'
import { mountain } from './isles/mountain.ts'
import { snow } from './isles/snow.ts'
import { swamp } from './isles/swamp.ts'
import { newland, volcano } from './isles/volcano.ts'
import { hush, music } from './music.ts'
import { wishes, type Friend } from './wishes.ts'

// The world is a handful of isles. Only the first is there at the start; each of the others comes up
// out of the sea when the right thing is found on one that is already there. Every isle has its own file:
// its map, its look, and the things on it.
export const ISLES: Isle[] = [island, meadow, snow, mountain, swamp, beach, volcano, newland, garden, islet]

const PET = 1e6 // picked ids from here up are animals
const BEES = 0.25 // share of tiles that flower only once the bees are out
const FLOOR = new Plane(new Vector3(0, 1, 0), -GROUND)
// Where a game is kept between visits, one per island. A saved game is a list of knocks on things, each named by its isle,
// its letter on the map and its turn among those with that letter: so it survives an isle being moved or reshaped.
// The number goes up when that naming changes, and older games start over.
const STORE = 'wake-the-island/3/'
/** The saved game of an island is thrown away: it starts over. */
export const forget = (seed: number) => {
  try {
    localStorage.removeItem(STORE + seed)
    localStorage.removeItem(`${STORE}${seed}/notes`)
    localStorage.removeItem(`${STORE}${seed}/said`)
  } catch {
    // no storage, nothing to forget
  }
}
// What the animals say to a pat.
const VOICES: Record<string, string> = {
  bird: 'tweet', bunny: 'squeak', tortoise: 'hmm', duck: 'quack', chick: 'cheep', penguin: 'honk', beaver: 'chrr', frog: 'ribbit', crab: 'clack', mole: 'snf',
  snail: 'squish', balloon: 'whoosh', capybara: 'mm', axolotl: 'blip', bottle: 'clink', marmot: 'eep', goat: 'meh', fox: 'yip', dragon: 'rawr', fish: 'blub', owl: 'hoo', ghost: 'boo', bat: 'eek', eagle: 'kree', squirrel: 'chk', flock: 'tweet', sparrow: 'chirp', nestling: 'peep',
}
const DAYTIME = ['bird', 'bunny', 'tortoise', 'duck', 'chick', 'penguin', 'beaver', 'crab', 'mole', 'marmot', 'goat', 'dragon'] // who sleeps at night
/** The flag an isle puts up once all of it is awake and found: its colour, and what a click on it says. */
const FLAGS: Record<string, [number, string]> = {
  island: [0xe9806f, 'The island’s flag. Everything here is found, and it is still just a place. Finishing a thing does not change the thing. It changes how long you look at it.'],
  meadow: [0xffd45c, 'The meadow’s flag. All of it done, in an afternoon. You will remember the part where it was not finished yet. That was the good part, it turns out.'],
  snow: [0x7fb6e0, 'The snow’s flag. Nothing left to thaw. It was easier to love when it needed you. Most things are. Stay anyway.'],
  mountain: [0xc4a4f0, 'The mountain’s flag. You got to the top of everything there is here. The view is of the other things you finished. It is a nice view. It is not a plan.'],
  swamp: [0x9be3d0, 'The swamp’s flag. Even the swamp is complete now, and it never asked to be. Some things were fine unfinished. You fixed them too.'],
  beach: [0xff9ab0, 'The beach’s flag. Every shell turned, every plug pulled. The tide will not notice. You did it for the tide anyway. That is most of what anyone does.'],
  volcano: [0xff8a3c, 'The volcano’s flag. All found, on a thing that could go off again whenever it likes. Finished is only ever finished for now. The flag knows. It is up regardless.'],
  newland: [0xf5e04a, 'The new land’s flag. It is an hour old, and already there is nothing left to find on it. It would like you to know it is doing its best.'],
  garden: [0x8fd16b, 'The garden’s flag. Everything picked, everybody fed. A garden is the one thing you finish that starts again by itself. It will not hold that against you.'],
  islet: [0xfff3df, 'The islet’s flag. A whole island, completed, that nobody needed you to find. Nobody was counting but you. That has never once stopped you.'],
}
/** What a tip says when there is nothing left to tip: one after another, for whoever keeps asking. */
const SPENT = [
  'There is nothing left that I know of. You found the lot. You may now have the feeling you came for. Take your time with it.',
  'Still nothing. I checked again while you were clicking. It is all found. You can stop being thorough now. I know you cannot.',
  'No tips left. I could make one up, but you would go looking, and I would have to live with that.',
  'Nothing. The island is finished and you are still here, which is the nicest thing anybody has said about it.',
  'There is one thing left to find, and it is the door. No hurry. I only mention it.',
  'I have run out of things to point at. This is new for both of us. We could just look at it for a bit.',
]
/** What is said when the fox is patted: one of these each time (see `patFox`). */
const FOX_PATS = [
  'The fox takes the pat and looks at the horizon, as if it were a coincidence. You are both in on it. That is most of what company is.',
  'The fox lets you pat her. She leans in a little, and then remembers herself. Wanting things is fine. It is being seen wanting them.',
  'A pat for the fox. She acts as if it happens all the time. It is the acting that gives her away.',
  'The fox holds very still for the pat, the way you do when something nice is happening and you would like not to scare it off.',
  'The fox likes the pat. She is also watching herself like it, from a little way off. That is the trouble with being clever.',
  'The fox stands still for the pat. Only for a second. She has a whole island to be unimpressed by, and it will not do itself.',
  'Another pat for the fox. She had told herself she would not count them. She is on a number anyway.',
  'The fox goes everywhere and stays nowhere, and calls that freedom. Then somebody pats her, and she stays for that.',
  'The fox takes the pat well. She has read that you are meant to let people be kind to you. She is practising. You are the practice.',
  'The fox takes the pat. She will think about it later, when you are not looking, at some length. For now she has somewhere to be. She does not.',
]
/** And when she is patted in the middle of something: at the water, before the windmill, on a shore looking across, out at night. */
const FOX_AT: Record<string, string> = {
  drink: 'The fox looks up from the water with a wet chin. She was having a moment with her reflection. It did not go anywhere, and neither did she.',
  sails: 'The fox was watching the sails go round. They work very hard to stay exactly where they are. She did not say it reminded her of anyone.',
  shore: 'The fox was looking at the place across the water. It is probably the same over there. She would still like to be sure.',
  night: 'A pat in the dark for the fox. She was up anyway. She says the night is quieter. She means there is nobody to be fine in front of.',
}
const AIRY = ['bubble', 'arrow', 'glow', 'star', 'balloon', 'beam', 'sails', 'bat', 'ghost'] // what is never on the ground of a tile (see `taken`)
const FLIERS = ['bird', 'owl', 'dragon'] // who comes down out of the air onto a spot (see `perched`)
const SMALL = ['bunny', 'chick', 'marmot'] // who makes off when a dragon comes over
const TILT = 0.72 // how steeply the camera looks down, from where it takes in the whole world
const STIR = 4.5 // how hard a thing still to be found stirs: about an eighth bigger for a moment (a knock is a quarter)
const BREATH = 2.4 // how long something found has the picture to itself before a word is said about it (seconds)
const STEP = 1.045 // how much too far in a view goes that is taken to look at something, before it steps back
const NEAREST = 11 // how near the camera may come to what it looks at
const ALONG = 26 // how far off it stays from something it is going along with: the bird on its way, the seeds on the wind
/**
 * The colour a plain patch of the picture has by the time it is on the screen. The last step of drawing presses the
 * colours together a little ("neutral" tone mapping, as three.js does it: this is the same sum). The page takes this
 * colour, so that nobody can tell where the picture ends and what is round it begins.
 * ponytail: where this sum lands on a half the graphics card may round the other way, and the two are then one level of
 * 255 apart in one channel, which nobody can see. Should it ever show: snap the picture's colour to a whole level first.
 */
const toned = ({ r, g, b }: Color) => {
  const low = Math.min(r, g, b)
  const off = low < 0.08 ? low - 6.25 * low * low : 0.04
  const peak = Math.max(r, g, b) - off
  const top = peak < 0.76 ? peak : 1 - 0.0576 / (peak - 0.52)
  const grey = 1 - 1 / (0.15 * (peak - top) + 1)
  const press = (v: number) => (((v - off) * top) / peak) * (1 - grey) + top * grey
  return _c.setRGB(press(r), press(g), press(b))
}
/**
 * A line that has been said, as the map's log keeps it: the line, who or what it is about (see `Island.say`), the tile
 * that is on (-1 for none: somebody who moves about is found by name), and the colour of the thing, as hex (or nothing).
 */
export type Said = [line: string, about: string, tile: number, color: string]
type About = [about: string, tile: number, color: string]
/** That, for whatever is being knocked on or patted right now, with what the thing looks like: its boxes. */
type Topic = [...About, boxes?: number[][]]
const NOBODY: About = ['', -1, '']
/**
 * How many seconds a line needs on the screen to be read, by somebody who is also watching an island: longer for a
 * longer one, within reason. (The pace has been set by ear, twice: first it was too fast, then, at 2.5 seconds and 0.42
 * a word, a bit too slow.)
 */
export const held = (text: string) => Math.min(11, Math.max(3.5, 2 + text.split(' ').length * 0.32))
/** And how many seconds longer a line stays when nothing is waiting to be said after it. */
export const LINGER = 4
// What the game says when it notices how it is being played. Each of them once, ever.
const NOTICED = {
  nothing5: 'Five knocks, and nothing. Some things are just things. This is one of them.',
  nothing10: 'Ten knocks on the same thing. It has not changed. Have you?',
  nothing20: 'Twenty. All right. It is not going to open. But it has never had this much attention, and it would like to say thanks.',
  ground: 'You keep poking the ground. It is ground. It was always going to be ground.',
  hammer: 'Easy. It is an island, not a lift button.',
  away: 'You went away for a bit. It is fine. The island does this when nobody is looking, too.',
  away2: 'Back again. Nothing fell apart without you. Try not to take that personally.',
  nudge: 'Third tip. No judgement. The button is right there. Somebody put it there.',
  stones: 'Ten stones. There is nothing down there to hit. That was never the point of stones.',
  night: 'It has been night for a while now. Some of them would like to get up. No rush. It is your night.',
  hundred: 'A hundred knocks. Somewhere a number went up, and you felt slightly better. That is the whole trick. It works on me too.',
  snails: "All ten snails. Nobody asked. There was a number with 'of ten' next to it, and that was enough. That is how they get us.",
  again: 'Again. It is the same island, more or less. You know that. Here we both are.',
  unturned: 'You have not turned the world round once. It has a back. Things are kept there.',
}
const FLOAT: Record<string, number> = { duck: 0.4, penguin: 0.18, beaver: 0.2, frog: 0.42, fish: 0.36, axolotl: 0.26 } // how high each swimmer rides
const CLOUD = [[0, 0, 0, 1.5], [1, -0.1, 0.2, 1.1], [-1, -0.15, -0.1, 1.0], [0.3, 0.6, -0.2, 0.9], [-0.4, 0.1, 0.7, 0.8]]
// Tree tops, as [x, y, z, width, height, depth, shade] measured from the top of the trunk. In every one of them the faces
// of two boxes are either well apart or well inside each other, so that nothing looks like it is clipping.
const CANOPIES = [
  [[0, 0.45, 0, 1.3, 1.1, 1.3, 0], [0.55, 0.1, 0.45, 0.8, 0.7, 0.8, 1], [-0.5, 1.0, -0.5, 0.7, 0.6, 0.7, 2]],
  [[0, 0.5, 0, 1.1, 1.3, 1.1, 0], [0.1, 1.3, 0.1, 0.6, 0.5, 0.6, 2], [-0.5, 0.3, 0.4, 0.7, 0.6, 0.7, 1]],
  [[0, 0.4, 0, 1.4, 0.9, 1.2, 0], [-0.15, 0.95, 0, 0.8, 0.5, 0.8, 1], [0.6, 0.35, 0.55, 0.5, 0.5, 0.5, 2]],
  [[-0.15, 0.4, 0.1, 1.1, 1.0, 1.1, 0], [0.45, 0.75, -0.25, 0.9, 0.8, 0.9, 1], [-0.6, 0.95, -0.4, 0.5, 0.4, 0.5, 2]],
]
// Where blossom comes out on the old tree, which has the first of those shapes: a few small flowers on the faces nothing
// else covers, all the way round and on top. Mostly white, with some of a deeper pink, like a cherry in spring. A lot
// for each of its three boxes (the big light one, the darker one low down, the pale one up top), each in colours that
// show against the pink behind them.
const FLOWERS: [spots: number[][], colors: number[]][] = [
  [[[0.25, 1.0, 0.3], [-0.45, 1.0, 0.1], [0.05, 1.0, -0.5], [-0.35, 0.6, 0.65], [0.4, 0.75, 0.65], [0.3, 0.5, -0.65], [0.65, 0.7, -0.2], [-0.65, 0.5, 0.35], [-0.65, 0.15, -0.3]], [0xffffff, 0xf27aa8, 0xffffff]],
  [[[0.95, 0.2, 0.3], [0.5, 0.05, 0.85]], [0xffffff, 0xffeaf2]],
  [[[-0.5, 1.3, -0.45], [-0.85, 1.0, -0.55]], [0xf27aa8, 0xffffff]],
]
// Where the apples hang on each of them: three spots, each in the middle of a face that nothing else covers.
const APPLES = [
  [[-0.3, 0.3, 0.65], [0.95, 0.15, 0.5], [-0.65, 0.35, 0.1]],
  [[0.55, 0.4, 0.2], [0.25, 0.7, 0.55], [-0.5, 0.25, 0.75]],
  [[-0.3, 0.35, 0.6], [0.85, 0.3, 0.55], [-0.7, 0.45, -0.1]],
  [[-0.2, 0.3, 0.65], [0.9, 0.7, -0.2], [-0.7, 0.3, 0.2]],
]

export interface GameState {
  /** 0..100: share of the land that is alive. */
  life: number
  found: number
  /** Things to find on the land there is so far. */
  total: number
  hint: string
  /** That line is up: it stays for as long as it takes to read and a little more, and then goes. */
  shown: boolean
  /** How many lines are waiting their turn behind it. */
  waiting: number
  /** The lines that have gone to the log without being said out loud, and have not been looked at there. */
  fresh: string[]
  /** Nothing has been found for a good while, though there is something to find. */
  stuck: boolean
  /** Which of the ways of getting about have been used, on this machine, ever: m for moving the view, z for zooming, t for turning the world. */
  known: string
  /** Where the things still to be found stand, on the land there is so far: their tiles. A tip about a thing no longer among them has been seen to. */
  left: number[]
  /** The tiles where a thing stood and nothing stands any more: a line about it leads nowhere now. */
  gone: number[]
  done: boolean
  /** What the cursor is resting on, in a word or two; empty over nothing in particular. */
  tip: string
  /** Clicks that counted, so far. */
  knocks: number
  /** Found and all there are: pairs of things that do something together. */
  combos: number[]
  /** Found and all there are: things nobody has to find. */
  secrets: number[]
  /** Found and all there are: snails, one hiding on each of the ten isles. */
  snails: number[]
  friends: Friend[]
  /** The isles as they stand on the map: what has been found on each, out of what there is. */
  isles: Place[]
  /** Every secret there is: found ones by name, the others by a riddle if a bottle has brought one, and all of them with a picture. */
  finds: Find[]
  /** The same for the combos, without pictures. */
  pairs: { name?: string; hint?: string }[]
  /** A few more true things about how this island was played, for the card at the end. */
  notes: string[]
  /** Knocks on nothing, minutes it took, and pats given: the three tiles under the four at the end. */
  tally: [number, number, number]
  /** What is being said out loud at the end, a line at a time; empty when nothing is. */
  /** The ending, while it rolls up over the picture like the credits of a film: what it says, a paragraph each. */
  credits: string[]
  /** How many seconds that roll takes, and how many times it has started: at every start the page rolls it from the top. */
  rolling: number
  rolled: number
  /** Everything that has been said so far, the latest last: each line once, with who or what it is about (see `Island.say`). The map has a page for it. */
  said: Said[]
  /** The end has been said, or cut short: the card may come up. */
  ended: boolean
  /** It was the player who cut it short: the card need not wait a breath first. */
  cut: boolean
}
/** One secret, for the map. */
export interface Find {
  /** Which picture goes with it. */
  icon: string
  name?: string
  hint?: string
}
/** One isle, for the map. */
export interface Place {
  id: string
  /** Where its middle is, in tiles from the north-west corner of the map. */
  x: number
  z: number
  /** Up out of the sea. */
  open: boolean
  /** 0..100: how much of it is alive. */
  life: number
  /** Things found on it and things there are, then the same for its secrets. */
  found: number[]
  secrets: number[]
  /** Its snail: undefined if it has none, otherwise whether it has been found. */
  snail?: boolean
}

const _c = new Color()
const _p = new Vector3()

/** The whole game: dry land that wakes up wherever water reaches, and more of it to find. */
const EDGE = 2.5 // the room, in tiles, the camera leaves round the action it follows: about as far as ground wakes beside water

/**
 * The view that keeps the action in the picture along with what the player is looking at. Nothing, if it is all in view already.
 * @param points where the action is: x and z of each place
 * @param look the point on the ground the player's own view is centred on
 * @param yaw which way the camera faces
 * @param own how far off the player's own view is
 * @param tan the tangent of half the camera's angle of view, top to bottom
 * @param aspect how much wider than high the screen is
 * @param pitch how steeply the camera looks down
 * @param words the share of the screen, at the bottom, that the words lie across
 * @returns x and z of the point to look at, and how far off to be: never nearer than the player's own view
 */
export function framed(points: number[][], look: number[], yaw: number, own: number, tan: number, aspect: number, pitch: number, words = 0) {
  if (!points.length) return
  // Across the screen and up it, along the ground: how far the action reaches from the middle of the player's view.
  const [ax, az, bx, bz] = [Math.cos(yaw), -Math.sin(yaw), -Math.sin(yaw), -Math.cos(yaw)]
  let [left, right, near, far] = [0, 0, 0, 0]
  for (const [x, z] of points) {
    const [a, b] = [(x - look[0]) * ax + (z - look[1]) * az, (x - look[0]) * bx + (z - look[1]) * bz]
    left = Math.min(left, a)
    right = Math.max(right, a)
    near = Math.min(near, b)
    far = Math.max(far, b)
  }
  // For every unit the camera is off, this much ground shows: to either side, towards the camera, and away from it.
  // More of it away than towards, since the camera looks down at a slant.
  const side = tan * aspect
  const front = (tan * (1 - words)) / (Math.sin(pitch) + tan * Math.cos(pitch))
  const back = (tan * (1 - words)) / (Math.sin(pitch) - tan * Math.cos(pitch))
  if (-left < own * side - EDGE && right < own * side - EDGE && -near < own * front - EDGE && far < own * back - EDGE) return
  const off = Math.max(own, ((right - left) / 2 + EDGE) / side, (far - near + 2 * EDGE) / (front + back))
  // Its middle: half way across the action, and as much nearer the camera as the slant asks for, so that what is furthest
  // off and what is nearest keep the same room.
  const [a, b] = [(left + right) / 2, (near + far) / 2 + (((far - near) / 2 + EDGE) * (front - back)) / (front + back)]
  return [look[0] + a * ax + b * bx, look[1] + a * az + b * bz, off]
}

export class Island {
  private group = new Group()
  readonly solid = new Cubes(16000, new MeshStandardMaterial({ roughness: 0.9 }), 'wind')
  readonly wet = new Cubes(800, new MeshStandardMaterial({ roughness: 0.15, transparent: true, opacity: 0.72 }), 'waves')
  readonly bits = new Bits(1600)
  readonly critters = new Critters()
  private butterflies = new Butterflies()
  private key = new DirectionalLight(0xffdebc, 2.6)
  private sky = new HemisphereLight(0xdcd6ff, 0xffd9c4, 1.45)
  readonly things: Thing[] = []

  // Per tile.
  readonly mark: string[] = new Array(W * D).fill(' ')
  readonly isle = new Uint8Array(W * D)
  readonly exists = new Uint8Array(W * D)
  readonly h = new Float32Array(W * D) // height of its top
  readonly bed = new Uint8Array(W * D)
  readonly filled = new Uint8Array(W * D)
  readonly blocked = new Uint8Array(W * D)
  readonly alive = new Uint8Array(W * D)
  readonly wakeAt = new Float32Array(W * D).fill(Infinity)
  readonly cap = new Int32Array(W * D)
  readonly pool = new Int32Array(W * D).fill(-1) // its water, or its lava
  readonly lid = new Int32Array(W * D).fill(-1) // ice or turf over a bed
  private turf = new Uint8Array(W * D)
  private hot = new Uint8Array(W * D) // a bed for lava
  readonly standing: number[][] = Array.from({ length: W * D }, () => [])
  private dress: number[][] = Array.from({ length: W * D }, () => []) // straw, reeds, snow or pebbles lying on it
  private spots: number[][][] = [] // what grows on each tile and where: [x, z, half its width, its cubes...], from the middle of the tile

  // Per isle.
  readonly open = ISLES.map((_, s) => s === 0)
  readonly tiles: number[][] = ISLES.map(() => [])
  private asleep: number[][][] = ISLES.map(() => []) // [cube, tile] of everything that pops in when it rises
  readonly sleepers: Critter[][] = ISLES.map(() => []) // animals that turn up with it
  readonly quota = ISLES.map(() => 0) // things to find on it
  readonly awake = ISLES.map(() => 0) // tiles alive on it
  private foundOn = ISLES.map(() => 0) // things found on it

  time = 0
  /** Loose notes the isles keep between their things: is the river running, which well stands open. */
  readonly memo: Record<string, number> = {}
  /** Called for every tile that water or lava arrives in. */
  readonly onFill: ((tile: number) => void)[] = []
  /** Called every frame. */
  readonly ticks: ((dt: number, time: number) => void)[] = []
  readonly perches: number[][] = []
  readonly rests: number[][] = [] // low places for something small that flies to settle on (the lily pads): x, the height of the top, z
  /** Ways over the water for whoever goes on foot: from a tile to a tile, by these points, while `open` says so. */
  private ways: { a: number; b: number; via: number[][]; open: () => boolean }[] = []
  private lanes = new Map<number, number[]>() // where to walk on a tile a bridge leaves from: to one side, clear of its signpost
  readonly roofed = new Uint8Array(W * D) // something hangs low over it (the swing): whoever is tall goes round
  /** The fox, and what she is up to: see `roam`. */
  fox?: Critter
  /** A thought bubble with a question mark over somebody, for so many seconds (made in `wishes.ts`, with the other bubbles). */
  think?: (c: Critter, seconds: number) => void
  private woke = 0 // when she was woken
  private den = { tile: -1, trail: [] as number[][], errand: undefined as (() => void) | undefined, tries: 0, steps: 0, out: false, abed: false, sat: false, hint: false, fresh: -1, doing: '', until: 0, bag: [] as number[], rounds: 0, told: new Set<string>() }
  readonly showers: number[][] = [] // where it rains: x, z, until
  private bees: number[] = []
  /** Seeds the flock still carries. */
  seeds = 0
  night = false
  private dusk = 0
  private turned = 0 // how far the clock of that has run: 0 day, 1 night (`dusk` is this, eased)
  private ink?: string // the colour of the words, as last set: not yet, to begin with, so that the first frame sets it whatever was there before
  private glows: number[][] = []
  private drift?: { cubes: number[]; x: number; z: number; to: number[]; then?: () => void; busy: boolean }
  private falls: number[][] = [] // wherever water or lava goes over an edge: see `pour`
  private tick = 0
  private flows = 0
  private todo: { at: number; run: () => void }[] = []
  private lifeCount = 0
  private total = 0
  private found = 0
  private lastFind = 0
  private nudges = 0
  private spent = 0 // how many times a tip has been asked for with nothing left to tip
  private hint = 'It has not rained here in a long time. Nobody is coming to fix it. Well. You came. Poke around.'
  private lines: string[] = [] // what is waiting to be said, in the order it will be
  private queued = new Map<string, number>() // and since when each of them has waited
  private heard: Said[] = [] // everything that has been said on this island, the latest last: each line once, with who or what it is about
  private whose = new Map<string, About>() // who or what a line is about, from when it is said until it comes up
  private wentOff: [object | undefined, number] = [undefined, 0] // the camera's last move of its own, and when it set off (see `update`)
  private pending?: { thing: Thing; stands: () => boolean } // while a knock that may be followed by more is being heard: on what, and whether what it says will still stand (see `say`)
  private spoke = new Map<Thing, number>() // how many lines have waited to be said about each thing (see `say`)
  private still = 0 // until when nothing new is said: something worth watching has just happened (`breath`)
  private early = new Map<string, Thing>() // the lines said about a thing while it was still to be found, and which thing
  private topic: Topic = NOBODY // who or what is being knocked on or patted right now: what that brings about is said about them
  private shooting?: Critter // the falling star
  private sketches = new Map<string, number[][]>() // what a thing that lines are about looks like, by the name it goes by in the log: its boxes
  private fresh: string[] = [] // the lines that went to the log without being said out loud, and have not been looked at there
  private stuck = false // nothing found for a good while, and there is something to find: the button for a tip says so
  private beckon = 6 // when the thing to start with stirs next, for as long as nothing has been found
  private twitch = 9 // when one of the things still to be found stirs next: any of them that is in the picture
  private far = 0 // how far off the camera stands to take in the whole world, as last worked out
  private spare = 0 // the share of the picture's height kept clear at the bottom for the line being said, on a narrow screen
  private view = [0, 0, 1] // where the camera really is: the player's own view, with whatever it is off looking at mixed in
  private until = 9 // when the line that is up has had its time, and the next may take its place
  private jump = -1 // while a click is being dealt with: how many lines it has brought about so far. Below 0 otherwise.
  private done = false
  private over = false
  private sent = ''
  private knocks = 0
  private extras = { combo: [0, 0], secret: [0, 0] } // found, and how many there are
  // Every secret and every combo: its riddle, whether a bottle has told it, its name once found; a secret also has a picture and a place.
  private finds: (Find & { riddle?: string; told?: boolean; at?: () => number[] | undefined })[] = []
  private pairs: { name?: string; riddle?: string; told?: boolean }[] = []
  private hive = [0, 0, 0, -99] // where the bees came out, and when
  private greeted = new Set<Critter>() // the snails that have been said hello to
  private hinted = new Set<Thing>() // the things a bottle has given a clue for
  private turns = new Map<string, number>() // how many things each letter of each isle's map has made so far
  private hid = ISLES.map(() => [0, 0]) // secrets found on each isle, and how many it has
  private laying = -1 // the isle being laid out, while the world is built
  private snailOn: (boolean | undefined)[] = ISLES.map(() => undefined)
  private snails = [0, 10]
  /** Which island this is: 0 as drawn, any other number dealt out afresh. */
  readonly seed: number
  /**
   * A repeatable random number for how the scenery looks: the shape and height of a tree, which way a rock lies, where grass
   * and flowers come up. The same on every visit to one island, different from island to island; island 0 is the world as drawn.
   */
  private chance = (n: number) => rnd(n + this.seed * 7919)
  private at = new Vector3() // where in the world the cursor points
  private aimed = false
  private outside = false // the cursor is on a button or a card: nothing in the world is under it
  private soft = new Set<number>() // cubes that lean away from the cursor: grass, flowers, straw and reeds
  private leaning = new Map<number, number[]>() // those that are leaning now: how far in x and z, how far they should, and the ground they stand on
  readonly touch = matchMedia('(pointer: coarse)').matches // a finger, not a mouse: some lines say so
  private lamps: Light[] = [] // the lights that only burn at night: the lighthouse, the fireflies
  // The few fireflies that carry a real light about: how each drifts, and when it goes out. Real lights are dear to draw.
  private fireflies = Array.from({ length: this.touch ? 3 : 6 }, () => ({ lamp: this.candle(), drift: new Vector3(), until: 0 }))
  // Where the view is being taken, to stay there: to a tip or a friend; (auto) in for a look at a thing just finished;
  // or (at) along with something on the move, until it is gone or its time is up.
  private going?: { x: number; z: number; zoom: number; at?: () => number[] | undefined; until?: number; since?: number; past?: number }
  private following?: Critter
  private arrow?: Critter
  private pointing?: () => void
  private tune = 0
  /** Everyone there is to meet. */
  readonly friends: Friend[] = []
  /** Asked when something with nothing to break and no use of its own is knocked on. The first to say yes has dealt with it. */
  readonly onKnock: ((thing: Thing) => boolean)[] = []
  /** What a friend's wish, once told, asks to be knocked on: what one of these says yes to stirs, until it is granted. */
  readonly wanted: ((thing: Thing) => boolean)[] = []
  /** Called when night falls, and when it lifts. */
  readonly onNight: ((night: boolean) => void)[] = []
  /** Shows a word floating up from a place on the screen. The page sets it. */
  pop?: (word: string, x: number, y: number) => void
  // The saved game: what the player did and when. Putting it back is doing it all again, fast and without the show.
  private log: (string | number)[][] = []
  private store = ''
  private fast = false
  private stirred = 0 // when anything last filled, woke or rose
  private acts: Record<string, () => void> = {}

  private camera?: PerspectiveCamera
  private raycaster = new Raycaster()
  private ndc = new Vector2(2, 2)
  private yaw = -0.55
  private zoom = 1
  private pan = new Vector3() // where the view has been moved to, from the middle of the land
  private centre = new Vector3()
  private goal = new Vector3()
  private span = 0 // how far the land reaches from its middle
  private reach = 0
  private press?: { x: number; y: number; last: number; moved: boolean; turn: boolean; grab: Vector3 | null }
  private fingers = new Map<number, number[]>() // where each pointer is, to tell a pinch from a drag
  private keys = new Set<string>()
  private show?: { x: number; z: number; zoom: number; until: number; free?: boolean; from?: number; takes?: number } // somewhere the camera has gone to look, and since when and for how long, if it is to get there in a set time
  // Following the action. Where something set off by a knock is on the move right now (water or lava creeping along its bed,
  // the snowball, the freed bird, the frog's cloud and its rain), each place until a little after it was last seen there;
  // the animals that are part of it, and until when; the wider view that keeps it all in the picture; how far the camera has
  // gone over to that view; and whether the player has taken the view in hand, which ends the following until things settle.
  private action: number[][] = []
  private watched: [Critter, number][] = []
  private wide = { x: 0, z: 0, zoom: 1 }
  private widen = 0
  private mine = false
  private blend = 0 // how far it has gone there
  private pitch = TILT // how steeply the camera looks down right now
  /** 0 from where the whole world is in view, 1 right up close. */
  near = 0
  private paper = '' // the colour of the page, as last set
  // What the game has noticed about how it is being played. It is kept between visits, next to the game and apart from it:
  // knocks that came to nothing, pokes at the ground, pats by who got them, the longest the player left it alone (seconds),
  // whether the world was ever turned, nudges asked for, stones thrown, seconds played, how many of those it took to
  // wake the whole world, what has been said about any of it already, and when it was last written down.
  // And which ways of getting about have been used on this island (m for moving the view, z for zooming, t for
  // turning the world): the hint for each shows until then, on every new island, and not again on one come back to.
  private notes = { idle: 0, ground: 0, pats: {} as Record<string, number>, quiet: 0, turned: false, nudged: 0, stones: 0, played: 0, took: 0, said: [] as string[], seen: 0, known: '' }
  private unsaved = 0 // seconds since that was last written down
  private fussed = new Map<Thing, number>() // how often each thing has been knocked on to no purpose, or once too often
  private clicks: number[] = [] // when the last few clicks came, to tell hammering from knocking
  private input = 0 // when the player last moved at all, by the clock on the wall; 0 until they first do
  private nightFor = 0 // how long it has been night
  private reel?: { lines: string[]; seconds: number } // the ending, while it rolls: what it says and for how long
  private reels = 0 // how many times it has rolled: a click on the balloon rolls it again
  private ended = false // it has been said: the card may come up
  private hush?: () => void // cuts it short, while it rolls
  private cut = false // the player did: with a click on the picture or on the balloon, or the space bar
  private gust = 0 // how hard the wind blows: 0 until the windmill turns
  private abed = new Set<Critter>() // who has yawned and turned in
  /** Who is sitting on the tortoise, if anyone is. */
  seat?: Critter
  private seated = false // and whether it has got there yet
  private rider?: [Critter, (c: Critter) => void, number] // a bunny riding the tortoise: what it did before, and until when it rides (0 while it is on its way up)
  private stone?: Critter // the one flat stone there is to skip
  private blooms: number[] = [] // the head of every flower: they shut at night
  private shaking = 0
  private orbit = 0 // until when the camera drifts round the finished world
  /** Development only (`?ending` in the address): the ending is played at once, as if everything were done. It counts for nothing. */
  preview = false
  /** Development only: play the ending again from the start, whatever the saved game has already seen of it. */
  replayEnding() {
    this.preview = true
    this.over = this.ended = false
    this.reel = this.hush = undefined
    this.reels++
  }
  private lifting = -1 // how much of the picture the line across the bottom takes, eased (see `update`): not yet worked out, to begin with
  private hover = -1
  private label = ['', 9, 9, 0] as [string, number, number, number] // what the cursor last rested on, where it was then, and where the camera was
  private bg = new Color(0xecdbbd)
  private haze = new Fog(0xecdbbd, 30, 60) // the far side of the land fades a little into the paper (its colour is `bg`)
  private gold = 0 // how far into the golden light between day and night
  private petals = 0 // until when blossom falls on a world just won
  private warming = true // the picture is still getting up to pace: see `update`
  private calm = 0 // frames in a row that came without a stall
  private drawn = 0 // when the last frame was drawn, by the clock on the wall
  private born = performance.now()
  private flags = ISLES.map(() => false) // the isles that have put their flag up
  private flagged = 0 // when that was last looked into
  private shadow = new ShadowMaterial({ color: 0x6d4a7a, opacity: 0.25 }) // the shade the land throws on the paper below: plum by day, a deep navy by night
  private scene: Scene
  private canvas: Element // what the world is drawn on. The map has small canvases of its own, and those are not the world.
  private report: (state: GameState) => void

  /** @param seed 0 for the world as drawn; any other number deals the things on it out afresh, the same way every time */
  constructor(scene: Scene, canvas: Element, report: (state: GameState) => void, seed = 0) {
    this.scene = scene
    this.canvas = canvas
    this.report = report
    this.seed = seed
    const { solid, wet, key } = this
    this.critters.held = (c) => c.thing !== undefined && !!this.things[c.thing].hits // a thing with knocks left in it still has hold of whoever is in it

    ISLES.forEach((isle, s) => {
      this.laying = s
      const { high } = drawn(isle, seed)
      deal(isle, seed).forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] !== ' ') this.lay(isle.at[0] + i + (isle.at[1] + j) * W, row[i], s, Number(high?.[j]?.[i]) || 0)
      })
      isle.done?.(this, s)
    })
    this.laying = -1
    combos(this)
    wishes(this)
    this.hideSnails()
    this.rareVisitor()
    this.fallingStars()
    for (const tile of this.tiles[0]) this.exists[tile] = 1
    this.total = this.tiles[0].length
    this.surface(0, 0)
    this.fit()
    this.centre.copy(this.goal)
    this.span = this.reach

    key.castShadow = true
    // Just enough nudge to keep stripes off flat ground: more, and a shadow starts a little way from what casts it (a blade of grass seems to float).
    key.shadow.bias = -0.0001
    key.shadow.normalBias = 0.01
    this.shadows(0)
    Object.assign(key.shadow.camera, { near: 1, far: 120 })
    const floor = new Mesh(new CircleGeometry(300, 32), this.shadow)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    wet.mesh.castShadow = false
    this.butterflies.mesh.scale.setScalar(0.28)
    this.group.add(solid.mesh, wet.mesh, this.bits.mesh, this.critters.mesh, this.butterflies.mesh, key, key.target, this.sky, floor)
    scene.add(this.group)
    scene.background = this.bg
    this.haze.color = this.bg
    scene.fog = this.haze

    addEventListener('pointermove', this.onMove)
    addEventListener('pointerdown', this.onDown)
    addEventListener('pointerup', this.onUp)
    addEventListener('pointercancel', this.onUp)
    addEventListener('wheel', this.onWheel, { passive: false })
    addEventListener('contextmenu', this.onMenu)
    addEventListener('keydown', this.onKey)
    addEventListener('keyup', this.onKey)
    addEventListener('blur', this.onBlur)
    if (typeof window !== 'undefined' && import.meta.env.DEV) Object.assign(window, { island: this }) // to poke at from the console. There is no window when the tests play the game.
    this.store = STORE + seed
    try {
      Object.assign(this.notes, JSON.parse(localStorage.getItem(`${this.store}/notes`) ?? '{}'))
      // (A list from before the lines said who they were about is dropped: putting the game back makes a new one.)
      this.heard.push(...(JSON.parse(localStorage.getItem(`${this.store}/said`) ?? '[]') as unknown[]).filter((one): one is Said => Array.isArray(one)))
    } catch {
      // no storage, or nothing in it that makes sense: nothing has been noticed, or said, yet
    }
    if (!this.heard.length) this.heard.push([this.hint, ...NOBODY]) // the line it opens with
    try {
      const saved = JSON.parse(localStorage.getItem(this.store) ?? '[]') as (string | number)[][]
      if (saved.length) this.replay(saved)
      // A new island, after one that was seen to the end: that gets a word, once.
      else if (localStorage.getItem(`${STORE}finished`)) {
        localStorage.removeItem(`${STORE}finished`)
        this.after(8, () => this.aside('again', NOTICED.again))
      }
    } catch {
      // no storage, or nothing in it that makes sense: a fresh start
    }
    this.assemble()
  }

  /** The world puts itself together: the ground from the middle outwards and from the bottom up, then what stands on it, then whoever lives there. */
  private assemble() {
    const late = (x: number, z: number) => 0.3 + Math.hypot(x - this.goal.x, z - this.goal.z) * 0.1
    for (const pool of [this.solid, this.wet])
      for (let i = 0; i < pool.count; i++) {
        const [x, y, z] = pool.at(i)
        pool.drop(i, late(x, z) + y * 0.04 + (pool.owner[i] >= 0 ? 0.35 : 0))
      }
    for (const c of this.critters.list) {
      if (c.hidden) continue
      c.hidden = true
      this.after(late(c.x, c.z) + 0.5, () => (c.hidden = false))
    }
    // Nothing drips, steams or glints over ground that is not there yet.
    this.bits.off = true
    this.after(late(this.goal.x + this.reach, this.goal.z) + 0.6, () => (this.bits.off = false))
  }

  /** The player did something worth remembering. */
  private record(kind: string, key: string) {
    if (this.fast) return
    this.log.push([Math.round(this.time * 10) / 10, kind, key])
    try {
      localStorage.setItem(this.store, JSON.stringify(this.log))
    } catch {
      // no storage: it will not be there next time, that is all
    }
  }
  /**
   * Something the player can do that has neither a thing nor an animal to its name (catching a falling star).
   * @returns what to call when it is done, so that it is remembered
   */
  act(name: string, run: () => void) {
    this.acts[name] = run
    return () => {
      this.record('a', name)
      run()
    }
  }
  /** The thing a saved game means by a name: of several (any tree of a kind will do), one that is of use right now. */
  private named(key: string) {
    const all = this.things.map((thing, t) => [thing, t] as const).filter(([thing]) => thing.key === key)
    return (all.find(([thing]) => thing.up || thing.hits || thing.tap) ?? all[0])?.[1]
  }
  /** Nothing is on its way: no timer running, no water creeping, no cloud drifting, nobody going anywhere on an errand. */
  private get quiet() {
    return !this.todo.length && this.time - this.stirred > 1.5 && !this.drift?.busy && this.critters.list.every((c) => !c.then)
  }
  /** A saved game is put back by doing everything in it again: the same knocks in the same order, with the waits between cut short. */
  private replay(saved: (string | number)[][]) {
    this.fast = this.bits.off = true
    mute(true)
    const wait = (most: number, least: number) => {
      const from = this.time
      while (this.time - from < most && (this.time - from < least || !this.quiet)) this.advance(0.05)
    }
    let last = 0
    for (const [at, kind, key] of saved) {
      // As long as it took then, give or take: at least long enough for an animal to come up with a wish, and no longer than things take to settle.
      wait(Math.min(Number(at) - last, 120), 8)
      last = Number(at)
      this.log.push([Math.round(this.time * 10) / 10, kind, key])
      if (kind === 'a') this.acts[key]?.()
      else if (kind === 'k') {
        // Only knocks that broke something or gave something are kept (see `click`): this one is knocked on until it has
        // done that again, however many knocks that takes now. (So what a thing takes can change, and old games still come
        // back whole; and older games, which kept every knock, come back too.)
        const t = this.named(String(key))
        const target = t === undefined ? undefined : this.target(t)
        for (let n = 0; target && n < 6; n++) if (!this.strike(t!) || !(target.hits || (target.tap && target.wanting?.()))) break
      } else {
        if (key === 'sails') continue // (from before that was so: the mill is not stopped by a game put back)
        const all = this.critters.list.filter((c) => (c.key ?? c.friend ?? c.kind) === key)
        const c = all.find((one) => !one.hidden) ?? all[0]
        const friend = this.friends.find((f) => f.id === key)
        if (c) this.pet(c)
        else if (friend) friend.patted = true
      }
    }
    wait(60, 8)
    this.solid.settle()
    this.wet.settle()
    this.fast = this.bits.off = false
    mute(false)
    this.centre.copy(this.goal)
    this.span = this.reach
    this.show = undefined
    this.orbit = this.shaking = 0
    this.lastFind = this.time
    this.beckon = this.time + 6
    if (!this.over) this.say(this.welcome)
  }

  dispose() {
    removeEventListener('pointermove', this.onMove)
    removeEventListener('pointerdown', this.onDown)
    removeEventListener('pointerup', this.onUp)
    removeEventListener('pointercancel', this.onUp)
    removeEventListener('wheel', this.onWheel)
    removeEventListener('contextmenu', this.onMenu)
    removeEventListener('keydown', this.onKey)
    removeEventListener('keyup', this.onKey)
    removeEventListener('blur', this.onBlur)
    this.scene.remove(this.group)
    this.scene.background = null
    this.scene.fog = null
    for (const mesh of [this.solid.mesh, this.wet.mesh, this.bits.mesh, this.critters.mesh, this.butterflies.mesh]) mesh.dispose()
    document.body.style.cursor = ''
    document.documentElement.style.removeProperty('--ink')
    document.documentElement.style.removeProperty('--key') // or a game left at night would hand its light words on to the next
    document.documentElement.removeAttribute('data-night')
    hush()
  }

  /**
   * Something to say. Lines come up one at a time across the bottom of the picture, each for as long as it takes to
   * read; one that is said while another is up waits its turn. What a click brings about is said at once, in place of
   * whatever was up, and the line it replaces does not come back: it is in the log, with a dot on the journal's button
   * if it was cut off before it could be read.
   * Words in [square brackets] are the ones that name the thing a line is about: the page makes them stand out.
   * @param about who or what the line is about, for the log on the map: a friend by its name in the book ('beaver'), or
   * a word or two to go in front of it as they are ('tip', 'sign', 'windmill'). Left out, it is whoever or whatever is
   * being knocked on or patted just then, if anything is.
   * @param tile where that is, for the map to take the view there: left out, the tile of what is being knocked on
   * @param color and its colour, as hex: left out, that of what is being knocked on
   */
  say(text: string, about = this.topic[0], tile = this.topic[1], color = this.topic[2]) {
    const { pending } = this
    if (pending && !this.fast) {
      // A line about a knock that may well be followed by another (on the way to breaking something, a sign, a lamp)
      // waits a moment, and is said only if no later knock on the same thing had something to say: whoever clicks three
      // times fast hears the last of it, not three lines in a row. A knock that says nothing takes nothing away.
      this.pending = undefined
      const turn = (this.spoke.get(pending.thing) ?? 0) + 1
      this.spoke.set(pending.thing, turn)
      return void this.after(0.8, () => {
        if (this.spoke.get(pending.thing) !== turn || !pending.stands()) return
        this.jump = 0 // still the answer to a click: it goes up at once, as one would have (see `click`)
        this.say(text, about, tile, color)
      })
    }
    this.tag(text, about, tile, color)
    // Said about a thing that is still to be found: a tip, or "one more push will tip it". Should such a line have to
    // wait, it is let go once the thing has been found (`moot`): by then it is the wrong way round.
    const open = tile < 0 ? undefined : this.things.find((thing) => thing.tile === tile && (thing.hits || thing.todo))
    if (open) this.early.set(text, open)
    else this.early.delete(text)
    if (this.fast) {
      // A game being put back does not talk its way through it: only the last thing said is left standing.
      this.keep(text)
      this.hint = text
      this.lines.length = 0
      this.until = 0
    } else if (this.jump === 0) {
      // The line that was up goes, and does not come back: whoever clicks on has moved on, and a line that turns up
      // again ten seconds later is about something long past. It is in the log all the same. Cut off before it could be
      // read (less than half its time), it counts as new there, and the journal's button shows a dot: unless what cuts
      // it off is news of the same thing or the same somebody, or it has lost its point anyway.
      const [was, where] = this.whose.get(this.hint) ?? NOBODY
      const same = (tile >= 0 && where === tile) || (about !== '' && was === about)
      if (!same && this.time < this.until - held(this.hint) / 2 && !this.moot(this.hint) && !this.fresh.includes(this.hint)) this.fresh.push(this.hint)
      if (this.watching) {
        // What it is about is still happening (`breath`): the line that is up goes, and this one comes when the show is over.
        this.lines.unshift(text)
        this.until = Math.min(this.until, this.time - LINGER)
        this.jump++ // it stands first among those waiting: whatever else this click brings about goes in behind it
      } else this.voice(text)
    } else {
      // It has to wait its turn. Not for long: see `due`.
      if (this.jump > 0) this.lines.splice(Math.min(this.jump - 1, this.lines.length), 0, text)
      else this.lines.push(text)
      this.queued.set(text, this.time)
    }
    if (this.jump >= 0) this.jump++
  }
  /**
   * Something has just happened that is worth watching: a thing found, a wish come true. The picture has a breath to
   * itself. (Not for a secret or a combo: nothing much moves for those.) Nothing new is said until it is over, and what this is about is said then: nobody has to choose
   * between reading the line and watching what it is about.
   */
  breath() {
    if (!this.fast) this.still = this.time + BREATH
  }
  /**
   * Whether the picture is the thing to look at just now: for a breath after a find, for as long as the camera goes
   * along with something (a bird let out, the snowball, a wish on its way), and while it is off to look at something
   * (new land, a combo). Words wait until it is over. (A follow the player cuts short by moving the view ends this too.)
   * It asks the follow itself, as `update` does, since only that lets it go.
   */
  private get watching() {
    const { going } = this
    // (Words wait for a follow for eight seconds at most: the frog's cloud can drift for half a minute.)
    return this.time < this.still || this.away || (!!going?.at && this.time < Math.min(going.until!, going.since! + 8) && !!going.at())
  }
  /** A line is about somebody or something: the log will say who. What the thing looks like is kept for a picture of it. */
  private tag(text: string, about: string, tile: number, color: string) {
    this.whose.set(text, [about, tile, color])
    if (this.topic[3] && !this.sketches.has(about)) this.sketches.set(about, this.topic[3])
  }
  /**
   * Something worth knowing that is not said out loud: it goes straight into the log, and the button of the map shows
   * a dot. A wish is one: the bubble over the animal's head is how that is told, and a click on it says it.
   */
  whisper(text: string, about = this.topic[0], tile = this.topic[1]) {
    if (!this.fast && !this.heard.some(([line]) => line === text)) this.fresh.push(text)
    this.tag(text, about, tile, this.topic[2])
    this.keep(text)
  }
  /** The player has got about in one of the three ways: the hint for it can go. (It is written down with the rest of the notes.) */
  private learn(way: string) {
    if (!this.notes.known.includes(way)) this.notes.known += way
  }
  /** The log has been looked at. */
  read() {
    this.fresh = []
  }
  /** What the thing a line is about looks like: its boxes, as [x, y, z, wide, high, deep, colour], or nothing when it has no shape of its own. */
  sketch(about: string) {
    return this.sketches.get(about)
  }
  /** The player has read the line that is up: the next one comes at once, or, with none waiting, the line goes. */
  next() {
    if (this.hush) return this.hush() // the ending is rolling: that will do
    const line = this.due()
    if (line) this.voice(line)
    else this.until = Math.min(this.until, this.time - LINGER)
  }
  /** The next of the lines that are waiting, leaving out any that has lost its point meanwhile. */
  private due() {
    while (this.lines.length) {
      const line = this.lines.shift()!
      // A line that has waited more than four seconds behind others is about something long past by the time it could
      // come up: it is not shown. It goes to the log, which shows its dot, as a line cut off before it could be read
      // does. (Not the line of a click that is waiting for what it is about to finish: that one was never queued.)
      const since = this.queued.get(line)
      this.queued.delete(line)
      if (this.moot(line)) continue
      if (since !== undefined && this.time - since > 4) this.shelve(line)
      else return line
    }
  }
  /** A line goes to the log unsaid, marked as new there. */
  private shelve(text: string) {
    if (!this.fresh.includes(text)) this.fresh.push(text)
    this.keep(text)
  }
  /**
   * Whether a line has lost its point: one that says what to do about a thing, a secret or a wish is not said once
   * that is done. It happens when such a line has to wait: a tip is cut off by a click somewhere else, and by the time
   * its turn comes round again the thing it points at has been found.
   */
  private moot(text: string) {
    const thing = this.early.get(text)
    return (
      (!!thing && !thing.hits && !thing.todo) ||
      this.things.some((thing) => thing.clue && !thing.hits && !thing.todo && text.includes(thing.clue)) ||
      [...this.finds, ...this.pairs].some((find) => find.name && find.riddle && text.includes(find.riddle)) ||
      this.friends.some((friend) => friend.granted && friend.wish === text)
    )
  }
  /**
   * Whether a thing is still there to be looked at: something of it stands. One that never had a shape of its own (an
   * animal asleep, a patch of ground) always is; one that has gone to pieces, or has thinned away like the cloud, is not.
   */
  private stands(thing: Thing) {
    const shown = (cube: number) => this.solid.on(cube)
    return thing.cubes.some(shown) || thing.grown.some(shown) || (!thing.spent && !thing.cubes.length)
  }
  /** A line comes up, for as long as it takes to read. */
  private voice(text: string) {
    this.keep(text)
    this.hint = text
    this.until = this.time + held(text)
  }
  /**
   * Whatever is said is kept, for the map: every line once, and the one said last at the end. A game being put back
   * only adds what is not there yet (a game from before there was such a list gets one that way) and leaves the order
   * alone; who a line is about it says afresh, so that a list kept by an older version comes to agree with this one.
   */
  private keep(text: string, topic: About = this.whose.get(text) ?? NOBODY) {
    const at = this.heard.findIndex(([line]) => line === text)
    if (this.fast && at >= 0) return void (this.heard[at] = [text, ...topic])
    if (at >= 0) this.heard.splice(at, 1)
    this.heard.push([text, ...topic])
    if (this.fast) return
    try {
      localStorage.setItem(`${this.store}/said`, JSON.stringify(this.heard))
    } catch {
      // no storage: it is kept for this visit only
    }
  }
  /**
   * Something the game has noticed about how it is being played. It says so once, ever, and only if nothing else is
   * being said or waiting to be: a remark never pushes in front of a line that matters, and never queues behind one.
   */
  aside(id: string, text: string) {
    if (this.fast || this.notes.said.includes(id)) return
    this.notes.said.push(id)
    this.whose.set(text, ['about you', -1, ''])
    // A remark never waits in a queue: with a line up, or others waiting, it goes straight to the log (with its dot).
    if (this.time < this.until || this.lines.length) return this.shelve(text)
    this.lines.push(text)
  }
  /** The player moved: the pointer, a key. If that is the first sign of life in over a minute, it gets a mention. */
  private here() {
    const now = performance.now()
    const gone = this.input ? (now - this.input) / 1000 : 0
    this.input = now
    if (gone < 60 || this.over) return
    this.notes.quiet = Math.max(this.notes.quiet, gone)
    this.aside(this.notes.said.includes('away') && gone > 300 ? 'away2' : 'away', this.notes.said.includes('away') && gone > 300 ? NOTICED.away2 : NOTICED.away)
  }
  /** What to say to somebody who has come back: it depends on how long they were gone. */
  private get welcome() {
    const gone = this.notes.seen ? (Date.now() - this.notes.seen) / 1000 : 600
    const days = Math.round(gone / 86400)
    if (gone < 90) return 'You reloaded the page. Everything is where it was. That was a test, and it passed.'
    if (days > 0) return `Welcome back. You were gone ${days > 1 ? `${days} days` : 'a day'}. Nobody counted. The frog counted.`
    return 'Welcome back. Everything is as you left it. It had no choice, but still: it waited.'
  }
  /** The name somebody goes by in a sentence: "the bunnies", "the snail". */
  private called(id: string) {
    return `the ${(this.friends.find((f) => f.id === id)?.name ?? id).replace(/^The /, '').toLowerCase()}`
  }
  /** What was counted of how this island was played, for three tiles at the end: knocks on nothing, minutes, pats. (Not tips
   * asked for: nobody should finish feeling told off for asking.) */
  private get tally(): [number, number, number] {
    const { idle, pats, took, played } = this.notes
    return [idle, Math.max(1, Math.round((took || played) / 60)), Object.values(pats).reduce((all, n) => all + n, 0)]
  }
  /** A few more true things, for the card at the end, when there is something to say: no more than two of them. */
  private get noticed() {
    const { pats, quiet, turned, stones } = this.notes
    const [pet, most] = Object.entries(pats).reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0])
    return [
      most > 2 && `Most patted: ${this.called(pet)}, ${most} times. The others know.`,
      !turned && 'You never turned the world round. It has a back. It is not offended.',
      quiet > 90 && `The longest you left it alone: ${quiet > 3600 ? 'over an hour' : `${Math.round(quiet / 60)} minutes`}. It got on with things.`,
      stones > 4 && `Stones skipped: ${stones}. None of them came back.`,
    ].filter((line): line is string => !!line).slice(0, 2)
  }
  /** Something for later. Whoever or whatever it is about by then is who it was about when it was set off: see `say`. */
  after(seconds: number, run: () => void) {
    const { topic } = this
    this.todo.push({ at: this.time + seconds, run: () => this.as(topic, run) })
  }
  /** Does something as being about somebody or something: what is said meanwhile is about them. */
  private as<T>(topic: Topic, run: () => T) {
    const was = this.topic
    this.topic = topic
    const out = run()
    this.topic = was
    return out
  }
  /** The colour of the biggest box a thing is made of, as hex: what it looks like from a way off. */
  private hue(thing: Thing) {
    let most = 0
    let color = ''
    for (const cube of thing.cubes) {
      const [, , , sx, sy, sz] = this.solid.at(cube)
      if (!this.solid.on(cube) || sx * sy * sz <= most) continue
      most = sx * sy * sz
      this.solid.mesh.getColorAt(cube, _c)
      color = _c.getHexString()
    }
    // Somebody asleep, with nothing built round them, has their own colour.
    const sleeper = color ? undefined : this.critters.list.find((c) => c.thing !== undefined && this.things[c.thing] === thing)
    if (sleeper) {
      this.critters.mesh.getColorAt(sleeper.first, _c)
      color = _c.getHexString()
    }
    return color
  }
  /** Which isle goes by this name. */
  index(name: string) {
    return ISLES.findIndex((isle) => isle.name === name)
  }
  look(tile: number) {
    return ISLES[this.isle[tile]].look
  }
  /** The middle of an isle, as [x, z]. */
  middle(name: string) {
    const tiles = this.tiles[this.index(name)]
    return [tiles.reduce((n, t) => n + tx(t), 0) / tiles.length, tiles.reduce((n, t) => n + tz(t), 0) / tiles.length]
  }

  /** Whether the bees are out. */
  get beesOut() {
    return this.bees.length > 0
  }
  /** Everything is found and all of it is awake. */
  get finished() {
    return this.over
  }
  /** Which way the camera has been turned. */
  get turn() {
    return this.yaw
  }

  /**
   * Something that does not have to be found: a combination, or a secret. Call what this returns when it is; it counts once.
   * @param more a riddle that points at it (bottles bring those); for a secret also the picture that goes with it on the map,
   * where it is to be found right now (the nudge points there), and the isle it belongs to when that is not the one being laid out
   */
  extra(kind: 'combo' | 'secret', more: { icon?: string; hint?: string; where?: string; at?: () => number[] | undefined } = {}) {
    const tally = this.extras[kind]
    tally[1]++
    const s = more.where ? this.index(more.where) : this.laying
    const entry: (typeof this.finds)[number] = { icon: more.icon ?? 'heart', riddle: more.hint, at: more.at }
    const list = kind === 'secret' ? this.finds : this.pairs
    if (kind === 'secret' && s >= 0) this.hid[s][1]++
    this.acts[`${kind}${list.push(entry) - 1}`] = () => (entry.told = true) // a bottle has told it: see `riddle`
    let found = false
    const give = (text: string) => {
      if (found) return
      found = true
      this.pending = undefined // a secret is said whatever else is clicked: it is not one of a run of lines (see `say`)
      tally[0]++
      if (kind === 'secret' && s >= 0) this.hid[s][0]++
      // The first few words of what is said about it are its name on the map.
      const name = text.replace(/^Secret: /, '').split(/[.!]/)[0]
      entry.name = name[0].toUpperCase() + name.slice(1)
      // Where it is: its own place if it has one, else that of whatever was knocked on. The line leads there. It is
      // said at once (no `breath` first): nothing much moves for a secret or a combo, and a wait would only look slow.
      const tile = this.topic[1]
      const at = entry.at?.() ?? (tile >= 0 ? [tx(tile), this.h[tile] + 0.9, tz(tile)] : undefined)
      // But a combo happens wherever its two halves meet, often out of the picture, and a line about it came out of
      // nowhere: it just happens, and goes into the log, which shows a dot. Nothing is said, and the camera stays put.
      if (kind === 'combo') return this.whisper(text, kind, at ? tileAt(at[0], at[2]) : tile)
      this.say(text, kind, at ? tileAt(at[0], at[2]) : tile)
      for (let k = 0; k < 3; k++) this.after(k * 0.13, () => note(0.45 + k * 0.2, 0.12))
      // And it shows, there: a ring of gold going up, and the word for it.
      if (!at) return
      for (let k = 0; k < 18; k++) this.bits.spawn(at[0] + Math.cos(k * 0.35) * 0.35, at[1] - 0.3, at[2] + Math.sin(k * 0.35) * 0.35, Math.cos(k * 0.35) * 1.4, 2.4 + (k % 3) * 0.7, Math.sin(k * 0.35) * 1.4, k % 3 ? 0.09 : 0.13, k % 3 ? 0xffd45c : 0xffffff, 1.3, NEVER, 0, 1.6, 2.4)
      this.word(kind === 'secret' ? 'a secret!' : 'a combo!', at[0], at[1] + 0.5, at[2])
    }
    return Object.assign(give, { has: () => found }) // and whether it has been found: what holds it stirs until then (`wanting`)
  }
  /** What a bottle can still tell: a riddle for every secret and combo not found and not told, and the clue of every thing still to be found. */
  private get untold() {
    const extras = (['secret', 'combo'] as const).flatMap((kind) => (kind === 'secret' ? this.finds : this.pairs).map((entry, k) => ({ text: entry.riddle, tell: () => (entry.told = true), act: `${kind}${k}`, done: !!entry.name || !!entry.told })))
    const things = this.things.filter((thing) => (thing.hits || thing.todo) && thing.clue && this.open[this.isle[thing.tile]] && !this.hinted.has(thing)).map((thing) => ({ text: thing.clue, tell: () => void this.hinted.add(thing), act: '', done: false }))
    return [...extras, ...things].filter((one) => one.text && !one.done)
  }
  /** A clue for something still to be found that no bottle has told yet, or nothing if there is none left. It counts as told from now on. */
  riddle() {
    const left = this.untold
    const one = left[Math.floor(Math.random() * left.length)]
    if (!one) return
    if (one.act) this.record('a', one.act)
    one.tell()
    return one.text
  }
  /** Whether there is a riddle left to tell. */
  get riddles() {
    return this.untold.length > 0
  }
  /** A place a little way above a tile, for something to point at: nothing while the tile is still under the sea. */
  above(tile: number, high: number) {
    return this.exists[tile] ? [tx(tile), this.h[tile] + high, tz(tile)] : undefined
  }
  /** A lamp that throws a pool of light where it points. Give it the way it faces, or nothing to put it out. */
  beacon(x: number, y: number, z: number) {
    const lamp = new SpotLight(0xffe2a0, 0, 26, 0.28, 0.8, 1)
    lamp.position.set(x, y, z)
    this.group.add(lamp, lamp.target)
    this.lamps.push(lamp)
    return (toward?: number) => {
      lamp.intensity = toward === undefined ? 0 : 75
      if (toward !== undefined) lamp.target.position.set(x + Math.sin(toward) * 9, GROUND, z + Math.cos(toward) * 9)
    }
  }
  /** A small light for a firefly to carry: put it where the firefly is, and say how bright it is. */
  candle() {
    const lamp = new PointLight(0xe9ff8a, 0, 3.2, 1)
    this.group.add(lamp)
    this.lamps.push(lamp)
    return lamp
  }
  /**
   * The lamps of the night are there to be drawn, or not. While none of them gives any light they are not: a lamp that is
   * there is worked out for every pixel of every cube, lit or not. The page asks for them once, at the start, so that
   * the shaders that include them are ready before the first nightfall.
   */
  lamplight(on: boolean) {
    for (const lamp of this.lamps) lamp.visible = on
  }
  /** A saved game is being put back: no new surprises of the kind that would not be the same twice. */
  get replaying() {
    return this.fast
  }

  /**
   * The world from straight above, one pixel a tile, for the map: the land there is so far in the colour it has now, water
   * where there is water, the bridges between isles, and a ripple on the sea here and there. What is still under the sea is not on it.
   * @returns red, green, blue and alpha for every tile, row by row from the north
   */
  chart() {
    const px = new Uint8ClampedArray(W * D * 4)
    const ink = (t: number, color: number, alpha = 255) => px.set([color >> 16, (color >> 8) & 255, color & 255, alpha], t * 4)
    for (let t = 0; t < W * D; t++) {
      if (this.mark[t] === ' ') {
        if (rnd(t * 7 + 1) < 0.03) ink(t, 0xffffff, 70)
        continue
      }
      if (!this.exists[t]) continue
      const look = this.look(t)
      ink(t, this.bed[t] ? (this.filled[t] ? (this.hot[t] ? LAVA : (look.water ?? 0x86cdf5)) : look.bed) : this.alive[t] ? look.green[t % 3] : look.dry[t % 3])
      if (!'HJ'.includes(this.mark[t])) continue
      // A bridge: the tile of sea between this isle and the next.
      for (const [di, dj] of NEAR) {
        const gap = step(t, di, dj)
        const far = step(t, di * 2, dj * 2)
        if (gap >= 0 && far >= 0 && this.mark[gap] === ' ' && this.exists[far] && this.isle[far] !== this.isle[t]) ink(gap, 0xb89572)
      }
    }
    return px
  }

  /** A pat: the animal wobbles, hearts go up, and the friend book takes note. */
  pat(c: Critter) {
    if (!this.fast && c !== this.fox) {
      // Who gets the pats is noticed (but for the fox, who is patted for what she says and would always win): one who gets three times as many as anybody else is a favourite.
      const { pats } = this.notes
      const id = c.friend ?? c.kind
      const n = (pats[id] = (pats[id] ?? 0) + 1)
      if (n > 5 && Object.entries(pats).every(([other, m]) => other === id || m * 3 <= n)) this.aside('favourite', `You have patted ${this.called(id)} ${n} times. The others have noticed. Nobody is saying anything.`)
    }
    c.pet = 1
    c.rest = Math.min(c.rest, 0.3)
    this.word(c.nap > 0.5 ? 'zzz' : (VOICES[c.friend ?? c.kind] ?? ''), c.x, c.y + 0.7, c.z)
    note(0.75 + Math.random() * 0.25, 0.06)
    for (let k = 0; k < 3; k++) this.bits.spawn(c.x + any() * 0.3, c.y + 0.5, c.z + any() * 0.3, any(), 2.2, any(), 0.12, 0xff8fb0, 0.8, NEVER, 0, 2)
    const friend = this.friends.find((f) => f.id === (c.friend ?? c.kind))
    if (friend) friend.patted = true
    if (c === this.fox) this.patFox()
    if (c.kind === 'bunny' && c.next && c.t >= 1 && c.nap < 0.1) this.leapfrog(c)
    if (c.kind === 'marmot' && !c.friend && c.next) {
      // The lookout: the one that was patted stands up for a look, and the others near by after it, one by one, all facing the same way.
      const pack = this.critters.list.filter((o) => o.kind === 'marmot' && !o.friend && o.next && !o.hidden && Math.hypot(o.x - c.x, o.z - c.z) < 6)
      pack.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))
      // (One that is in the middle of a hop just then stands as soon as it has landed: a few tries, a moment apart.)
      const up = (o: Critter, tries: number) => {
        if (this.critters.perform(o, 'watch')) o.face = c.face
        else if (tries) this.after(0.35, () => up(o, tries - 1))
      }
      pack.forEach((o, k) => this.after(1.6 + k * 0.33, () => up(o, 6)))
    }
    if (c.kind === 'tortoise' && c.thing === undefined) for (let k = 0; k < 20; k++) this.after(k * 0.5, () => this.board(c)) // (the stop is requested for ten seconds: a bunny in mid-hop hears it when it lands, and a bird on the seat has to leave first)
    this.notice(() => (c.hidden ? undefined : [c.x, c.y + 0.3 * c.grow, c.z]), 1.4, 3.2, 1, c) // and whoever is near wonders why not them
  }
  /**
   * Something worth a look. Whoever is up and about and near enough stops and turns to see it, each a moment after the other.
   * @param at where it is: a place, or something that says where it is now, for a thing that moves
   * @param within how near an animal has to be to care
   * @param share how many of them care: 1 is all
   * @param but one that does not: the one it is about
   */
  notice(at: number[] | (() => number[] | undefined), seconds: number, within = Infinity, share = 1, but?: Critter) {
    if (this.fast) return
    const where = typeof at === 'function' ? at : () => at
    const spot = where()
    if (!spot) return
    for (const c of this.critters.list) {
      // Somebody shut in can still look (the bird in its cage, the penguin in its ice); somebody asleep cannot.
      const asleep = this.critters.held(c) && this.things[c.thing!].sleeper
      if (c === but || asleep || !this.critters.lively(c, true) || Math.hypot(c.x - spot[0], c.z - spot[2]) > within || Math.random() > share) continue
      c.rest = Math.max(c.rest, seconds)
      this.after(Math.random() * 0.6, () => this.critters.look(c, where, seconds * (0.7 + Math.random() * 0.3)))
    }
  }

  /**
   * The camera goes to look at a place, and the view stays there once it has arrived.
   * @returns about how many seconds until it is nearly there: nothing, if it does not go
   */
  glance(x: number, z: number, radius: number) {
    if (this.fast || this.press || this.time < 3 || this.show?.free) return 0 // (not while the ending has the camera: a volcano going off must not pull it in)
    this.going = this.following = undefined
    if (this.widen > 0.01) this.hands() // from where the view really is: one widened to take in the action would otherwise go on settling back under it
    const zoom = Math.max(1, this.reach / (radius * 1.5))
    // It sets off at once and takes its time, easing out and in: longer the further it has to zoom (see `update`).
    const takes = 1.5 * (1 + 0.5 * Math.abs(Math.log(zoom / this.zoom)))
    this.show = { x, z, zoom, until: this.time + takes + 0.5, from: this.time, takes }
    return takes * 0.75 // about when it is nearly there, in seconds
  }
  /**
   * From far off, the knock that finishes a thing brings the view in for a look at what comes of it, and leaves it there.
   * Not at once: it waits a beat to see what does come of it. If that sets off somewhere (water down a river bed, a
   * bird out to sea) the view stays as wide as it is, to take that in, or goes along with it. It used to start in at
   * once and be called off by the first of the water: half a move, which looked like a mistake. Nor while the camera
   * is off looking at something else, or the player has a hand on the view.
   */
  private closer(tile: number) {
    if (this.fast || !this.far || this.near > 0.3) return
    this.after(0.7, () => {
      if (this.press || this.show || this.going || this.action.length || this.near > 0.3) return
      this.following = undefined
      this.going = { x: tx(tile), z: tz(tile), zoom: Math.max(this.zoom, this.far / 22) }
    })
  }
  /** Something set off by a knock is here now, and moving on. While it is out of the player's view the camera widens to keep it in the picture. */
  stir(x: number, z: number, seconds = 2.5) {
    if (this.fast) return
    const last = this.action.at(-1)
    if (last && last[0] === x && last[1] === z) last[2] = this.time + seconds
    else this.action.push([x, z, this.time + seconds])
  }
  /** An animal that is part of the action for a while: the camera goes along with it until it is gone, or the time is up. */
  watch(c: Critter, seconds: number) {
    this.watched.push([c, this.time + seconds])
    this.trail(() => (c.hidden ? undefined : [c.x, c.z]), seconds)
  }
  /**
   * The camera goes along with something on the move, from near enough to see it and far enough to keep it in the picture
   * (out, too, from a view the player had brought right up close: a bird let out of its cage flew up out of the top of that),
   * until that is gone or its time is up, and stays wherever that leaves it. A touch of the controls ends it; so does
   * new land coming up, which the camera goes to see instead.
   * @param at where the thing is now, or nothing once it is gone
   */
  trail(at: () => number[] | undefined, seconds: number) {
    const spot = at()
    if (this.fast || this.press || this.show || !spot) return
    this.following = undefined
    this.going = { x: spot[0], z: spot[1], zoom: this.far / ALONG, at, until: this.time + seconds, since: this.time }
  }
  /** A nudge, asked for: the view goes to one thing still to be found and stays there, an arrow stands over it, and its clue is said. */
  nudge() {
    this.jump = 0 // asked for: said at once
    if (++this.notes.nudged === 3) this.after(6, () => this.aside('nudge', NOTICED.nudge)) // once the nudge itself has been read
    const left = this.things.map((thing, t) => [thing, t] as const).filter(([thing]) => (thing.hits || thing.todo) && thing.clue && this.open[this.isle[thing.tile]])
    const [thing, t] = left[this.nudges++ % Math.max(1, left.length)] ?? []
    this.lastFind = this.time
    this.following = undefined
    if (thing && t !== undefined) {
      const { tile } = thing
      const high = Math.max(this.h[tile] + 0.9, ...thing.cubes.filter((cube) => this.solid.on(cube)).map((cube) => this.solid.top(cube)))
      this.say(thing.clue!, 'tip', tile, this.hue(thing))
      this.going = { x: tx(tile), z: tz(tile), zoom: this.within(high + 0.6, Math.max(this.zoom, 2.4)) } // room for the arrow over it, too
      return this.point(() => [tx(tile), high, tz(tile)], () => !thing.hits && !thing.todo, () => void this.strike(t))
    }
    // Everything that has to be found is found: what is left is snails.
    const snail = this.critters.list.find((c) => c.kind === 'snail' && !c.hidden && !this.greeted.has(c))
    if (snail) {
      this.say('There is a snail here that nobody has said hello to. It has not complained. That is the sad part.', 'tip')
      this.going = { x: snail.x, z: snail.z, zoom: Math.max(this.zoom, 3) }
      return this.point(() => [snail.x, snail.y + 0.4, snail.z], () => this.greeted.has(snail), () => snail.onPat?.())
    }
    // And after the snails, the secrets: its riddle is said, and where it has a place right now, the arrow stands over it.
    const hidden = this.finds.filter((find) => !find.name && find.riddle)
    const find = hidden[this.nudges % Math.max(1, hidden.length)]
    if (!find) {
      // And after the secrets, the friends: whoever is about and has not had a pat, and then whoever has said what it
      // wishes for and has not got it. The arrow stands over the animal either way.
      const about = (id: string) => this.critters.list.find((c) => (c.friend ?? c.kind) === id && !c.hidden && (c.thing === undefined || !this.things[c.thing].hits))
      const lonely = this.friends.map((f) => [f, about(f.id)] as const).filter(([f, c]) => c && (!f.patted || (f.more && !f.granted && f.wish)))
      const [friend, c] = lonely[this.nudges % Math.max(1, lonely.length)] ?? []
      if (friend && c) {
        const wished = friend.patted // patted already: it is its wish that is open
        this.say(wished ? friend.wish! : `Somebody here has not had a pat yet: ${this.called(friend.id)}. Nobody has complained. They would not, would they.`, 'tip')
        this.going = { x: c.x, z: c.z, zoom: Math.max(this.zoom, 2.6) }
        return this.point(() => [c.x, c.y + 0.6 * c.grow, c.z], () => (wished ? !!friend.granted : friend.patted) || !!c.hidden, () => this.pet(c))
      }
      // And anything that still has something to give at a knock.
      const giving = this.things.findIndex((thing) => thing.tap && thing.wanting?.() && this.open[this.isle[thing.tile]])
      if (giving >= 0) {
        const { tile, tip } = this.things[giving]
        this.say(`${tip ?? 'Something here'}. It still has something to give. Knock, and see.`, 'tip', tile)
        this.going = { x: tx(tile), z: tz(tile), zoom: Math.max(this.zoom, 2.6) }
        return this.point(() => [tx(tile), this.h[tile] + 0.9, tz(tile)], () => !this.things[giving].wanting?.(), () => void this.strike(giving))
      }
      // Nothing at all: it says so, and has a few more ways of saying so for whoever keeps asking.
      if (!this.done) return this.say('Nothing more to find just now. Something is still on its way. Waiting also counts as playing, apparently.', 'tip')
      return this.say(SPENT[this.spent++ % SPENT.length], 'tip')
    }
    // Told now, like one a bottle brought: its riddle stays next to it on the map.
    if (!find.told) this.record('a', `secret${this.finds.indexOf(find)}`)
    find.told = true
    this.say(`Secret: ${find.riddle}`, 'tip')
    const at = find.at?.()
    if (!at) return
    this.going = { x: at[0], z: at[2], zoom: Math.max(this.zoom, 2.6) }
    this.point(() => find.at?.() ?? at, () => !!find.name, () => {})
  }
  /** A word floats up from a place in the world. */
  word(text: string, x: number, y: number, z: number) {
    if (this.fast || !text || !this.camera || !this.pop) return
    _p.set(x, y, z).project(this.camera)
    this.pop(text, ((_p.x + 1) / 2) * innerWidth, ((1 - _p.y) / 2) * innerHeight)
  }
  /** The ground shakes. */
  rumble(amount: number) {
    this.shaking = Math.max(this.shaking, amount)
  }

  // --- building ---------------------------------------------------------------------------

  /** A cube of the ground itself, at height y above the sea. On an isle still under the sea it is built invisible. */
  land(tile: number, y: number, sx: number, sy: number, sz: number, color: number, dx = 0, dz = 0) {
    const s = this.isle[tile]
    const cube = this.solid.add(tx(tile) + dx, y, tz(tile) + dz, sx, sy, sz, color, -2 - tile, this.open[s])
    if (!this.open[s]) this.asleep[s].push([cube, tile])
    return cube
  }

  /** The shadows at the size that goes with a step of the picture (see `../Picture.tsx`). */
  shadows(tier: number) {
    shade(this.key, tier)
  }

  thing(tile: number, more: Partial<Thing> = {}) {
    // Its name in a saved game: the isle, the letter it has on the map, and its turn among the things with that letter there.
    const letter = `${ISLES[this.isle[tile]].name}:${this.mark[tile]}`
    const turn = this.turns.get(letter) ?? 0
    this.turns.set(letter, turn + 1)
    this.things.push({ tile, cubes: [], grown: [], auto: true, key: `${letter}${turn}`, ...more })
    this.standing[tile].push(this.things.length - 1)
    if (more.hits || more.todo) this.quota[this.isle[tile]]++
    return this.things.length - 1
  }

  /**
   * One box of a thing, measured from the middle of its tile and up from the ground there.
   * @param later the box waits until the thing comes to life
   */
  put(t: number, dx: number, dy: number, dz: number, sx: number, sy: number, sz: number, color: number, later = false) {
    const thing = this.things[t]
    const { tile } = thing
    const s = this.isle[tile]
    const now = !later && this.open[s]
    const cube = this.solid.add(tx(tile) + dx, this.h[tile] + dy, tz(tile) + dz, sx, sy, sz, color, t, now && !this.time)
    if (now && this.time) this.solid.show(cube, 0.05) // built in mid game: it pops in
    if (!later && !this.open[s]) this.asleep[s].push([cube, tile])
    ;(later ? thing.grown : thing.cubes).push(cube)
    return cube
  }

  /** A cube of a thing that is not there yet: a crack for a knock to open, a piece for it to bring out. See `Thing.marks`. */
  scar(t: number, dx: number, dy: number, dz: number, sx: number, sy: number, sz: number, color: number) {
    const { tile } = this.things[t]
    const cube = this.solid.add(tx(tile) + dx, this.h[tile] + dy, tz(tile) + dz, sx, sy, sz, color, t, false)
    this.things[t].cubes.push(cube)
    return cube
  }

  /**
   * A boulder: one lump with its corners knocked off (a middle, and a lower bulge to either side and to front and back),
   * a paler top, a smaller stone and a pebble beside it, and moss once the ground is alive.
   */
  stones(t: number, size: number, seed: number, dz = 0) {
    const m = this.chance(seed) < 0.5 ? size : -size // mirrored, so that no two next to each other look alike
    const box = (dx: number, y: number, z: number, wide: number, high: number, deep: number, color: number, later = false) =>
      this.put(t, dx * m, (y + high / 2) * size, dz + z * size, wide * size, high * size, deep * size, color, later)
    // In this order: the middle, its two bulges, the pale top, the smaller stone, the pebble, the moss.
    return [
      box(0, 0, 0, 0.66, 0.52, 0.56, STONE[0]),
      box(0.02, 0, 0.02, 0.96, 0.3, 0.4, STONE[1]),
      box(-0.03, 0, 0, 0.44, 0.38, 0.84, STONE[1]),
      box(0.07, 0.52, -0.04, 0.4, 0.14, 0.34, STONE[2]),
      box(0.52, 0, 0.42, 0.26, 0.2, 0.24, STONE[2]),
      box(-0.46, 0, -0.38, 0.16, 0.12, 0.16, STONE[0]),
      box(-0.09, 0.52, 0.2, 0.38, 0.05, 0.14, 0x8fd16b, true),
    ]
  }

  /** Planks from the edge of a tile across the gap to the next isle. */
  planks(t: number, di: number, dj: number) {
    this.things[t].tip ??= 'A plank bridge. It holds. It has decided to'
    for (let k = 0; k < 4; k++) this.put(t, di * (0.65 + k * 0.3), 0.02, dj * (0.65 + k * 0.3), di ? 0.26 : 0.8, 0.08, di ? 0.8 : 0.26, k % 2 ? 0xb89572 : 0xa98463)
    for (const far of [0.5, 1.5]) for (const side of [-0.42, 0.42]) this.put(t, di ? di * far : side, 0.22, dj ? dj * far : side, 0.08, 0.44, 0.08, BARK)
  }

  /** @param seedling only a sprout until its tile is alive */
  tree(tile: number, kind: Tree, seedling = false) {
    const old = kind === 'old'
    const t = this.thing(tile, { auto: !old })
    const thing = this.things[t]
    thing.key = `tree:${kind}` // in a saved game any tree of its kind will do: seeds do not fall in the same place twice
    ;(this.spots[tile] ??= []).push([0, 0, old ? 0.3 : 0.17]) // nothing else grows where the trunk is
    const x = tx(tile)
    const y = this.h[tile]
    const z = tz(tile)
    thing.give = old ? 0.07 : kind === 'pine' ? 0.1 : kind === 'palm' ? 0.16 : kind === 'shroom' ? 0.04 : 0.12 // how far it bends in the wind
    if (kind === 'pine') {
      // Three tiers under snow; the top one keeps its white cap.
      this.put(t, 0, 0.25, 0, 0.26, 0.5, 0.26, WOOD)
      const tiers = [[1.15, 0.72], [0.82, 1.14], [0.48, 1.56]].map(([s, dy]) => this.put(t, 0, dy, 0, s, 0.44, s, 0xf4f8fd))
      thing.wake = () => tiers.slice(0, 2).forEach((cube, k) => this.solid.paint(cube, k ? 0x6fbc86 : 0x5fae7a))
      thing.perch = [x, y + 1.78, z]
      return t
    }
    if (kind === 'palm') {
      // A leaning trunk. Dry fronds hang; green ones spread, with a coconut or two.
      for (let k = 0; k < 4; k++) this.put(t, k * 0.07, 0.25 + k * 0.5, 0, 0.2, 0.5, 0.2, k % 2 ? 0xb8956a : 0xa98463)
      const dead = [this.put(t, 0.5, 1.9, 0, 0.5, 0.1, 0.16, 0xa58f72), this.put(t, 0.16, 1.9, 0.33, 0.16, 0.1, 0.5, 0x97826a)]
      for (const [dx, dz] of NEAR) {
        this.put(t, 0.28 + dx * 0.5, 2.1, dz * 0.5, dx ? 0.8 : 0.3, 0.1, dx ? 0.3 : 0.8, 0x7fca6c, true)
        this.put(t, 0.28 + dx * 0.98, 1.97, dz * 0.98, dx ? 0.3 : 0.24, 0.1, dx ? 0.24 : 0.3, 0x8fd16b, true)
      }
      this.put(t, 0.28, 2.22, 0, 0.3, 0.14, 0.3, 0x6fbc6c, true)
      this.put(t, 0.42, 1.93, 0.13, 0.16, 0.16, 0.16, BARK, true)
      this.put(t, 0.16, 1.93, -0.12, 0.16, 0.16, 0.16, BARK, true)
      thing.wake = () => dead.forEach((cube) => this.solid.hide(cube))
      thing.perch = [x + 0.28, y + 2.29, z]
      return t
    }
    if (kind === 'shroom') {
      // A mushroom as tall as a tree. Shrivelled and grey asleep; awake, a big spotted cap that glows at night.
      this.put(t, 0, 0.6, 0, 0.36, 1.2, 0.36, 0xf3ead8)
      const dead = this.put(t, 0, 1.3, 0, 0.8, 0.26, 0.8, 0x8f8474)
      const cap = this.chance(tile) < 0.5 ? 0xf06a6a : 0xb58cf0
      this.put(t, 0, 1.42, 0, 1.5, 0.44, 1.5, cap, true)
      this.put(t, 0, 1.76, 0, 0.9, 0.24, 0.9, cap, true)
      const spots = [[0.5, 1.66, 0.4], [-0.45, 1.66, -0.3], [0.1, 1.9, -0.1], [-0.3, 1.66, 0.55], [0.76, 1.44, -0.2], [-0.2, 1.44, 0.76]].map(([dx, dy, dz]) => this.put(t, dx, dy, dz, 0.2, 0.08, 0.2, 0xfff6e0, true))
      thing.wake = () => {
        this.solid.hide(dead)
        for (const spot of spots) this.glow(spot, 0xfff6e0)
      }
      thing.perch = [x, y + 1.88, z]
      // A knock, and it bounces: cap, spots and all. Awake, it lets a few spores go.
      Object.assign(thing, {
        tip: 'A mushroom the size of a tree. Go on, it bounces',
        fuss: 'It bounces every time. That is the whole of what it does. You have now checked this very thoroughly.',
        sound: 'boing',
        play: () => {
          for (const cube of thing.grown) this.solid.poke(cube, 9)
          if (thing.up) for (let k = 0; k < 5; k++) this.bits.spawn(x + any() * 1.2, y + 1.5, z + any() * 1.2, any() * 0.6, 0.8, any() * 0.6, 0.08, 0xfff6e0, 1.6, NEVER, 0, -0.3, this.night ? 2.4 : 1)
        },
      })
      return t
    }
    const tall = old ? 2.6 : (seedling ? 1 : 1.4) + this.chance(tile) * 0.6
    const w = old ? 0.6 : 0.34
    this.put(t, 0, tall / 2, 0, w, tall, w, WOOD, seedling)
    if (seedling) {
      const sprout = [this.put(t, 0, 0.16, 0, 0.08, 0.32, 0.08, 0x67bd72), this.put(t, 0.09, 0.3, 0, 0.16, 0.08, 0.1, 0x8fd16b), this.put(t, -0.09, 0.22, 0, 0.16, 0.08, 0.1, 0x8fd16b)]
      thing.wake = () => sprout.forEach((cube) => this.solid.hide(cube)) // the trunk takes its place
    } else {
      this.put(t, 0.3, tall * 0.72, 0, 0.5, 0.15, 0.15, BARK)
      this.put(t, -0.1, tall * 0.9, 0.25, 0.15, 0.15, 0.45, BARK)
    }
    const leaf = old ? BLOSSOM : kind === 'fruit' ? FRUIT : LEAF
    const f = old ? 1.7 : seedling ? 0.8 : 1
    const recipe = old ? 0 : Math.floor(this.chance(tile * 7 + 3) * CANOPIES.length)
    const top = CANOPIES[recipe]
    const mx = this.chance(tile * 5 + 1) < 0.5 ? -f : f // mirrored left to right, or front to back, or both
    const mz = this.chance(tile * 3 + 2) < 0.5 ? -f : f
    for (const [dx, dy, dz, wide, high, deep, shade] of top) this.put(t, dx * mx, tall + dy * f, dz * mz, wide * f, high * f, deep * f, leaf[shade], true)
    // Fruit, but only once there are bees to set it (`combos`): apples on a fruit tree, and oranges on some of the first
    // island's own trees. Not on all of them.
    const fruit = kind === 'fruit' ? 0xee6a62 : kind === 'oak' && !seedling && this.isle[tile] === 0 && this.chance(tile * 11 + 4) < 0.4 ? 0xffa94d : 0
    const apples = fruit ? APPLES[recipe].map(([dx, dy, dz]) => this.solid.add(x + dx * mx, y + tall + dy * f, z + dz * mz, 0.18, 0.18, 0.18, fruit, t, false)) : []
    if (fruit) thing.extra = apples
    // And what the bees bring out on the old tree is blossom: a few small flowers, here and there all over it.
    if (old) thing.extra = FLOWERS.flatMap(([spots, colors]) => spots.map(([dx, dy, dz], k) => this.solid.add(x + dx * mx, y + tall + dy * f, z + dz * mz, 0.2, 0.2, 0.2, colors[k % colors.length], t, false)))
    const [px, py, pz, , high] = top.reduce((a, b) => (b[1] + b[4] / 2 > a[1] + a[4] / 2 ? b : a))
    thing.perch = [x + px * mx, y + tall + (py + high / 2) * f, z + pz * mz]
    if (!fruit) return t
    // A knock on a tree that bears fruit brings a few leaves down, and an apple (or an orange), once the bees have set
    // some. It lies where it fell (a spot kept clear of grass) until somebody comes and eats it, and the tree grows another.
    const [ax, az] = this.room(tile, 0.2, tile * 29 + 5) ?? [0.3, 0.32]
    const fallen = this.solid.add(x + ax, y + 0.09, z + az, 0.18, 0.18, 0.18, fruit, t, false)
    let lying = false
    const gone = () => {
      lying = false
      this.solid.hide(fallen)
    }
    // Whoever is about comes for it. If nobody does, it lies there a while, and then it is gone.
    const call = (tries: number) => {
      if (!lying) return
      const coming = this.fetch(x + ax, y, z + az, (c) => {
        this.critters.perform(c, ['bird', 'chick'].includes(c.kind) ? 'peck' : 'chew')
        c.rest = 2.6
        this.after(1.7, () => {
          if (!lying) return
          gone()
          this.word('nom', c.x, c.y + 0.6, c.z)
          for (let k = 0; k < 2; k++) this.bits.spawn(c.x + any() * 0.3, c.y + 0.5, c.z + any() * 0.3, any(), 2.2, any(), 0.12, 0xff8fb0, 0.8, NEVER, 0, 2)
        })
      })
      if (!coming) this.after(2, () => (tries ? call(tries - 1) : gone()))
    }
    // An apple tree is one from the start. An oak is an orange tree only once it has oranges on it (`combos`): until
    // then it looks like the oaks next to it, so it says nothing and answers no knock, as they do.
    Object.assign(kind === 'fruit' ? thing : (thing.ripe = {}), {
      tip: kind === 'fruit' ? 'A fruit tree. Knock, and it lets go of things' : 'An orange tree. Knock, and it lets go of things',
      fuss: 'The tree is giving what it has. Try another tree. This one is out of fruit, not out of goodwill.',
      sound: 'rustle',
      play: () => {
        for (let k = 0; k < 4; k++) this.bits.spawn(x + any(), y + tall + 0.3, z + any(), any(), 0.5, any(), 0.12, leaf[k % 3], 1.6, y, 0, 4)
        // `extra` is what waits for the bees: once it is gone, the apples are out.
        const apple = thing.up && !thing.extra && !lying ? apples.find((cube) => this.solid.on(cube)) : undefined
        if (apple === undefined) return
        lying = true
        const [bx, by, bz] = this.solid.at(apple)
        this.solid.hide(apple)
        this.after(25, () => this.solid.show(apple))
        this.bits.spawn(bx, by, bz, (x + ax - bx) / 0.45, 1.5, (z + az - bz) / 0.45, 0.18, fruit, 0.5, y + 0.09, 0)
        this.after(0.45, () => lying && this.solid.show(fallen))
        this.after(1, () => call(10))
      },
    })
    return t
  }

  /** Ground, water and whatever stands on one tile. */
  private lay(tile: number, c: string, s: number, level: number) {
    const isle = ISLES[s]
    const { look } = isle
    const bed = isle.beds.includes(c)
    const top = GROUND + level - (bed ? 0.6 : 0) + (isle.lift?.[c] ?? 0)
    this.mark[tile] = c
    this.isle[tile] = s
    this.tiles[s].push(tile)
    this.h[tile] = top
    this.bed[tile] = bed ? 1 : 0
    this.land(tile, (top - 0.3) / 2, 1, top - 0.3, 1, _c.set(look.soil).offsetHSL(0, 0, (rnd(tile) - 0.5) * 0.05).getHex())
    this.cap[tile] = this.land(tile, top - 0.15, 1, 0.3, 1, bed ? look.bed : look.dry[tile % 3])
    if (c === 'T') this.tree(tile, look.tree) // first, so that what lies on the ground keeps clear of its trunk
    if (bed) {
      this.hot[tile] = isle.lava?.includes(c) ? 1 : 0
      this.pool[tile] = (this.hot[tile] ? this.solid : this.wet).add(tx(tile), top + 0.22, tz(tile), 1, 0.44, 1, this.hot[tile] ? LAVA : (look.water ?? 0x86cdf5), -2 - tile, false)
    } else if (look.dress && '.T'.includes(c)) {
      const [a, b] = look.litter ?? STONE
      for (let k = 0; k < (look.dress === 'pebble' ? 1 : 2) + Math.round(this.chance(tile * 3)); k++) {
        const color = k ? a : b
        if (look.dress === 'snow') {
          // Snow lies in drifts: on a tile here and there, one low heap with a smaller one on top of it.
          if (k || this.chance(tile * 17 + 5) > 0.5) continue
          const [dx, dz] = [(this.chance(tile * 7) - 0.5) * 0.4, (this.chance(tile * 11) - 0.5) * 0.4]
          this.dress[tile].push(this.land(tile, top + 0.045, 0.56, 0.09, 0.46, 0xffffff, dx, dz), this.land(tile, top + 0.13, 0.32, 0.08, 0.26, 0xffffff, dx - 0.04, dz + 0.03))
          continue
        }
        // Straw, reeds and pebbles each get room of their own, like the grass that comes later.
        const wide = look.dress === 'pebble' ? 0.12 + k * 0.04 : 0.09
        const at = this.room(tile, wide, tile * 7 + k * 100)
        if (!at) continue
        at.push(look.dress === 'pebble' ? this.land(tile, top + 0.05 + k * 0.01, wide, 0.1 + k * 0.02, wide, color, at[0], at[1]) : this.land(tile, top + (look.dress === 'reed' ? 0.24 : 0.15), wide, look.dress === 'reed' ? 0.48 : 0.3, wide, color, at[0], at[1]))
        this.dress[tile].push(at[3])
        if (look.dress !== 'pebble') this.blade(at[3], tile)
      }
    }
    if (c === 'T') return
    if (c === 'o') this.stones(this.thing(tile), 0.9, tile)
    else if (c === 'b') {
      // A bush: twigs until its tile wakes, then leaves and two berries. It does nothing, and its label says which it is.
      const t = this.thing(tile, { tip: 'A bush, all twigs. It is waiting for water, like the rest of us', wake: () => (this.things[t].tip = 'A bush, with two berries on it. It grew them itself') })
      this.put(t, 0, 0.2, 0, 0.5, 0.4, 0.5, 0xa58f72)
      this.put(t, 0.25, 0.12, 0.2, 0.3, 0.25, 0.3, 0x97826a)
      this.put(t, 0, 0.42, 0, 0.75, 0.6, 0.75, 0x7fca6c, true)
      this.put(t, 0.3, 0.3, 0.25, 0.45, 0.4, 0.45, LEAF[0], true)
      this.put(t, -0.2, 0.72, 0.2, 0.16, 0.16, 0.16, 0xee6a62, true)
      this.put(t, 0.3, 0.5, -0.1, 0.16, 0.16, 0.16, 0xee6a62, true)
    } else isle.lay(this, tile, c)
  }

  /** A lid on a bed: a sheet of ice, or turf that looks like any other ground. Nothing flows under it. */
  cover(tile: number, turf = false) {
    this.lid[tile] = turf ? this.land(tile, this.h[tile] + 0.3, 1, 0.6, 1, this.look(tile).dry[tile % 3]) : this.land(tile, this.h[tile] + 0.3, 1, 0.24, 1, 0xd7efff)
    this.turf[tile] = turf ? 1 : 0
    this.blocked[tile] = 1
  }
  /** @param melt the lid was ice: what is left of it is water */
  uncover(tile: number, melt = false) {
    this.rubble(this.lid[tile], tile, 4)
    this.solid.hide(this.lid[tile])
    this.lid[tile] = -1
    this.blocked[tile] = 0
    if (melt) this.fill(tile)
  }

  /** The middle of the land there is, and how far it reaches from there. */
  private fit() {
    let x0 = Infinity
    let x1 = -Infinity
    let z0 = Infinity
    let z1 = -Infinity
    for (let t = 0; t < W * D; t++) {
      if (!this.exists[t]) continue
      x0 = Math.min(x0, tx(t))
      x1 = Math.max(x1, tx(t))
      z0 = Math.min(z0, tz(t))
      z1 = Math.max(z1, tz(t))
    }
    this.goal.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    this.reach = 0
    for (let t = 0; t < W * D; t++) if (this.exists[t]) this.reach = Math.max(this.reach, Math.hypot(tx(t) - this.goal.x, tz(t) - this.goal.z) + 0.7)
  }

  /** Water that is already there when an isle appears: it shows, and keeps a little green around it. */
  private surface(s: number, wait: number) {
    for (const tile of this.tiles[s]) {
      if (!this.filled[tile]) continue
      this.wet.show(this.pool[tile], wait)
      this.join(tile)
      this.source(tile, 1.7, wait + 0.6)
      if (wait) this.after(wait, () => this.spill(tile)) // over the edge once the water is there, not while the land comes up
      else this.spill(tile)
    }
  }

  /** Where a tile of water or lava has nothing beside it, it falls over the edge. */
  private spill(tile: number) {
    for (const [di, dj] of NEAR) {
      const u = step(tile, di, dj)
      if (u < 0 || !this.exists[u]) this.pour(tile, di, dj, u)
    }
  }
  /**
   * Water (or lava) goes over an edge here: off the land altogether, or down a step into the tile below. It falls as a
   * steady stream of drops right across the edge, and where it lands there is a little mist.
   * @param beyond the tile past the edge, where there is one that may yet come up out of the sea: once it has, nothing falls
   * @param below the tile it lands in, for a step down; without one it falls to the sea
   */
  private pour(tile: number, di: number, dj: number, beyond: number, below = -1) {
    this.falls.push([tx(tile) + di * 0.56, this.h[tile] + 0.44, tz(tile) + dj * 0.56, di, dj, below < 0 ? 0 : this.h[below] + 0.3, beyond, this.hot[tile]])
  }

  /**
   * New land comes up in a while (once the water has got there, or the bird). Nothing is said until then, and what was
   * said about it waits too: nobody should read that a mountain happens while the camera is still on its way to it.
   */
  soon(name: string, seconds: number) {
    if (!this.fast) this.still = Math.max(this.still, this.time + seconds + 0.2)
    this.after(seconds, () => this.raise(name))
  }
  /** A new isle comes up out of the sea, from (x, z) outwards; from its middle if not given. It says how long until it starts to. */
  raise(name: string, x?: number, z?: number) {
    const s = this.index(name)
    if (this.open[s]) return 0
    const [mx, mz] = this.middle(name)
    this.open[s] = true
    this.stirred = this.time
    this.keep(name, ['land', -1, '']) // a mark in the log: this is where it came up
    for (const tile of this.tiles[s]) this.exists[tile] = 1
    this.total += this.tiles[s].length
    this.fit()
    // The camera goes to look first, and it comes up once the camera is nearly there: from close up somewhere else it used
    // to come up while the camera was still on its way, and the camera got there in a rush with half of it missed.
    const lead = this.glance(mx, mz, Math.max(...this.tiles[s].map((t) => Math.hypot(tx(t) - mx, tz(t) - mz))) + 1.5)
    if (!this.fast) this.still = Math.max(this.still, this.time + lead + 1.2) // and words wait until it is up (see `watching`)
    // Ground first, what stands on it a moment later.
    for (const [cube, tile] of this.asleep[s]) this.solid.show(cube, lead + Math.hypot(tx(tile) - (x ?? mx), tz(tile) - (z ?? mz)) * 0.11 + (this.solid.owner[cube] >= 0 ? 0.35 : 0))
    this.after(lead, () => {
      this.surface(s, 1.2) // the water on it too, and whatever falls over its edge: not before the ground is there to fall from
      for (const critter of this.sleepers[s]) critter.hidden = false
      this.den.fresh = s // new land: the fox will want a look, if there is a way
      for (let k = 0; k < 5; k++) this.after(k * 0.2, thump)
      this.rumble(0.7)
      for (const tile of this.tiles[s]) if (rnd(tile) < 0.5) this.bits.spawn(tx(tile), 0.4, tz(tile), any() * 3, 6 + Math.random() * 5, any() * 3, 0.2, 0xeaf6ff, 1.4, 0, 0)
      this.notice([mx, GROUND + 1, mz], 3)
    })
    return lead
  }

  // --- water and waking ground ---------------------------------------------------------------

  /** Everything within `radius` tiles of this one wakes up, the nearest first. */
  source(tile: number, radius: number, delay = 0) {
    const i = tile % W
    const j = Math.floor(tile / W)
    for (let v = Math.max(0, j - 5); v < Math.min(D, j + 6); v++)
      for (let u = Math.max(0, i - 5); u < Math.min(W, i + 6); u++) {
        const d = Math.hypot(u - i, v - j)
        if (d <= radius && this.exists[u + v * W]) this.wakeAt[u + v * W] = Math.min(this.wakeAt[u + v * W], this.time + delay + d * 0.32 + rnd(u * 31 + v) * 0.25)
      }
  }

  /**
   * A click on water throws a flat stone at it. It lands where the click was and skips on, along the water whichever way
   * there is most of it, for as long as there is water under it, with a small splash at every touch. Then somewhere near
   * by a fish jumps at the noise.
   */
  private skip(tile: number) {
    const { critters } = this
    const wet = (u: number) => u >= 0 && !!this.exists[u] && !!this.filled[u] && !this.hot[u] && Math.abs(this.h[u] - this.h[tile]) < 0.1
    const x = Math.min(tx(tile) + 0.4, Math.max(tx(tile) - 0.4, this.at.x))
    const z = Math.min(tz(tile) + 0.4, Math.max(tz(tile) - 0.4, this.at.z))
    const top = this.h[tile] + 0.47
    const stone = (this.stone ??= Object.assign(critters.spawn('pebble', 0, -40, 0), { hidden: true, onPat: () => {} }))
    // One stone at a time. While it is on its way a click is only a finger in the water.
    if (!stone.hidden || this.fast) return this.splash(x, top, z, 3)
    if (++this.notes.stones === 10) this.aside('stones', NOTICED.stones)
    // Of two ways with as much water, the one that leads away from the camera.
    const run = ([di, dj]: number[]) => {
      let n = 0
      while (n < 3 && wet(step(tile, di * (n + 1), dj * (n + 1)))) n++
      return n * 10 - (di * Math.sin(this.yaw) + dj * Math.cos(this.yaw)) / Math.hypot(di, dj)
    }
    const [di, dj] = RING.reduce((a, b) => (run(b) > run(a) ? b : a))
    const [ux, uz] = [di / Math.hypot(di, dj), dj / Math.hypot(di, dj)]
    // Where it touches down: each skip shorter than the last, and none onto dry land.
    const spots = [[x, z]]
    for (const hop of [0.95, 0.7, 0.5, 0.35]) {
      const [px, pz] = spots[spots.length - 1]
      if (!wet(tileAt(px + ux * hop, pz + uz * hop))) break
      spots.push([px + ux * hop, pz + uz * hop])
    }
    const touch = (k: number) => {
      const [px, pz] = spots[k]
      note(0.7 + k * 0.07, 0.03)
      this.word(k ? '' : 'plip', px, top + 0.3, pz)
      const last = k === spots.length - 1
      this.splash(px, top, pz, last ? 5 : 3)
      if (last) return void (stone.hidden = true)
      const hop = Math.hypot(spots[k + 1][0] - px, spots[k + 1][1] - pz)
      critters.go(stone, spots[k + 1][0], top, spots[k + 1][1], 0.12 + hop * 0.22, 0.08 + hop * 0.28, () => touch(k + 1))
    }
    Object.assign(stone, { x: x - ux * 1.1, y: top + 0.7, z: z - uz * 1.1, hidden: false, face: Math.atan2(ux, uz), yaw: Math.atan2(ux, uz), size: 1 })
    critters.go(stone, x, top, z, 0.26, 0.1, () => touch(0))
    // The fish. Not up north: the penguin's pond has none, which is the trouble with it.
    if (ISLES[this.isle[tile]].name === 'snow') return
    const water = this.tiles[this.isle[tile]].filter((u) => u !== tile && wet(u) && this.mark[u] === this.mark[tile] && Math.hypot(tx(u) - x, tz(u) - z) < 3)
    const u = water[Math.floor(Math.random() * water.length)]
    if (u === undefined) return
    this.after(0.6 + Math.random() * 0.5, () => {
      const [vx, vz] = [any() * 1.6, any() * 1.6]
      this.bits.spawn(tx(u), this.h[u] + 0.45, tz(u), vx, 5.5, vz, 0.17, 0xff9a5c, 1.2, this.h[u] + 0.35, 0)
      this.splash(tx(u), this.h[u] + 0.47, tz(u), 2)
    })
  }

  splash(x: number, y: number, z: number, n: number, color = WATER) {
    for (let k = 0; k < n; k++) this.bits.spawn(x, y, z, any() * 3, 4 + Math.random() * 3, any() * 3, 0.13, color, 0.8, y - 0.2, 0)
  }

  /** Water (or lava) arrives in a bed. */
  fill(tile: number) {
    if (this.filled[tile]) return
    const look = this.look(tile)
    const hot = this.hot[tile]
    const x = tx(tile)
    const z = tz(tile)
    this.filled[tile] = 1
    this.stirred = this.time
    this.stir(x, z)
    if (hot) {
      this.solid.show(this.pool[tile])
      this.solid.paint(this.pool[tile], LAVA, 2.2)
    } else this.wet.show(this.pool[tile])
    this.solid.paint(this.cap[tile], look.wet)
    this.source(tile, look.reach)
    this.splash(x, this.h[tile] + 0.5, z, 3, hot ? 0xffb347 : WATER)
    this.spill(tile)
    this.join(tile)
    for (const heard of this.onFill) heard(tile)
  }
  /**
   * Water is one surface: where two tiles of it lie side by side at one height, the side each turns to the other is
   * not drawn (they are see-through, and each showed a wall inside the water: a seam at every join). Worked out
   * afresh for a tile and the four round it whenever it fills or drains; only what has changed goes to the graphics card.
   */
  private join(tile: number) {
    const water = (u: number) => u >= 0 && !!this.exists[u] && !!this.filled[u] && !this.hot[u]
    for (const u of [tile, ...NEAR.map(([di, dj]) => step(tile, di, dj))]) {
      if (u < 0 || !this.bed[u] || this.hot[u] || this.pool[u] < 0) continue
      let sides = 0
      ;[[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj], k) => {
        const v = step(u, di, dj)
        if (water(u) && water(v) && Math.abs(this.h[v] - this.h[u]) < 0.01) sides += 1 << k
      })
      this.wet.joined(this.pool[u], sides)
    }
  }

  /** The water leaves a bed again: the tide goes out. Block the bed as well, or its neighbours fill it straight back up. */
  drain(tile: number) {
    if (!this.filled[tile]) return
    this.filled[tile] = 0
    this.wet.hide(this.pool[tile])
    this.join(tile)
    this.solid.paint(this.cap[tile], this.look(tile).bed)
  }

  /** It creeps one tile further along every open bed, downhill or level. */
  private flow() {
    this.flows++
    const next: number[][] = []
    for (let t = 0; t < W * D; t++) {
      if (!this.filled[t]) continue
      for (const [di, dj] of NEAR) {
        const u = step(t, di, dj)
        if (u < 0 || !this.exists[u] || !this.bed[u] || this.filled[u] || this.blocked[u] || this.h[u] > this.h[t] + 0.01) continue
        if (this.hot[u] !== this.hot[t] || (this.hot[u] && this.flows % 4)) continue // lava keeps to its own bed, and takes its time
        next.push([u, t, di, dj])
      }
    }
    for (const [u, t, di, dj] of next) {
      if (this.filled[u]) continue
      this.fill(u)
      // A step down is a small fall of its own.
      if (this.h[u] < this.h[t] - 0.3) this.pour(t, di, dj, -1, u)
    }
  }

  /** The frog's cloud drifts over an isle and rains there: rain-fed beds fill, and whatever was waiting for rain gets it. */
  rainOn(name: string, from: number[], then?: () => void) {
    const s = this.index(name)
    const [x, z] = this.middle(name)
    if (!this.drift) {
      const cubes = CLOUD.map(([, , , size]) => this.solid.add(0, -9, 0, size, size * 0.7, size, 0xeeeaf2, -1, false))
      cubes.forEach((cube, k) => this.solid.show(cube, k * 0.15))
      this.drift = { cubes, x: from[0], z: from[1], to: from, busy: false }
    }
    const { drift } = this
    if (drift.busy) return
    drift.busy = true
    drift.to = [x, z]
    this.trail(() => (Math.hypot(drift.to[0] - drift.x, drift.to[1] - drift.z) > 0.1 ? [drift.x, drift.z] : undefined), 30) // the camera goes with the cloud
    drift.then = () => {
      this.showers.push([x, z, this.time + 4.5])
      // What the rain feeds starts to fill while it is still raining, a tile at a time from under the cloud outwards:
      // the first water a little under a second in, the last by two and a half. (It used to wait for the rain to
      // stop, four and a half seconds, and then all of it was there at once.)
      const fed = this.tiles[s].filter((tile) => ISLES[s].rainfed?.includes(this.mark[tile])).sort((a, b) => Math.hypot(tx(a) - x, tz(a) - z) - Math.hypot(tx(b) - x, tz(b) - z))
      fed.forEach((tile, k) => this.after(0.8 + (1.6 * k) / Math.max(1, fed.length - 1), () => this.fill(tile)))
      this.after(4.5, () => {
        drift.busy = false
        for (const thing of this.things) if (this.isle[thing.tile] === s) thing.rain?.()
        then?.()
      })
    }
  }

  /** Night falls, or lifts. Whatever glows, glows. */
  setNight(on: boolean) {
    this.night = on
    for (const [cube, color] of this.glows) this.solid.paint(cube, color, on ? 2.6 : 1)
    // Flowers shut for the night, one after another, and open again in the morning.
    for (const head of this.blooms)
      this.after(Math.random() * 1.5, () => {
        this.solid.size(head, on ? 0.1 : 0.2, on ? 0.12 : 0.18, on ? 0.1 : 0.2)
        this.solid.poke(head, 5)
      })
    for (const heard of this.onNight) heard(on)
  }
  /** This cube shines in the dark. */
  glow(cube: number, color: number) {
    this.glows.push([cube, color])
    if (this.night) this.solid.paint(cube, color, 2.6)
  }

  /** The bees are out: flowers on the tiles that would have had one, had the bees been there when they woke. */
  releaseBees(x: number, y: number, z: number) {
    this.hive = [x, y - 0.6, z, this.time]
    for (let k = 0; k < 9; k++) this.bees.push(this.solid.add(x, y - 0.6, z, 0.13, 0.13, 0.13, k % 3 ? 0xffcf3f : 0x4a4458))
    for (let u = 0; u < W * D; u++) {
      const shy = this.chance(u * 13) - this.look(u).flowers
      if (this.alive[u] && !this.bed[u] && shy >= 0 && shy < BEES) this.flower(u, 0.3 + rnd(u) * 2)
    }
  }

  /** One small flower on a living tile. */
  private flower(tile: number, wait: number) {
    const seed = tile * 17 + this.solid.count
    const at = this.room(tile, 0.2, seed)
    if (!at) return
    const x = tx(tile) + at[0]
    const z = tz(tile) + at[1]
    const { petals } = this.look(tile)
    at.push(this.solid.add(x, this.h[tile] + 0.14, z, 0.07, 0.28, 0.07, 0x67bd72, -2 - tile, false), this.solid.add(x, this.h[tile] + 0.34, z, 0.2, 0.18, 0.2, petals[Math.floor(rnd(seed + 2) * petals.length)], -2 - tile, false))
    this.solid.show(at[3], wait)
    this.solid.show(at[4], wait + 0.1)
    this.blade(at[3], tile)
    this.blade(at[4], tile)
    this.blooms.push(at[4])
  }
  /** Grass, a flower, straw, a reed: it leans away from the cursor, and bends when the wind blows. */
  private blade(cube: number, tile: number) {
    this.soft.add(cube)
    const [x, , z] = this.solid.at(cube)
    this.solid.bendy(cube, 1, this.h[tile], x, z)
  }

  /**
   * Room on a tile for a tuft or a flower `wide`: inside the tile, clear of a trunk in the middle of it and of whatever
   * grows there already, so that no two of them stand in each other. Nothing grows where something other than a tree stands.
   * @returns the note of the spot, for the cubes to be added to; nothing if there is no room
   */
  private room(tile: number, wide: number, seed: number) {
    if (this.standing[tile].some((t) => !this.things[t].perch)) return
    const taken = (this.spots[tile] ??= [])
    const reach = 1 - wide - 0.04
    for (let n = 0; n < 8; n++) {
      const x = (this.chance(seed + n * 31) - 0.5) * reach
      const z = (this.chance(seed + n * 31 + 7) - 0.5) * reach
      if (taken.some(([px, pz, half]) => Math.abs(px - x) < half + wide / 2 + 0.03 && Math.abs(pz - z) < half + wide / 2 + 0.03)) continue
      const spot = [x, z, wide / 2]
      taken.push(spot)
      return spot
    }
  }
  /** Room on a tile for something small that turns up there (a bottle on the beach): where, from the middle of the tile, or nothing if there is none. */
  place(tile: number, wide: number) {
    return this.room(tile, wide, tile * 13 + Math.floor(this.time))
  }
  /** What grows on a tile makes way: for a trunk `half` wide in the middle of it, or, with no width given, for anything at all. */
  clear(tile: number, half = 1) {
    this.spots[tile] = (this.spots[tile] ?? []).filter(([x, z, room, ...cubes]) => {
      const hit = Math.abs(x) < half + room && Math.abs(z) < half + room
      if (hit) for (const cube of cubes) this.solid.hide(cube)
      return !hit
    })
  }

  /** A thing comes to life: its hidden cubes pop out. */
  grow(t: number) {
    const thing = this.things[t]
    if (thing.up) return
    thing.up = true
    thing.grown.forEach((cube, k) => this.solid.show(cube, 0.15 + k * 0.12))
    thing.wake?.()
    if (!thing.perch) return
    this.perches.push(thing.perch)
    // A tree in leaf bends in the wind, all in one piece. Its perch says how, for whoever sits there to go along.
    const [x, ground, z] = [tx(thing.tile), this.h[thing.tile], tz(thing.tile)]
    for (const cube of [...thing.cubes, ...thing.grown, ...(thing.extra ?? [])]) this.solid.bendy(cube, thing.give ?? 0, ground, x, z)
    thing.perch.push(thing.give ?? 0, ground, x, z)
  }

  private wake(tile: number) {
    const s = this.isle[tile]
    const look = this.look(tile)
    this.alive[tile] = 1
    this.stirred = this.time
    this.lifeCount++
    this.awake[s]++
    note(this.lifeCount / this.total, 0.07)
    if (this.bed[tile]) {
      if (this.turf[tile] && this.lid[tile] >= 0) this.solid.paint(this.lid[tile], look.green[tile % 3])
      return
    }
    this.solid.paint(this.cap[tile], look.green[tile % 3])
    this.solid.poke(this.cap[tile], 2)
    // Snow melts away, straw and reeds turn green, pebbles stay as they are.
    this.dress[tile].forEach((cube, k) => {
      if (look.dress === 'snow') this.solid.hide(cube, k * 0.15)
      else if (look.dress !== 'pebble') this.solid.paint(cube, look.tuft)
    })
    for (let k = 0; k < look.tufts; k++) {
      const size = 0.12 + this.chance(tile * 7 + k) * 0.1
      const at = this.room(tile, size, tile * 3 + k * 1000)
      if (!at) continue
      at.push(this.solid.add(tx(tile) + at[0], this.h[tile] + size, tz(tile) + at[1], size, size * 2.2, size, k ? look.green[(tile + k) % 3] : look.tuft, -2 - tile, false))
      this.blade(at[3], tile)
      this.solid.show(at[3], 0.1 + k * 0.1)
    }
    if (this.chance(tile * 13) < look.flowers + (this.bees.length ? BEES : 0)) this.flower(tile, 0.4)
    for (const t of this.standing[tile]) if (this.things[t].auto) this.grow(t)
  }

  // --- animals and seeds --------------------------------------------------------------------

  /**
   * How well a small noise at (x, z) is heard from where the camera is: 1 from close up with the view on it, less from
   * further off, and nothing at all from where the whole island is in view, or with the view somewhere else.
   */
  hears(x: number, z: number) {
    return this.near * Math.max(0, 1 - Math.hypot(x - this.centre.x - this.view[0], z - this.centre.z - this.view[1]) / 9)
  }

  /** Whether a place is in the picture right now. (With nothing drawn, as in a test, nothing is.) */
  seen(x: number, y: number, z: number) {
    return !!this.camera && Math.abs(_p.set(x, y, z).project(this.camera).x) < 1 && Math.abs(_p.y) < 1 && _p.z < 1
  }
  /** Rain has just fallen here, or somebody has just come out of the water: whoever is that near and wet shakes dry. */
  soak(x: number, z: number, within: number) {
    if (this.fast) return
    for (const c of this.critters.list) if (Math.hypot(c.x - x, c.z - z) < within) this.after(Math.random() * 0.8, () => this.critters.perform(c, 'shake')) // (the frog too, on its pad: it called the rain, and it still gets wet)
  }

  /**
   * Whether somebody who flies sits at a place, or is on the way there. One spot, one bird: every place a bird comes
   * down on (a tree top, a mushroom cap, an arm of the scarecrow, the ground, a place by the fire, beside an apple) is
   * asked this first.
   * @param but the one who is asking
   */
  perched(x: number, y: number, z: number, but?: Critter) {
    for (const o of this.critters.list) {
      if (o === but || o.hidden || !FLIERS.includes(o.kind)) continue
      if (Math.hypot(o.x - x, o.y - y, o.z - z) < 0.6 || (o.t < 1 && Math.hypot(o.to[0] - x, o.to[1] - y, o.to[2] - z) < 0.6)) return true
    }
    return false
  }

  /**
   * An isle's flag: a pennant on a twig, on its highest open ground (the nearest of that to its middle), in a colour
   * of its own, going with the wind. A click on it says its line. It is made when the isle is whole, with no word said:
   * a game put back gets its flags back the same way. (Made by hand and not by `thing`: it must not use up one of the
   * turns by which things made later get their names in a saved game.)
   */
  private flag(s: number) {
    const [mx, mz] = this.middle(ISLES[s].name)
    const off = (u: number) => Math.hypot(tx(u) - mx, tz(u) - mz)
    const tile = this.tiles[s].filter((u) => this.free(u)).sort((a, b) => this.h[b] - this.h[a] || off(a) - off(b))[0]
    const [color, line] = FLAGS[ISLES[s].name] ?? []
    if (tile === undefined || !line) return
    this.flags[s] = true
    const t = this.things.push({ tile, cubes: [], grown: [], auto: false, key: `flag:${ISLES[s].name}`, sound: 'flap', tip: 'A flag. The isle put it up itself, and is trying to look casual', play: () => this.say(line, 'flag') }) - 1
    this.standing[tile].push(t)
    this.clear(tile)
    this.put(t, 0, 0.42, 0, 0.06, 0.84, 0.06, BARK)
    for (const [dx, wide, high] of [[0.17, 0.28, 0.2], [0.36, 0.1, 0.1]]) this.solid.bendy(this.put(t, dx, 0.72, 0, wide, high, 0.03, color), 0.2, this.h[tile], tx(tile), tz(tile))
  }

  /** Open ground: nothing stands there and no water runs through. */
  free(tile: number, big = false) {
    return !!this.exists[tile] && !this.bed[tile] && !this.standing[tile].length && this.foxless(tile, big ? 1.45 : 0.75) && !this.taken(tile)
  }
  /**
   * Whether somebody is on the ground of a tile, or on the way to it. One tile, one animal: every hop, walk, leap and
   * getting-off asks this of where it would come down (`free` does, for all of them), so that nobody lands in anybody.
   * Whoever is overhead (in flight, on a perch, on the tortoise's back) or in the water does not count.
   * @param but the one who is asking
   */
  taken(tile: number, but?: Critter) {
    const level = this.h[tile]
    for (const o of this.critters.list) {
      if (o === but || o.hidden || AIRY.includes(o.kind)) continue
      if (Math.abs(o.y - level) < 0.5 && tileAt(o.x, o.z) === tile) return true
      if (o.t >= 1 || Math.abs(o.to[1] - level) > 0.5) continue
      if (tileAt(o.to[0], o.to[2]) === tile) return true
      // And under a leap (somebody on a long high arc): every tile it passes over is spoken for until it is down.
      const steps = o.arc >= 1 ? Math.ceil(Math.hypot(o.to[0] - o.from[0], o.to[2] - o.from[2]) * 2.5) : 0
      for (let k = 1; k < steps; k++) if (tileAt(o.from[0] + ((o.to[0] - o.from[0]) * k) / steps, o.from[2] + ((o.to[2] - o.from[2]) * k) / steps) === tile) return true
    }
    return false
  }
  /**
   * Nobody lands on the fox: the tile she is on, and the one she is on her way to, are taken.
   * @param room how far off its middle has to be: more for somebody big, or for a bird, which comes in low and flat
   */
  /** Whether the fox stands within a tile of the straight way from one place to another: whoever walks it in one go would walk through her. */
  foxOnWay(x0: number, z0: number, x1: number, z1: number) {
    const fox = this.fox
    if (!fox || fox.hidden) return false
    const [dx, dz] = [x1 - x0, z1 - z0]
    const near = (x: number, z: number) => {
      const along = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(x0 + dx * along - x, z0 + dz * along - z) < 1.1
    }
    return near(fox.x, fox.z) || (fox.t < 1 && near(fox.to[0], fox.to[2])) // where she is, and where her hop is taking her
  }
  foxless(tile: number, room = 0.75) {
    const fox = this.fox
    if (!fox || fox.hidden) return true
    return Math.hypot(tx(tile) - fox.x, tz(tile) - fox.z) >= room && (fox.t >= 1 || Math.hypot(tx(tile) - fox.to[0], tz(tile) - fox.to[2]) >= room)
  }

  /**
   * Places to settle in a ring round a spot, for a gathering: only where there is open ground to settle on, about level
   * with the middle. A fire pit may stand at the top of a cliff, and nobody sleeps on thin air.
   * @param far how far out the ring lies
   * @param level how high the ground in the middle is
   * @returns for each place: x, the height of the ground there, z, and the angle it lies at
   */
  around(x: number, z: number, far: number, level: number, n = 12) {
    const places: number[][] = []
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + 0.4
      const u = tileAt(x + Math.sin(a) * far, z + Math.cos(a) * far)
      if (!this.free(u) || !this.foxless(u, 2.6) || Math.abs(this.h[u] - level) > 0.6) continue // (birds come to a gathering low and flat: not past the fox's ears)
      // Well inside its tile: the next one over may be sea. And a place of its own: not where a bird sits already, nor
      // so near another place that two who settle there would sit in each other (two places can end up in one corner of a tile).
      const [px, pz] = [Math.min(tx(u) + 0.3, Math.max(tx(u) - 0.3, x + Math.sin(a) * far)), Math.min(tz(u) + 0.3, Math.max(tz(u) - 0.3, z + Math.cos(a) * far))]
      if (this.perched(px, this.h[u], pz) || places.some((place) => Math.hypot(place[0] - px, place[2] - pz) < 0.6)) continue
      places.push([px, this.h[u], pz, a])
    }
    return places
  }

  /**
   * Open ground where a tree fits the place, and would not hide anything but another tree from the south, where the
   * camera starts. And not within two tiles of the old tree, which is big enough to grow into it (as in `deal`).
   */
  plantable(tile: number) {
    const behind = [[-1, -1], [0, -1], [1, -1], [1, -2], [2, -3]].map(([di, dj]) => step(tile, di, dj))
    const hides = behind.some((u) => u >= 0 && this.standing[u].some((t) => !this.things[t].perch))
    const old = this.things.find((thing) => thing.key === 'tree:old')
    const cramped = !!old && Math.max(Math.abs(tx(tile) - tx(old.tile)), Math.abs(tz(tile) - tz(old.tile))) < 3
    return this.free(tile) && !hides && !cramped && ['oak', 'fruit'].includes(this.look(tile).tree)
  }

  /** A sprout. It turns into a tree as soon as its tile is alive. */
  sapling(tile: number) {
    if (!this.free(tile)) return
    this.clear(tile, 0.19) // grass and flowers make way for the trunk
    const t = this.tree(tile, this.look(tile).tree, true)
    if (this.alive[tile]) this.after(0.8, () => this.grow(t))
  }

  /** Birds go from tree top to tree top. The flock carries seeds and drops them on open ground. */
  flit = (bird: Critter) => {
    const { critters } = this
    const fly = (x: number, y: number, z: number, then?: () => void) => {
      const far = Math.hypot(x - bird.x, z - bird.z)
      if (this.seat === bird) this.seat = undefined // off the tortoise, if that is where it was: the seat is free once it has really gone
      critters.go(bird, x, y, z, 0.7 + far / 4.5, 0.6 + far * 0.12, then) // unhurried, in a long arc: it used to zip
    }
    bird.roost = undefined
    let tile = -1
    for (let k = 0; k < 60 && tile < 0; k++) {
      const u = Math.floor(Math.random() * W * D)
      if (this.plantable(u) && this.foxless(u, 2.6) && !this.perched(tx(u), this.h[u], tz(u), bird) && !this.perched(tx(u), this.h[u] + 2.2, tz(u), bird)) tile = u
    }
    if (tile >= 0 && this.seeds > 0 && bird.kind === 'bird' && Math.random() < 0.6) {
      this.seeds--
      // It hangs there a moment, wings going, to see the seed down, before it is off again.
      bird.rest = 1.5
      return fly(tx(tile), this.h[tile] + 2.2, tz(tile), () => {
        critters.perform(bird, 'flap')
        this.bits.spawn(bird.x, bird.y, bird.z, 0, 0, 0, 0.14, BARK, 1, this.h[tile], 0)
        this.after(0.45, () => this.sapling(tile))
      })
    }
    bird.rest = 2 + Math.random() * 6
    // Now and then the tortoise will do for a perch: it gets a look for that, and takes the bird along.
    const tortoise = bird.kind === 'bird' && !this.seat && !this.rider && Math.random() < 0.15 ? this.tortoise : undefined
    if (tortoise && critters.lively(tortoise) && !this.perched(tortoise.x, tortoise.y + 0.81, tortoise.z, bird)) {
      bird.rest = 6 + Math.random() * 8
      fly(tortoise.x, tortoise.y + 0.81, tortoise.z, () => {
        this.seated = true
        critters.look(tortoise, bird, 2)
      })
      this.seat = bird // (after it has set off: setting off is what gives a seat up)
      this.seated = false
      return
    }
    // A perch nobody has: a few tries at one, and otherwise the ground.
    let perch: number[] | undefined
    for (let k = 0; k < 6 && !perch; k++) {
      const one = this.perches[Math.floor(Math.random() * this.perches.length)]
      if (one && !this.perched(one[0], one[1], one[2], bird)) perch = one
    }
    if (perch && Math.random() < 0.85) {
      bird.roost = perch
      fly(perch[0] + any() * 0.2, perch[1], perch[2] + any() * 0.2)
    } else if (tile >= 0) fly(tx(tile), this.h[tile], tz(tile))
    else {
      // Nowhere to perch and nothing to plant (early on, or over land just come up): down onto any open ground, rather
      // than hang in the air where it last was until there is.
      for (let k = 0; k < 60; k++) {
        const u = Math.floor(Math.random() * W * D)
        if (this.free(u) && this.foxless(u, 2.6) && this.open[this.isle[u]] && !this.perched(tx(u), this.h[u], tz(u), bird)) return fly(tx(u), this.h[u], tz(u))
      }
    }
  }
  /** The tortoise, once it is up and about. */
  private get tortoise() {
    return this.critters.list.find((c) => c.kind === 'tortoise' && c.thing === undefined)
  }

  /**
   * Somebody comes for something that lies on the ground: of those that walk, the nearest with open ground all the way;
   * failing that, a bird from wherever it is.
   * @param then called with whoever it was, once it has got there
   * @returns whether anybody is on the way
   */
  fetch(x: number, y: number, z: number, then: (c: Critter) => void) {
    const { critters } = this
    const far = (c: Critter) => Math.hypot(x - c.x, z - c.z)
    const about = (kinds: string[], most: number) => critters.list.filter((c) => kinds.includes(c.kind) && critters.lively(c) && c.next && c !== this.seat && far(c) < most).sort((a, b) => far(a) - far(b))
    // A straight line over ground at one height, with nothing standing in it but what stands at either end.
    const clear = (c: Critter) => {
      const steps = Math.ceil(far(c) * 2)
      for (let k = 1; k < steps; k++) {
        const u = tileAt(c.x + ((x - c.x) * k) / steps, c.z + ((z - c.z) * k) / steps)
        const end = u === tileAt(x, z) || u === tileAt(c.x, c.z)
        if (!this.exists[u] || this.bed[u] || Math.abs(this.h[u] - y) > 0.1 || (this.standing[u].length && !end) || this.taken(u, c)) return false
      }
      return Math.abs(c.y - y) < 0.1
    }
    const walker = about(['bunny', 'chick', 'marmot', 'tortoise', 'goat'], 4.5).find(clear)
    // The fox, if she is about and no further off than that: by her own way of going, tile by tile, to the nearest open ground beside it.
    const fox = !walker && this.fox && this.fox.next && critters.lively(this.fox) && !this.den.abed && far(this.fox) < 6 ? this.fox : undefined
    if (fox) {
      const came = this.reachable(tileAt(fox.x, fox.z))
      let to = -1
      for (const u of came.keys()) if (!this.standing[u].length && Math.hypot(tx(u) - x, tz(u) - z) < 1.3 && this.roomFor(fox, tx(u), this.h[u], tz(u))) to = to < 0 ? u : to
      if (
        this.send(came, to, () => {
          fox.face = Math.atan2(x - fox.x, z - fox.z)
          then(fox)
        })
      ) {
        fox.rest = 0
        return true
      }
    }
    // (A bird comes in low: not with the fox standing right there. Somebody will come once she has moved on.)
    const c = walker ?? (!this.foxless(tileAt(x, z), 2.6) || this.perched(x, y, z) ? undefined : about(['bird'], Infinity)[0])
    if (!c) return false
    // It stops just short. Those that hop go in hops; a bird comes in one flight.
    const d = Math.max(far(c), 0.01)
    const [sx, sz] = [c.x, c.z]
    const [ex, ez] = [x - ((x - sx) / d) * 0.3, z - ((z - sz) / d) * 0.3]
    const hops = walker && SMALL.includes(c.kind) ? Math.max(1, Math.round(d / 0.8)) : 1
    const [dur, arc] = !walker ? [0.6 + d / 6, 0.5 + d * 0.1] : SMALL.includes(c.kind) ? [0.32, 0.4] : [d * (c.kind === 'tortoise' ? 2.2 : 0.9), 0]
    c.roost = undefined
    // (Each hop of the way waits for anybody near who is up on a high jump to come down first: see `clearJump`.)
    const leg = (k: number): void => (this.aloft(c) ? this.after(0.3, () => leg(k)) : critters.go(c, sx + ((ex - sx) * k) / hops, y, sz + ((ez - sz) * k) / hops, dur, arc, () => (k < hops ? leg(k + 1) : then(c))))
    leg(1)
    return true
  }

  /**
   * A wooden sign beside the way onto a bridge: a board on a short post, with a few lines written on it. It faces south,
   * where the camera starts. A click reads it: one of its lines, and the next one the next time.
   * @param di which way the bridge leaves this tile, and `dj`: the sign stands to one side of that
   */
  signpost(tile: number, di: number, dj: number, lines: string[], via?: number[][]) {
    // The bridge it stands by is a way across for whoever walks: over the middle of the planks unless `via` says
    // otherwise (stones, a slab of ice), and past the sign on the side it does not stand on.
    const lane = [dj * 0.2, -di * 0.2]
    this.lanes.set(tile, lane)
    this.crossing(tile, step(tile, di * 2, dj * 2), via ?? [[tx(tile) + di + lane[0], this.h[tile] + 0.06, tz(tile) + dj + lane[1]]])
    let read = 0
    const t = this.thing(tile, { tip: 'A sign. Somebody wrote on it', fuss: 'You have read that sign twice through now. It has not changed. That is what makes it a sign.', play: () => this.say(lines[read++ % lines.length], 'sign') })
    const [x, z] = [-di * 0.12 - dj * 0.25, -dj * 0.12 + di * 0.25]
    this.put(t, x, 0.2, z, 0.1, 0.4, 0.08, BARK)
    this.put(t, x, 0.58, z, 0.5, 0.36, 0.08, 0xc9a06b)
    // Three lines of writing, lying on the face of the board.
    for (const [dy, wide] of [[0.1, 0.34], [0, 0.38], [-0.1, 0.24]]) this.put(t, x - 0.19 + wide / 2, 0.58 + dy, z + 0.05, wide, 0.04, 0.02, 0x6b5a5a)
  }

  /** A way over the water, for whoever goes on foot (see `ways`). */
  crossing(a: number, b: number, via: number[][], open = () => true) {
    this.ways.push({ a, b, via, open })
  }

  /** A slow wander from tile to tile, for animals with nothing left to do. */
  stroll = (c: Critter) => {
    const here = tileAt(c.x, c.z)
    const [di, dj] = NEAR[Math.floor(Math.random() * 4)]
    const u = step(here, di, dj)
    c.rest = 3 + Math.random() * 7
    if (u >= 0 && this.free(u, c.kind === 'tortoise') && this.isle[u] === this.isle[here] && Math.abs(this.h[u] - this.h[here]) < 0.1) this.critters.go(c, tx(u), this.h[u], tz(u), c.kind === 'snail' ? 7 : c.kind === 'tortoise' ? 2.6 : 1.1)
  }

  /** Swimmers drift from one tile of their water to the next; on a dry bed they walk it. */
  paddle = (c: Critter) => {
    const here = tileAt(c.x, c.z)
    const swims = (u: number) => u >= 0 && this.exists[u] && this.mark[u] === this.mark[here] && !this.blocked[u] && !!this.filled[u]
    // No two of them in one tile: where another swimmer is, or is making for, is taken. (Ducklings go where their mother goes.)
    const taken = (u: number) => this.critters.list.some((o) => o !== c && !o.hidden && o.next && FLOAT[o.kind] !== undefined && tileAt(o.t < 1 ? o.to[0] : o.x, o.t < 1 ? o.to[2] : o.z) === u)
    if (c.kind === 'fish' && this.aimed && this.filled[here] && Math.hypot(this.at.x - c.x, this.at.z - c.z) < 4.5) {
      // A fish comes to see what the cursor is: one tile of its water at a time, whichever brings it nearer. Two that
      // come for the same thing stop a tile apart.
      const far = (u: number) => Math.hypot(tx(u) - this.at.x, tz(u) - this.at.z)
      const open = NEAR.map(([di, dj]) => step(here, di, dj)).filter((u) => swims(u) && !taken(u))
      const to = open.reduce((a, b) => (far(b) < far(a) ? b : a), taken(here) ? (open[0] ?? here) : here)
      c.rest = 0.15
      if (to !== here) return this.critters.go(c, tx(to) + any() * 0.2, this.h[to] + FLOAT.fish, tz(to) + any() * 0.2, 0.7)
      c.face = Math.atan2(this.at.x - c.x, this.at.z - c.z)
      return
    }
    const [di, dj] = NEAR[Math.floor(Math.random() * 4)]
    const u = step(here, di, dj)
    c.rest = 0.5 + Math.random() * 3
    if (u >= 0 && this.exists[u] && this.mark[u] === this.mark[here] && !this.blocked[u] && (this.filled[u] || !this.filled[here]) && !taken(u))
      this.critters.go(c, tx(u) + any() * 0.3, this.h[u] + (this.filled[u] ? (FLOAT[c.kind] ?? 0.3) : 0), tz(u) + any() * 0.3, 1.8)
  }

  /** Bunnies, marmots and the crab make for the nearest bare ground on their isle. Where they land, it wakes. */
  hop = (c: Critter) => {
    if (c.still || this.aloft(c)) return void (c.rest = 0.3) // somebody is in the air over it, or near by: a hop would reach up into a leap
    const here = tileAt(c.x, c.z)
    const s = this.isle[here]
    this.source(here, 1.5)
    // Breadth first over the tiles it can stand on, to the nearest one with bare ground beside it.
    const from = new Map([[here, here]])
    const queue = [here]
    let to = -1
    for (let q = 0; q < queue.length && to < 0; q++)
      for (const [di, dj] of RING) {
        const u = step(queue[q], di, dj)
        if (u < 0 || !this.exists[u] || this.isle[u] !== s) continue
        if (!this.alive[u] && this.wakeAt[u] === Infinity) to = queue[q]
        else if (!from.has(u) && !this.bed[u] && !this.standing[u].length && this.foxless(u) && !this.taken(u, c) && (!di || !dj || (this.foxless(step(queue[q], di, 0)) && this.foxless(step(queue[q], 0, dj)) && !this.taken(step(queue[q], di, 0), c) && !this.taken(step(queue[q], 0, dj), c))) && Math.abs(this.h[u] - this.h[queue[q]]) < 1.2) { // (and not slantwise past anybody's nose: two who cross corners at once meet in the middle)
          from.set(u, queue[q])
          queue.push(u)
        }
      }
    if (to < 0) {
      // Nothing left to do but potter about.
      to = queue[1 + Math.floor(Math.random() * Math.min(8, queue.length - 1))] ?? here
      c.rest = 1.5 + Math.random() * 4
    } else c.rest = 0.2 + Math.random() * 0.5
    while (to !== here && from.get(to) !== here) to = from.get(to)!
    if (to === here) return
    const crab = c.kind === 'crab'
    this.critters.go(c, tx(to) + any() * 0.3, this.h[to], tz(to) + any() * 0.3, crab ? 0.5 : 0.34, crab ? 0 : 0.45)
    if (crab) c.face += Math.PI / 2 // sideways, as crabs do
  }

  /**
   * Leapfrog: a bunny that is patted with another near by goes over it in one arc, straight over its back, and lands
   * as far beyond it as it started short of it, if that is open ground; and then the other goes over it, if there is
   * room for that too. The one underneath is held still, and the one in the air is by then higher than its ears (see
   * the skill `draw-world`, a leap).
   */
  private leapfrog(a: Critter, again = true) {
    const { critters } = this
    if (a.still) return false // it is being leapt over itself, just now
    const far = (o: Critter) => Math.hypot(o.x - a.x, o.z - a.z)
    const others = critters.list.filter((o) => o !== a && o.kind === 'bunny' && o.next && critters.lively(o) && far(o) > 0.9 && far(o) < 2.7 && Math.abs(o.y - a.y) < 0.1).sort((p, q) => far(p) - far(q))
    for (const b of others) {
      const d = far(b)
      const reach = Math.max(1, d)
      const land = tileAt(b.x + ((b.x - a.x) / d) * reach, b.z + ((b.z - a.z) / d) * reach)
      if (land === tileAt(b.x, b.z) || !this.free(land) || Math.abs(this.h[land] - a.y) > 0.1) continue
      const [lx, lz] = [b.x + ((b.x - a.x) / d) * reach, b.z + ((b.z - a.z) / d) * reach]
      if (!this.clearJump(a, lx, lz, b)) continue
      // The one underneath holds still until the other is down: no hop of its own, no leap, whatever is clicked meanwhile.
      b.rest = Math.max(b.rest, 1.4)
      b.still = true
      // Down inside the tile it lands on.
      const inside = (at: number, middle: number) => Math.min(middle + 0.15, Math.max(middle - 0.15, at)) // (as far off the middle as a hop lands, and no further: its neighbours count on that)
      critters.go(a, inside(b.x + ((b.x - a.x) / d) * reach, tx(land)), this.h[land], inside(b.z + ((b.z - a.z) / d) * reach, tz(land)), 0.5 + (d + reach) * 0.12, 1.1 + 0.15 * Math.max(0, d + reach - 2), () => {
        a.rest = 1.2
        b.still = false
        critters.look(a, b, 1)
        if (again) this.after(0.4, () => critters.lively(b) && this.leapfrog(b, false))
      })
      return true
    }
    return false
  }
  /**
   * The one rule for every high jump (a leap over somebody, onto the tortoise, off it): whether one may set off from
   * where it is to a place just now. Not while anybody near is in the air on a high arc (two up there can meet), nor
   * while anybody near is in the middle of a hop of its own (a hopping bunny stands taller than a sitting one, and
   * the jump would come down through it), nor over anybody on the ground along the way but the ones named.
   * @param but whoever it is meant to go over, or onto
   */
  private clearJump(a: Critter, x: number, z: number, ...but: Critter[]) {
    if (this.aloft(a)) return false
    const span = (x - a.x) ** 2 + (z - a.z) ** 2 || 1
    const near = (ox: number, oz: number) => {
      const along = Math.min(1, Math.max(0, ((ox - a.x) * (x - a.x) + (oz - a.z) * (z - a.z)) / span))
      return Math.hypot(a.x + (x - a.x) * along - ox, a.z + (z - a.z) * along - oz) < 0.7
    }
    for (const o of this.critters.list) {
      if (o === a || o.hidden || AIRY.includes(o.kind) || FLIERS.includes(o.kind)) continue
      if (o.t < 1 && Math.hypot(o.x - a.x, o.z - a.z) < 6) return false
      if (!but.includes(o) && Math.abs(o.y - a.y) < 1.2 && near(o.x, o.z)) return false
    }
    return true
  }
  /** Whether anybody near one animal is up in the air on a high arc just now: a leap, or a jump onto the tortoise or off it. */
  private aloft(c: Critter) {
    return this.critters.list.some((o) => o !== c && !o.hidden && o.t < 1 && o.arc >= 0.48 && !FLIERS.includes(o.kind) && Math.hypot(o.x - c.x, o.z - c.z) < 5)
  }
  /**
   * The bus: a pat on the tortoise, once it is up and about, and the nearest bunny hops onto its shell, rides a while
   * and hops off. One passenger at a time: a bird sitting there leaves first.
   */
  private board(tortoise: Critter) {
    const { critters } = this
    if (this.rider || !tortoise.next || tortoise.nap > 0.1 || this.aloft(tortoise)) return
    // A bird that has the seat gives it up: it is off, and the bunny is called again in a moment (see `pat`).
    if (this.seat) return void (this.seated && (this.seat.rest = 0))
    const far = (o: Critter) => Math.hypot(o.x - tortoise.x, o.z - tortoise.z)
    const bunny = critters.list.filter((o) => o.kind === 'bunny' && o.next && critters.lively(o) && far(o) < 4.5 && Math.abs(o.y - tortoise.y) < 0.3).sort((a, b) => far(a) - far(b))[0]
    if (!bunny || tortoise.t < 1 || !this.clearJump(bunny, tortoise.x, tortoise.z, tortoise)) return // (it is asked again in a moment: see `pat`)
    this.rider = [bunny, bunny.next!, 0]
    bunny.next = undefined
    tortoise.rest = Math.max(tortoise.rest, 1.5) // it waits for its passenger
    critters.go(bunny, tortoise.x, tortoise.y + 0.81, tortoise.z, 0.35 + far(bunny) * 0.12, 0.6 + far(bunny) * 0.15, () => this.rider && (this.rider[2] = this.time + 10 + Math.random() * 8))
  }

  // --- the fox ------------------------------------------------------------------------------
  // She is the one animal that goes everywhere there is a way to: tile by tile, a hop each, over the bridges and the
  // stones of the isles that are up. She starts asleep in a nest on the rim of the first island; a click wakes her.
  // After that she goes from one small thing to the next (a drink, the fish, a bunny, the sails of the windmill, the
  // shore where a way is still shut), by day and on some nights; the other nights she goes home and sleeps.

  /** Her nest, and her in it: called by the first island for the tile it keeps for that. */
  nest(tile: number, t: number) {
    const fox = (this.fox = this.critters.spawn('fox', tx(tile), this.h[tile] + 0.04, tz(tile), 0xf08a4b))
    Object.assign(fox, { thing: t, nap: 1 }) // square to her nest: curled up she just fits inside the twigs
    this.den.tile = tile
    this.onNight.push((night) => {
      this.den.out = night && Math.random() < 0.4 // some nights she stays up
      if (!fox.thing) fox.rest = Math.min(fox.rest, 1.5)
    })
  }
  /** She wakes: a click on her in her nest. That click is her first pat, too. */
  wakeFox() {
    const { fox } = this
    if (!fox || fox.thing === undefined) return
    const nest = this.things[fox.thing]
    nest.tap = undefined
    nest.tip = 'A nest of twigs, still warm. The fox made it herself, and it shows'
    fox.thing = undefined
    this.memo.fox = 1
    this.woke = this.time
    this.say('The fox wakes, and looks at you for a while. She was dreaming that somebody came. She would rather not say how often.', 'fox')
    this.pat(fox)
    fox.rest = 1.6
    this.after(0.7, () => this.critters.perform(fox, 'stretch'))
    fox.next = this.roam
  }
  /** A pat: if the player is stuck just now, she goes and shows them something (see `plan`). */
  private patFox() {
    const { den, fox } = this
    if (!fox || fox.thing !== undefined || den.abed) return
    if (!this.stuck) {
      // A word about how she takes it: a different one every time, all of them once round before any comes again
      // (in a new order each round), and now and then one about what she was in the middle of.
      if (this.fast || this.time - this.woke < 5) return
      const doing = this.time < den.until ? den.doing : this.night ? 'night' : ''
      if (FOX_AT[doing] && !den.told.has(doing) && Math.random() < 0.7) {
        den.told.add(doing)
        return this.say(FOX_AT[doing])
      }
      if (!den.bag.length) {
        if (den.rounds++) den.told.clear()
        den.bag = FOX_PATS.map((_, k) => k).sort(() => Math.random() - 0.5)
        // (The very first is always the same one.)
        if (!this.notes.said.includes('foxpat')) {
          den.bag.splice(den.bag.indexOf(0), 1)
          den.bag.push(0)
          this.notes.said.push('foxpat')
        }
      }
      return this.say(FOX_PATS[den.bag.pop()!])
    }
    den.hint = true
    // At once, unless she is half way over a bridge: that she finishes first.
    if (this.walkable(tileAt(fox.x, fox.z))) den.trail.length = 0
    den.errand = undefined
  }
  /** Whether she may stand on a tile: ground, nothing on it (but a bridge's own tile is its way on, and her nest is hers), nothing low over it. */
  private walkable(u: number) {
    return !!this.exists[u] && !this.bed[u] && !this.roofed[u] && (!this.standing[u].length || this.lanes.has(u) || u === this.den.tile)
  }
  /** Every tile she can get to from one, nearest first, each with the tile she would come to it from: a step up or down at most, over a brook at a leap, and over the sea only by a way that is open. */
  private reachable(from: number) {
    const came = new Map([[from, from]])
    const queue = [from]
    for (let q = 0; q < queue.length; q++) {
      const at = queue[q]
      for (const [di, dj] of NEAR) {
        let u = step(at, di, dj)
        // A river one tile wide she takes at a leap, bank to bank: not lava, not with a dam or a lodge in the way, and not a wider water.
        if (u >= 0 && this.exists[u] && this.bed[u] && !this.hot[u] && !this.standing[u].length) {
          u = step(u, di, dj)
          if (u >= 0 && Math.abs(this.h[u] - this.h[at]) > 0.1) continue
        }
        if (u < 0 || came.has(u) || !this.walkable(u) || Math.abs(this.h[u] - this.h[at]) > 1.05) continue
        came.set(u, at)
        queue.push(u)
      }
      for (const { a, b, open } of this.ways) {
        const u = a === at ? b : b === at ? a : -1
        if (u < 0 || came.has(u) || !this.walkable(u) || !open()) continue
        came.set(u, at)
        queue.push(u)
      }
    }
    return came
  }
  /**
   * Somebody on foot goes to the nearest tile that will do, by the fox's ways and at a hop a tile, and `then` happens there.
   * @param hop what one hop is: it is given the place, and what to call once there (a crab goes sideways)
   * @returns whether there is a way
   */
  lead(c: Critter, ok: (u: number) => boolean, hop: (x: number, y: number, z: number, then: () => void) => void, then: () => void) {
    const came = this.reachable(tileAt(c.x, c.z))
    let to = -1
    for (const u of came.keys()) if (to < 0 && ok(u)) to = u
    if (to < 0) return false
    const way: number[] = []
    for (let u = to; came.get(u) !== u; u = came.get(u)!) way.unshift(u)
    let waits = 0
    const next = () => {
      const u = way.shift()
      if (u === undefined) return then()
      // (The fox in the way: a moment's wait, and another; and if she will not move, asleep there perhaps, it ends here.)
      if (!this.foxless(u)) return void (++waits > 12 ? then() : (way.unshift(u), this.after(0.5, next)))
      hop(tx(u), this.h[u], tz(u), next)
    }
    next()
    return true
  }
  /** Where she stands on a tile: its middle, to one side on a bridge's tile, on the straw in her nest. */
  private stand(u: number) {
    const lane = this.lanes.get(u)
    return [tx(u) + (lane?.[0] ?? 0), this.h[u] + (u === this.den.tile ? 0.04 : 0), tz(u) + (lane?.[1] ?? 0)]
  }
  /** She sets off for a tile she can get to, and does `errand` when she is there. */
  private send(came: Map<number, number>, to: number, errand?: () => void) {
    const { den } = this
    if (to < 0 || !came.has(to)) return false
    den.trail.length = 0
    // Back from where she is going to where she is: each tile's place, and before it the stones or planks that lead to it.
    for (let u = to; came.get(u) !== u; u = came.get(u)!) {
      const from = came.get(u)!
      den.trail.unshift(this.stand(u))
      const way = Math.abs(tx(u) - tx(from)) + Math.abs(tz(u) - tz(from)) > 1 ? this.ways.find(({ a, b }) => (a === from && b === u) || (a === u && b === from)) : undefined
      if (way) den.trail.unshift(...(way.a === from ? way.via : [...way.via].reverse()))
    }
    den.errand = errand
    den.tries = den.steps = 0
    return true
  }
  /** Room for her at a place: nobody else on the ground within a tile of it, or on their way there. (Swimmers are below the bank, and whatever flies or perches is overhead.) */
  private roomFor(c: Critter, x: number, y: number, z: number) {
    for (const o of this.critters.list) {
      if (o === c || o.hidden) continue
      const level = (at: number) => at < y + 1 && at > y - 0.9 && !(at < y - 0.1 && FLOAT[o.kind] !== undefined && o.kind !== 'penguin') // on the ground she is on: not overhead, not down in the water (a penguin stands tall out of it)
      // (More room for the big ones, and for a bird on the ground or coming down to it: it takes off and lands low and
      // flat, over whoever is beside it. A long flight is still under a fox's ears two tiles from where it ends.)
      const bird = o.kind === 'bird' || o.kind === 'owl' || o.kind === 'dragon'
      const room = o.kind === 'tortoise' || o.kind === 'capybara' ? 1.45 : bird ? 2 : 0.9
      if ((level(o.y) && Math.hypot(o.x - x, o.z - z) < room) || (o.t < 1 && level(o.to[1]) && Math.hypot(o.to[0] - x, o.to[2] - z) < (bird ? 2.6 : room))) return false
      // Nor into the way of somebody who is on a straight way of their own just now (the penguin, off to the fire or up onto its slide).
      if (o.t < 1 && !bird && (level(o.y) || level(o.to[1]))) {
        const [dx, dz] = [o.to[0] - o.x, o.to[2] - o.z]
        const along = Math.min(1, Math.max(0, ((x - o.x) * dx + (z - o.z) * dz) / (dx * dx + dz * dz || 1)))
        if (Math.hypot(o.x + dx * along - x, o.z + dz * along - z) < room) return false
      }
    }
    return true
  }
  /** What she does next: the next hop of the way she is on; at the end of it, what she came for; and then somewhere new. */
  roam = (c: Critter) => {
    const { den, critters } = this
    if (den.sat) {
      // Up from sitting.
      c.tilt = 0
      c.y -= 0.045
      den.sat = false
    }
    const here = tileAt(c.x, c.z)
    const home = this.night && !den.out
    if (den.abed) {
      if (home) return void (c.rest = 1)
      den.abed = false
      c.rest = 3
      return void this.after(1.2, () => critters.perform(c, 'stretch'))
    }
    const next = den.trail[0]
    if (next && this.aloft(c)) return void (c.rest = 0.3) // somebody near is up on a high jump: she waits for them to land
    if (next && Math.hypot(next[0] - c.x, next[2] - c.z) > 2.3) den.trail.length = 0 // she has been somewhere else since (an apple): that way is no use now
    else if (next) {
      // She turns standing, between two hops, and only then goes: the way she looks.
      const way = Math.atan2(next[0] - c.x, next[2] - c.z)
      if (Math.abs(Math.atan2(Math.sin(way - c.face), Math.cos(way - c.face))) > 0.3) {
        c.face = way
        return void (c.rest = 0.22)
      }
      // Somebody in the way: she waits, and if they stay she thinks of something else.
      // (Before a leap over a brook, that goes for whoever is in the brook, too, and for what they are thinking of.)
      const [mx, mz] = [(c.x + next[0]) / 2, (c.z + next[2]) / 2]
      const leap = Math.hypot(next[0] - c.x, next[2] - c.z) > 1.5 && critters.list.some((o) => o !== c && !o.hidden && Math.hypot(o.x - mx, o.z - mz) < 0.95)
      if (leap || !this.roomFor(c, next[0], next[1], next[2])) {
        if (++den.tries > 4 && this.walkable(here)) den.trail.length = 0 // (on a plank or a stone she only waits: there is nowhere else to think of from there)
        return void (c.rest = 0.4 + Math.random() * 0.5)
      }
      // The way was found a while ago: if something has come to stand on the next tile since (a sapling), she thinks again.
      const onto = tileAt(next[0], next[2])
      if (this.exists[onto] && !this.walkable(onto)) return void (den.trail.length = 0)
      den.trail.shift()
      den.tries = 0
      // She gathers speed over the first two hops and loses it over the last two. Up or down a step, or over a brook, a higher hop.
      const slow = den.steps++ < 2 || den.trail.length < 2
      const far = Math.max(0.6, Math.hypot(next[0] - c.x, next[2] - c.z))
      critters.go(c, next[0], next[1], next[2], (slow ? 0.6 : 0.48) * Math.min(far, 1.5), 0.26 + 0.6 * Math.abs(next[1] - c.y) + 0.3 * Math.max(0, far - 1.2))
      return void (c.rest = 0.04)
    }
    if (den.errand) {
      const { errand } = den
      den.errand = undefined
      return errand()
    }
    this.plan(c, here, home)
  }
  /** Somewhere to go and something to do there. Each is tried in turn, from a different one each time, until one has a way to it. */
  private plan(c: Critter, here: number, home: boolean) {
    const { den, critters, bits } = this
    const came = this.reachable(here)
    const nearest = (ok: (u: number) => boolean) => {
      for (const u of came.keys()) if (ok(u)) return u
      return -1
    }
    // For her rounds, not always the nearest place of a kind: half the time any of them, or she would drink from one tile of one river all her life.
    const one = (ok: (u: number) => boolean) => {
      if (Math.random() < 0.5) return nearest(ok)
      const all = [...came.keys()].filter(ok)
      return all[Math.floor(Math.random() * all.length)] ?? -1
    }
    const beside = (u: number, ok: (v: number) => boolean) => NEAR.some(([di, dj]) => ok(step(u, di, dj)))
    const face = (x: number, z: number) => (c.face = Math.atan2(x - c.x, z - c.z))
    const fits = (u: number) => this.roomFor(c, tx(u), this.h[u], tz(u))
    c.tip = this.memo.tide && this.isle[here] === this.index('islet') ? 'A fox, waiting for the tide. She has done this before' : undefined
    c.rest = 1 + Math.random() * 3 // if nothing below comes of it, she stands about a while, never the same while twice
    if (home) {
      // Bedtime: home to the nest if there is a way, and to sleep; where she is, if there is none.
      if (here !== den.tile && this.send(came, den.tile)) return
      den.abed = true
      if (here === den.tile) c.face = 0
      c.rest = 2
      return void critters.perform(c, 'yawn')
    }
    if (den.hint) {
      // The player is stuck, and patted her: she goes to the nearest thing still to be found that she can get near,
      // sits down beside it and looks at it. A clue as a picture.
      den.hint = false
      let [to, best, at] = [-1, Infinity, -1]
      for (const thing of this.things) {
        if (!(thing.hits || thing.todo) || !this.exists[thing.tile]) continue
        const u = nearest((v) => v !== thing.tile && Math.max(Math.abs(tx(v) - tx(thing.tile)), Math.abs(tz(v) - tz(thing.tile))) <= 1 && fits(v))
        const far = u < 0 ? Infinity : Math.hypot(tx(u) - c.x, tz(u) - c.z) + (this.isle[u] === this.isle[here] ? 0 : 30)
        if (far < best) [to, best, at] = [u, far, thing.tile]
      }
      if (
        this.send(came, to, () => {
          face(tx(at), tz(at))
          Object.assign(c, { tilt: -0.28, y: c.y + 0.045, rest: 9 })
          den.sat = true
          critters.look(c, () => [tx(at), this.h[at] + 0.5, tz(at)], 9)
          this.think?.(c, 9) // and over her head, a bubble with a question in it
          this.say('The fox sits down by something you have not found yet, and waits. She has walked past it a hundred times and never touched it. Knowing what is wrong was never the hard part.', 'fox')
        })
      )
        return
    }
    if (den.fresh >= 0) {
      // New land has come up: if there is a way onto it, that is where she goes next.
      const s = den.fresh
      den.fresh = -1
      if (this.isle[here] !== s && this.send(came, nearest((u) => this.isle[u] === s && !this.lanes.has(u) && fits(u)), () => void critters.perform(c, 'sniff'))) return
    }
    const water = (v: number) => v >= 0 && !!this.filled[v] && !this.hot[v] && this.lid[v] < 0
    const sails = this.memo.wind && this.memo.mill ? critters.list.find((o) => o.kind === 'sails' && !o.hidden) : undefined
    const plans = [
      // A drink: to the bank, head down, and a drop or two.
      () => {
        const to = one((u) => beside(u, water) && fits(u))
        return this.send(came, to, () => {
          const [di, dj] = NEAR.find(([i, j]) => water(step(to, i, j))) ?? [0, 1]
          face(c.x + di, c.z + dj)
          c.rest = 4
          Object.assign(den, { doing: 'drink', until: this.time + 4 })
          this.after(0.3, () => critters.perform(c, 'graze'))
          for (const at of [1.4, 2.2]) this.after(at, () => c.act === 'graze' && bits.spawn(c.x + di * 0.5, c.y + 0.05, c.z + dj * 0.5, any(), 1.8, any(), 0.08, WATER, 0.6, c.y - 0.2, 0))
        })
      },
      // The fish: she watches one, pounces, and comes down short, on the bank where she stood. The fish is off, and then comes back to look at her.
      () => {
        const school = critters.list.filter((o) => o.kind === 'fish' && !o.hidden && water(tileAt(o.x, o.z)))
        const to = one((u) => fits(u) && school.some((o) => Math.abs(tx(u) - o.x) + Math.abs(tz(u) - o.z) < 1.3))
        return this.send(came, to, () => {
          const fish = school.find((o) => !o.hidden && Math.hypot(o.x - c.x, o.z - c.z) < 1.7)
          if (!fish) return
          c.rest = 5.5
          critters.look(c, fish, 1.6)
          this.after(1.8, () => {
            if (!critters.perform(c, 'pounce')) return
            this.after(0.7, () => {
              this.splash(fish.x, fish.y + 0.15, fish.z, 4)
              fish.rest = 0
            })
            this.after(2.6, () => critters.look(fish, c, 2))
          })
        })
      },
      // A bunny: she bows to it, tail going. It hops a tile off and looks back, and she gives a hop too.
      () => {
        const bunnies = critters.list.filter((o) => o.kind === 'bunny' && o.next && critters.lively(o))
        const to = one((u) => fits(u) && bunnies.some((o) => Math.abs(tx(u) - o.x) + Math.abs(tz(u) - o.z) < 1.3 && tileAt(o.x, o.z) !== u))
        return this.send(came, to, () => {
          const bunny = bunnies.find((o) => critters.lively(o) && Math.hypot(o.x - c.x, o.z - c.z) < 1.7)
          if (!bunny) return
          face(bunny.x, bunny.z)
          c.rest = 4
          critters.look(bunny, c, 1.2)
          this.after(0.3, () => Math.hypot(bunny.x - c.x, bunny.z - c.z) > 0.95 && critters.perform(c, 'bow')) // (a bow leans forward: not into a bunny that sits at the near edge of its tile)
          this.after(1.3, () => {
            if (!critters.lively(bunny)) return
            const from = tileAt(bunny.x, bunny.z)
            const far = (u: number) => Math.hypot(tx(u) - c.x, tz(u) - c.z)
            const off = RING.map(([di, dj]) => step(from, di, dj))
              .filter((u) => u >= 0 && this.free(u) && this.isle[u] === this.isle[from] && Math.abs(this.h[u] - this.h[from]) < 0.1)
              .reduce((a, b) => (far(b) > far(a) ? b : a), from)
            this.word(VOICES.bunny, bunny.x, bunny.y + 0.6, bunny.z)
            bunny.rest = 2.4
            if (off !== from && !this.aloft(bunny)) critters.go(bunny, tx(off) + any() * 0.3, this.h[off], tz(off) + any() * 0.3, 0.32, 0.5, () => critters.look(bunny, c, 2))
            this.after(0.8, () => (critters.perform(c, 'hop'), critters.look(c, bunny, 1.5)))
          })
        })
      },
      // The windmill, while it turns: she stands in front of it and her head goes round with one sail.
      () => {
        if (!sails) return false
        const mill = this.memo.mill
        const to = nearest((u) => Math.abs(tx(u) - tx(mill)) <= 2 && tz(u) - tz(mill) >= 2 && tz(u) - tz(mill) <= 3 && fits(u))
        return this.send(came, to, () => {
          c.rest = 6
          Object.assign(den, { doing: 'sails', until: this.time + 6 })
          critters.look(c, () => [sails.x + Math.cos(sails.roll) * 1.3, sails.y + Math.sin(sails.roll) * 1.3, sails.z], 5.5)
        })
      },
      // A way that is still shut: she stands on the shore nearest an isle that has not come up, and looks across.
      () => {
        const shut = ISLES.map((_, s) => s).filter((s) => !this.open[s])
        if (!shut.length || Math.random() > shut.length * 0.3) return false // (with one isle left, not the same shore every time)
        const [mx, mz] = this.middle(ISLES[shut[Math.floor(Math.random() * shut.length)]].name)
        let [to, best] = [-1, Infinity]
        for (const u of came.keys()) {
          const far = Math.hypot(tx(u) - mx, tz(u) - mz)
          if (far < best && !this.lanes.has(u) && fits(u)) [to, best] = [u, far]
        }
        return this.send(came, to, () => {
          c.rest = 5
          Object.assign(den, { doing: 'shore', until: this.time + 5 })
          critters.look(c, () => [mx, GROUND, mz], 4.5)
        })
      },
      // Or just somewhere else: near by, mostly; now and then anywhere at all that there is a way to.
      () => {
        const all = [...came.keys()].filter((u) => !this.lanes.has(u) && u !== den.tile)
        return this.send(came, all[Math.floor(Math.random() * (Math.random() < 0.5 ? all.length : Math.min(all.length, 40)))] ?? -1)
      },
    ]
    const first = Math.floor(Math.random() * plans.length)
    for (let k = 0; k < plans.length; k++) if (plans[(first + k) % plans.length]()) return
  }

  // --- snails, stars, a balloon -------------------------------------------------------------

  /** Ten snails, one hiding on each of the ten isles: by preference right behind a tree, seen from where the camera starts. Blue until found, red after. */
  private hideSnails() {
    const all = this.extra('secret', { icon: 'snail/ff7a6b', hint: 'Ten isles, ten shells. They stay blue until somebody says hello. Same as anyone.' })
    ;['island', 'meadow', 'snow', 'mountain', 'swamp', 'beach', 'volcano', 'garden', 'islet', 'newland'].forEach((name, k) => {
      const s = this.index(name)
      const free = this.tiles[s].filter((u) => this.mark[u] === '.' && !this.standing[u].length && !this.bed[u])
      const behind = free.filter((u) => {
        const south = step(u, 0, 1)
        return south >= 0 && this.standing[south].some((t) => this.things[t].perch)
      })
      const among = behind.length ? behind : free
      const tile = among[Math.floor(rnd(this.seed * 97 + k * 13 + 5) * among.length)]
      const at = this.room(tile, 0.36, this.seed * 7 + k) ?? [0.25, 0.25] // so that no grass comes up through it
      const snail = this.critters.spawn('snail', tx(tile) + at[0], this.h[tile], tz(tile) + at[1], 0x86b6f5)
      this.snailOn[s] = false
      Object.assign(snail, { key: `snail${k}`, tip: 'A snail. In no hurry, and right about it', face: rnd(k + this.seed) * 6.3, yaw: rnd(k + this.seed) * 6.3, hidden: s > 0 })
      if (s) this.sleepers[s].push(snail)
      snail.onPat = () => {
        this.pat(snail)
        if (this.greeted.has(snail)) return
        // Found: its shell turns from blue to red, and from now on it goes for walks.
        this.greeted.add(snail)
        snail.next = this.stroll
        this.snailOn[s] = true
        this.critters.paint(snail, [1], 0xff7a6b)
        this.critters.paint(snail, [2, 3], 0xe9605a)
        const n = ++this.snails[0]
        this.say(n < 10 ? `A snail! That is ${n} of ten. There is one on every isle, and each believes it is the only snail.` : 'A snail! That is all ten. They have never met. You are the only thing they have in common.', 'snail')
        if (n === 10) all('Secret: ten snails, one on every isle. They are off on a very slow race. Nobody will finish, and all of them are winning.')
        if (n === 10) this.after(8, () => this.aside('snails', NOTICED.snails))
      }
      if (name !== 'meadow') return
      // The meadow's snail, once it has been said hello to, gets a lift: it rides about on the tortoise from then on.
      let riding = 0 // 1 on its way up, 2 up
      this.ticks.push(() => {
        const { tortoise } = this
        if (!tortoise || !this.greeted.has(snail)) return
        if (riding === 2) return void Object.assign(snail, { x: tortoise.x, y: tortoise.y + 0.8 * (1 - tortoise.nap * 0.3), z: tortoise.z, face: tortoise.yaw })
        if (riding || snail.t < 1) return
        if (this.seat) return void (this.seat.rest = 0) // a bird is sitting there: it makes way
        this.seat = snail
        riding = 1
        snail.next = undefined
        this.critters.go(snail, tortoise.x, tortoise.y + 0.8, tortoise.z, 3, 0.7, () => (riding = 2))
      })
    })
  }

  /**
   * Now and then somebody turns up who has nothing to do with anything: a capybara in the hot spring on the snow, or an axolotl
   * in the bog of the swamp, each once there is water there. One visit in four, and not the same on the next. Nothing counts it.
   */
  private rareVisitor(kind = Math.random() < 0.25 ? (Math.random() < 0.5 ? 'capybara' : 'axolotl') : undefined) {
    if (kind !== 'capybara' && kind !== 'axolotl') return
    const guest = this.critters.spawn(kind, 0, -40, 0, kind === 'capybara' ? 0xb98a5e : 0xffb3c7)
    Object.assign(guest, { hidden: true, tip: kind === 'capybara' ? 'A capybara. It found the hot water and stopped wanting things' : 'An axolotl. It is smiling. It cannot not' })
    const water = this.tiles[this.index(kind === 'capybara' ? 'snow' : 'swamp')].filter((u) => this.mark[u] === (kind === 'capybara' ? 'h' : 'g'))
    const arrive = () => {
      if (!guest.hidden || water.some((u) => !this.filled[u])) return
      const home = water[water.length - 1]
      Object.assign(guest, { x: tx(home), y: this.h[home] + (kind === 'capybara' ? 0.14 : 0.26), z: tz(home), hidden: false, face: 0.5 })
      if (kind === 'axolotl') guest.next = this.paddle
    }
    // A pat on the capybara, and the penguin, if it is about, comes over and gets in beside it; and they yawn, one after the other.
    if (kind === 'capybara')
      guest.onPat = () => {
        this.pat(guest)
        const penguin = this.critters.list.find((c) => c.kind === 'penguin' && c.next && this.critters.lively(c) && this.isle[tileAt(c.x, c.z)] === this.index('snow'))
        const beside = water.find((u) => u !== tileAt(guest.x, guest.z) && Math.hypot(tx(u) - guest.x, tz(u) - guest.z) < 1.1)
        if (!penguin || beside === undefined) return
        penguin.rest = 6
        this.critters.go(penguin, tx(beside), this.h[beside] + 0.18, tz(beside), 0.6 + Math.hypot(tx(beside) - penguin.x, tz(beside) - penguin.z) * 0.4, 0.4, () => {
          this.splash(penguin.x, penguin.y + 0.2, penguin.z, 4)
          this.after(0.6, () => this.critters.perform(penguin, 'yawn'))
          this.after(2, () => this.critters.perform(guest, 'yawn'))
        })
      }
    this.onFill.push(arrive)
    arrive()
  }

  /** At night a star falls across the sky every so often. Catch it, and it is a wish: flowers, wherever its dust comes down. */
  private fallingStars() {
    const caught = this.extra('secret', { icon: 'star/fff3a8', hint: 'At night, things fall. Catch one. It will not fix anything, but you will have caught one.' })
    const star = (this.shooting = this.critters.spawn('star', 0, -40, 0, 0xfff3a8, undefined, 3))
    Object.assign(star, { hidden: true, grow: 1.5, tip: 'A falling star. Click fast, wish slow' })
    let wait = 5
    const was = new Vector3() // where it was a moment ago: the tail is laid between there and where it is now
    const wish = this.act('star', () => {
      this.say('You caught a falling star. Wherever its dust comes down, something flowers. This is not how stars work. Do not write in.', 'falling star')
      caught('Secret: you caught a falling star. Make a wish. Not that one. A smaller one.')
      const living = this.tiles.flat().filter((u) => this.alive[u] && !this.bed[u])
      for (let k = 0; k < 14 && living.length; k++) {
        const u = living[Math.floor(Math.random() * living.length)]
        this.bits.spawn(star.x, star.y, star.z, (tx(u) - star.x) / 1.2, 3, (tz(u) - star.z) / 1.2, 0.14, 0xfff3a8, 1.2, this.h[u], 0, (2 * (star.y - this.h[u] + 3.6)) / 1.44, 3)
        this.after(1.2, () => this.flower(u, 0))
      }
    })
    star.onPat = () => {
      if (star.hidden) return
      wish()
      star.hidden = true
    }
    this.ticks.push((dt) => {
      if (!star.hidden) {
        // A fine tail behind it, so that it is seen from far off: thick and short-lived by the head, thin and lasting
        // further back, and now and then a mote that drifts down out of it.
        for (const [size, life] of [[0.11, 0.2], [0.08, 0.45], [0.05, 0.9]]) {
          const t = Math.random()
          this.bits.spawn(was.x + (star.x - was.x) * t + any() * 0.06, was.y + (star.y - was.y) * t + any() * 0.06, was.z + (star.z - was.z) * t + any() * 0.06, 0, 0, 0, size, 0xfff3a8, life, NEVER, 0, 0, 3)
        }
        if (Math.random() < dt * 12) this.bits.spawn(star.x, star.y, star.z, any() * 0.4, 0, any() * 0.4, 0.05, 0xffffff, 1.4, NEVER, 0, 0.5, 3)
        was.set(star.x, star.y, star.z)
        return
      }
      if (this.fast || !this.night || (wait -= dt) > 0) return
      wait = 9 + Math.random() * 10
      // From one side of the sky to the other, slanting down, over the land there is.
      const a = Math.random() * 6.283
      const far = this.span + 3
      Object.assign(star, { x: this.centre.x + Math.cos(a) * far, y: GROUND + 10.5, z: this.centre.z + Math.sin(a) * far, hidden: false })
      was.set(star.x, star.y, star.z)
      this.notice(() => (star.hidden ? undefined : [star.x, star.y, star.z]), 5)
      this.critters.go(star, this.centre.x - Math.cos(a + 0.7) * far, GROUND + 6, this.centre.z - Math.sin(a + 0.7) * far, 6.5, 0, () => (star.hidden = true)) // 6.5 s across: a touch slower than it was, to be caught
    })
  }

  /** When the whole world is awake a balloon comes over to see, and stays. A click on it gets confetti, and the ending rolled again. */
  private balloon() {
    const { centre, span } = this
    const balloon = this.critters.spawn('balloon', centre.x + span + 12, GROUND + 13, centre.z - 6)
    balloon.tip = 'A balloon. It came to see what you did'
    const drift = () => this.critters.go(balloon, centre.x + any() * span, GROUND + 5.5 + Math.random() * 2, centre.z + any() * span, 22 + Math.random() * 10)
    const up = () => [balloon.x, balloon.y + 2.4, balloon.z]
    this.critters.go(balloon, centre.x + 2, GROUND + 6, centre.z + 1, 11, 0, () => (balloon.next = drift)) // unhurried: it has come a long way to look
    this.epilogue(up) // it starts on its piece as it comes in
    this.after(2.5, () => this.notice(up, 6)) // everybody watches it come in
    balloon.onPat = () => {
      if (this.hush) return this.stop() // in the middle of saying its piece: that will do
      this.notice(up, 3)
      this.word('thank you', balloon.x, balloon.y + 3.6, balloon.z)
      this.epilogue(up) // and it says it all again, from the top
      for (let k = 0; k < 30; k++) this.bits.spawn(balloon.x, balloon.y + 0.5, balloon.z, any() * 4, 2 + Math.random() * 3, any() * 4, 0.13, [0xff8fb0, 0xffd45c, 0x9be3d0, 0x86b6f5, 0xc4a4f0][k % 5], 2.6, NEVER, 0, 5)
    }
  }

  /**
   * The end, in words. Whoever is in the balloon has a few things to say, and they roll up over the island like the
   * credits of a film, with fireworks from about where things got better. Then the card. The space bar, or a click
   * anywhere on the picture, cuts it short; and once it is over, a click on the balloon rolls it again.
   * @param up where the balloon is, for those on the ground to look at
   */
  private epilogue(up: () => number[]) {
    const done = () => {
      this.hush = this.reel = undefined
      this.ended = true
      // The camera has stayed back and drifted round for as long as it lasted: from here the view stays where it is.
      this.orbit = Math.min(this.orbit, this.time)
      if (this.show?.free) this.show.until = Math.min(this.show.until, this.time)
    }
    if (this.fast) return done()
    try {
      localStorage.setItem(`${STORE}finished`, '1') // for the next island to know (see the constructor)
    } catch {
      // no storage: the next island will not know, and says nothing
    }
    // Whatever was still waiting to be said goes into the log unsaid, with a dot on the journal: the picture is the balloon's now.
    for (const line of this.lines.splice(0)) {
      if (this.moot(line)) continue
      this.keep(line)
      this.fresh.push(line)
    }
    const land = this.tiles.flat().filter((u) => this.exists[u])
    const lines = [
      'Hello. Up here, in the balloon. I have been watching. That is most of what a balloon is for.',
      'The whole world is awake. You did that, with one finger. Do not let it go to your head. Let it go to your head a little.',
      `You did it by knocking on it. ${this.knocks} knocks. I counted. Somebody should.`,
      'It was a game, of course. The island was never dry. Somebody drew it dry, so that you could fix it.',
      'Out there, the problems come in no useful shape. You know that. We solve them anyway.',
      'Here, for a few minutes, everything you touched got better. Notice how that felt.',
      'The island does not need you now. That was the point. Go and knock on something real. Gently.',
    ]
    // Slow enough to read every line twice as it goes by: as long, all told, as it would take to say them one by one.
    const seconds = Math.round(lines.reduce((all, line) => all + held(line), 0))
    const run = ++this.reels
    const live = () => run === this.reels && !!this.reel
    this.reel = { lines, seconds }
    this.cut = false
    this.hush = done
    for (const line of lines) this.keep(line, ['balloon', -1, ''])
    // Those on the ground look up at it now and then, and from about where things got better there are fireworks.
    for (let at = 0; at < seconds; at += 6) this.after(at, () => live() && this.notice(up, 2.5, Infinity, 0.5))
    for (let at = seconds * 0.45; at < seconds * 0.92; at += 1.4) this.after(at, () => live() && this.firework(land[Math.floor(Math.random() * land.length)]))
    this.after(seconds, () => live() && done())
    // The camera stays back and goes on drifting round for as long as it lasts, unless the player has taken the view.
    if (this.show?.free && this.time < this.show.until) this.show.until = this.orbit = this.time + seconds
  }
  /** A firework, over a tile: any tile, if none is given, and nothing where there is no land. Some of those who are up look at it. */
  firework(u = Math.floor(Math.random() * W * D)) {
    if (!this.exists[u]) return
    const color = [0xff8fb0, 0xffd45c, 0x9be3d0, 0x86b6f5, 0xc4a4f0, 0xffffff][Math.floor(Math.random() * 6)]
    for (let k = 0; k < 28; k++) this.bits.spawn(tx(u), 8 + (u % 3), tz(u), Math.cos(k * 0.9) * (3 + (k % 3)), 3 * Math.sin(k * 1.7) + 2, Math.sin(k * 0.9) * (3 + (k % 3)), 0.16, color, 1.4, NEVER, 0, 5, 3)
    this.notice([tx(u), 8 + (u % 3), tz(u)], 1.2, Infinity, 0.4) // some of them look at this one, some at the next
  }

  /** The camera goes to one of the friends and stays with it, until the view is moved by hand. */
  follow(id: string) {
    this.jump = 0
    const all = this.critters.list.filter((c) => (c.friend ?? c.kind) === id && !c.hidden)
    const c = all.find((one) => one.thing === undefined) ?? all[0]
    if (!c) return this.say('Nobody of that name is about just now. They have lives. Small ones, but still.')
    this.following = c
    this.going = { x: c.x, z: c.z, zoom: Math.max(this.zoom, this.close) }
  }
  /** The view goes to a place and stays there, close up: asked for from the map, by a click on what a line was about. */
  visit(tile: number) {
    this.following = undefined
    const high = Math.max(this.h[tile] + 0.9, ...this.things.filter((thing) => thing.tile === tile).flatMap((thing) => [...thing.cubes, ...thing.grown].filter((cube) => this.solid.on(cube)).map((cube) => this.solid.top(cube)))) // its leaves count: a tree is mostly top
    this.going = { x: tx(tile), z: tz(tile), zoom: this.within(high, Math.max(this.zoom, this.close)) }
  }
  /**
   * A zoom to go and look at something with, brought down to the closest that still takes in all of it. The view looks
   * at the ground a thing stands on, and from close to that, whatever reaches or hangs high above it is off the top of
   * the picture: the cloud over its hill, for one.
   * @param high the height of the top of it
   */
  private within(high: number, zoom: number) {
    if (!this.far) return zoom
    const tan = Math.tan((((this.camera?.fov ?? 30) / 2) * Math.PI) / 180)
    // How far off the camera has to stand, for every unit of height over the ground it looks at. Seen from as low as it
    // comes, 0.85 of a height shows, and what is high is nearer too, by about half its height; the picture is taken to
    // end a little under its top edge, and on a narrow screen the land sits higher in it to begin with.
    const off = Math.max(0, high - 1.5) * (0.53 + 0.85 / (tan * (0.88 - this.spare * 0.85)))
    return Math.min(zoom, this.far / off)
  }
  /** How far in the view goes when the map takes it to see somebody or something: most of the way there is. */
  private get close() {
    return this.far ? this.far / (NEAREST * 1.25) : (2.8 * this.span) / 9.45
  }

  /** An arrow stands over something for a while and bobs: this one. A click on the arrow is a click on what it points at. */
  private point(at: () => number[], until: () => boolean, hit: () => void) {
    const arrow = (this.arrow ??= this.critters.spawn('arrow', 0, -40, 0, POINTER, undefined, 1.7))
    const from = this.time
    arrow.hidden = false
    arrow.onPat = hit
    this.pointing = () => {
      const [x, y, z] = at()
      Object.assign(arrow, { x, y: y + 0.25 + Math.abs(Math.sin((this.time - from) * 4)) * 0.3, z, yaw: this.yaw, face: this.yaw })
      if (this.time - from < 14 && !until()) return
      arrow.hidden = true
      this.pointing = undefined
    }
  }

  /** What the animals make of each other, and what shows of what they are up to. */
  private company(dt: number) {
    const { critters, bits, seat, tortoise } = this
    for (const c of critters.list) {
      // A duck with its head under sends a drop or two up; a dragon that yawns lets a little fire go.
      if (c.act === 'dip' && Math.random() < dt * 4) bits.spawn(c.x + Math.sin(c.yaw) * 0.3, c.y + 0.12, c.z + Math.cos(c.yaw) * 0.3, any() * 1.2, 2, any() * 1.2, 0.09, WATER, 0.6, c.y, 0)
      if (c.act === 'shake' && Math.random() < dt * 14) bits.spawn(c.x, c.y + 0.35 * c.grow, c.z, any() * 3.5, 1.2, any() * 3.5, 0.07, WATER, 0.5, c.y, 0)
      if (c.act === 'yawn' && c.kind === 'dragon' && c.acted > 0.7 && c.acted < 1.3 && Math.random() < dt * 25)
        bits.spawn(c.x + Math.sin(c.yaw) * 0.35, c.y + 0.45, c.z + Math.cos(c.yaw) * 0.35, Math.sin(c.yaw) * 1.2 + any() * 0.4, 0.9, Math.cos(c.yaw) * 1.2 + any() * 0.4, 0.09, 0xffb347, 0.5, NEVER, 0, -1, 2.2)
      if (c.kind !== 'dragon' || c.t >= 1 || c.hidden) continue
      // Small things on the ground do not care for a dragon overhead: they are off, a hop away, and then look back at it.
      for (const small of critters.list) {
        if (!SMALL.includes(small.kind) || !small.next || !critters.lively(small) || this.aloft(small) || c.y - small.y < 0.6 || Math.hypot(c.x - small.x, c.z - small.z) > 1.7) continue
        const here = tileAt(small.x, small.z)
        const far = (u: number) => Math.hypot(tx(u) - c.x, tz(u) - c.z)
        const to = RING.map(([di, dj]) => step(here, di, dj))
          .filter((u) => u >= 0 && this.free(u) && this.isle[u] === this.isle[here] && Math.abs(this.h[u] - this.h[here]) < 0.1)
          .reduce((a, b) => (far(b) > far(a) ? b : a), here)
        if (to === here) continue
        this.word(VOICES[small.friend ?? small.kind] ?? '', small.x, small.y + 0.6, small.z)
        small.rest = 1.6
        critters.go(small, tx(to) + any() * 0.3, this.h[to], tz(to) + any() * 0.3, 0.32, 0.5, () => critters.look(small, c, 1.5))
      }
    }
    // A bunny on the tortoise goes where the tortoise goes, and after a while hops off onto open ground beside it.
    if (this.rider) {
      const [bunny, was, until] = this.rider
      const on = tortoise && [tortoise.x, tortoise.y + 0.81 * (1 - tortoise.nap * 0.3), tortoise.z]
      // (Where to get off is only looked for once the ride is over: nothing is made anew in a frame until then.)
      const off = !on || bunny.hidden || !until || this.time < until ? undefined : NEAR.map(([di, dj]) => step(tileAt(on[0], on[2]), di, dj)).find((u) => u >= 0 && this.free(u) && Math.abs(this.h[u] - tortoise!.y) < 0.1)
      if (!on || bunny.hidden) {
        bunny.next = was
        this.rider = undefined
      } else if (!until) bunny.to = on
      else if (off !== undefined && critters.lively(bunny) && tortoise!.t >= 1 && this.clearJump(bunny, tx(off), tz(off), tortoise!)) {
        this.rider = undefined
        critters.go(bunny, tx(off), this.h[off], tz(off), 0.4, 0.5, () => (bunny.next = was))
      } else {
        bunny.x = on[0]
        bunny.y = on[1]
        bunny.z = on[2]
        bunny.face = tortoise!.yaw
      }
    }
    // A bird that has picked the tortoise for a perch lands wherever the tortoise has got to by then, and goes along with it.
    if (!seat || seat.kind !== 'bird') return
    if (!tortoise || seat.hidden) return void (this.seat = undefined)
    const at = [tortoise.x, tortoise.y + 0.81 * (1 - tortoise.nap * 0.3), tortoise.z]
    if (!this.seated) seat.to = at
    else if (seat.t < 1) this.seat = undefined // called away: to a fire, to an apple
    else Object.assign(seat, { x: at[0], y: at[1], z: at[2], face: tortoise.yaw })
  }

  /** Grass and flowers lean away from the cursor as it passes, and stand up again behind it. */
  private sway(dt: number) {
    const { leaning, solid } = this
    for (const lean of leaning.values()) lean[2] = lean[3] = 0
    if (this.aimed && !this.touch) {
      const here = tileAt(this.at.x, this.at.z)
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const u = step(here, di, dj)
          if (u < 0) continue
          for (const [x, z, , ...cubes] of this.spots[u] ?? []) {
            const [ax, az] = [tx(u) + x - this.at.x, tz(u) + z - this.at.z]
            const far = Math.hypot(ax, az)
            if (far > 1.5 || far < 0.01) continue
            const push = (0.6 * (1 - far / 1.5) ** 2) / far
            for (const cube of cubes) {
              if (!this.soft.has(cube)) continue
              const lean = leaning.get(cube) ?? [0, 0, 0, 0, this.h[u]]
              lean[2] = ax * push
              lean[3] = az * push
              leaning.set(cube, lean)
            }
          }
        }
    }
    const ease = Math.min(1, dt * 9)
    for (const [cube, lean] of leaning) {
      lean[0] += (lean[2] - lean[0]) * ease
      lean[1] += (lean[3] - lean[1]) * ease
      const still = !lean[2] && !lean[3] && Math.abs(lean[0]) + Math.abs(lean[1]) < 0.004
      solid.lean(cube, still ? 0 : lean[0], still ? 0 : lean[1], lean[4])
      if (still) leaning.delete(cube)
    }
  }

  // --- input ------------------------------------------------------------------------------

  private aim(x: number, y: number) {
    this.ndc.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
  }
  /** The point of the plain under the cursor. */
  private ground(out: Vector3) {
    if (!this.camera) return null
    this.raycaster.setFromCamera(this.ndc, this.camera)
    return this.raycaster.ray.intersectPlane(FLOOR, out)
  }
  private onMove = (e: PointerEvent) => {
    const { press } = this
    const finger = this.fingers.get(e.pointerId)
    if (finger && this.fingers.size === 2) {
      // Two fingers: a pinch zooms about the point between them, a twist turns the world.
      const other = [...this.fingers.values()].find((f) => f !== finger)!
      this.release()
      this.hands()
      const apart = Math.hypot(finger[0] - other[0], finger[1] - other[1])
      const angle = Math.atan2(finger[1] - other[1], finger[0] - other[0])
      finger.splice(0, 2, e.clientX, e.clientY)
      this.aim((finger[0] + other[0]) / 2, (finger[1] + other[1]) / 2)
      this.zoomTo((this.zoom * Math.hypot(finger[0] - other[0], finger[1] - other[1])) / Math.max(apart, 1))
      const turn = Math.atan2(finger[1] - other[1], finger[0] - other[0]) - angle
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn))
      if (Math.abs(turn) > 0.02) this.notes.turned = true
      if (Math.abs(turn) > 0.02) this.learn('t')
      this.here()
      return
    }
    this.aim(e.clientX, e.clientY)
    this.outside = e.target !== this.canvas // the buttons and the cards are not the world
    this.here()
    if (!press) return
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
      press.moved = true
      this.release()
      this.hands()
    }
    if (press.moved && press.turn && !this.away) {
      this.yaw -= (e.clientX - press.last) * 0.006
      this.notes.turned = true
    }
    press.last = e.clientX
  }
  private onDown = (e: PointerEvent) => {
    this.aim(e.clientX, e.clientY) // a tap on a touch screen arrives without any move before it
    this.outside = e.target !== this.canvas
    this.here()
    if ((e.button !== 0 && e.button !== 2) || this.outside) return
    this.release(true) // a click is a knock, not a move: whatever the camera is going along with, it goes on with
    this.fingers.set(e.pointerId, [e.clientX, e.clientY])
    // The left button or one finger takes hold of the ground and moves it; the right button, or shift, turns the world.
    const turn = e.button === 2 || e.shiftKey
    this.press = { x: e.clientX, y: e.clientY, last: e.clientX, moved: this.fingers.size > 1, turn, grab: turn || this.fingers.size > 1 ? null : this.ground(new Vector3()) }
  }
  private onUp = (e: PointerEvent) => {
    const { press } = this
    this.fingers.delete(e.pointerId)
    this.press = undefined
    if (press && !press.moved && e.type === 'pointerup' && e.button === 0) this.click()
  }
  /**
   * A touch of the controls ends the slow turn round the finished world, and whatever the camera was going to or along with.
   * @param click only a press, so far: the camera goes on where it was going (a knock should not cut short the move to see what the last one did)
   */
  private release(click = false) {
    this.orbit = 0
    if (!click) this.going = this.following = undefined
    if (!this.show?.free) return
    // And the view is the player's from where it stands now, not from where they had left it.
    this.pan.set(this.view[0], 0, this.view[1])
    this.zoom = this.view[2]
    this.show = undefined
    this.blend = this.widen = 0
  }
  /**
   * The player moves the view. Whatever the camera was doing by itself to keep the action in the picture ends there: the view
   * is the player's from where it stands, and stays theirs until things have settled. A knock is not a move, and does not end it.
   */
  private hands() {
    const [x, z] = [this.centre.x + this.pan.x, this.centre.z + this.pan.z]
    this.pan.x += (this.wide.x - x) * this.widen
    this.pan.z += (this.wide.z - z) * this.widen
    this.zoom += (this.wide.zoom - this.zoom) * this.widen
    this.widen = 0
    this.mine = true
  }
  /** Whether the camera is off looking at something: until it is back, the controls that move the view wait. */
  private get away() {
    return !!this.show && this.time < this.show.until && !this.show.free
  }
  private onWheel = (e: WheelEvent) => {
    if (e.target !== this.canvas) return // the map scrolls by itself
    e.preventDefault()
    this.here()
    if (this.away) return
    this.release()
    this.hands()
    this.zoomTo(this.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)))
  }
  private onMenu = (e: Event) => e.preventDefault()
  private onKey = (e: KeyboardEvent) => {
    // The space bar is for the line at the bottom: read, next. While the ending rolls, it cuts that short. (Unless a
    // button has it: then it is that button's.)
    if (e.key === ' ') {
      if (e.type !== 'keydown' || e.repeat || (e.target as Element | null)?.closest?.('button')) return
      if (this.hush) this.stop()
      else this.next()
      return
    }
    if (e.type === 'keydown') this.release()
    if (e.type === 'keydown') this.hands()
    if (e.type === 'keydown') this.here()
    // A key pressed along with ⌘ or Ctrl is the browser's (⌘+ makes the page larger, ⌘S saves it), and a Mac never
    // says when such a key comes up again: it does not count as held.
    if (e.type === 'keydown' && !e.metaKey && !e.ctrlKey && !e.altKey) this.keys.add(e.key.toLowerCase())
    else this.keys.delete(e.key.toLowerCase())
  }
  /** The window has lost the keyboard: whatever key was down is not heard coming up, so none is held any more. */
  private onBlur = () => this.keys.clear()
  /**
   * Zooming in goes towards whatever is under the cursor; zooming all the way out drifts home to the middle.
   * @param aimed false to zoom in on the middle of the view instead: for the keys
   */
  private zoomTo(zoom: number, aimed = true) {
    this.learn('z')
    // No nearer than a fixed distance, whatever the shape of the window. (How many times nearer than the whole world
    // that is depends on the window: a narrow one sees the whole world from further off.)
    zoom = Math.min(Math.max(zoom, 0.7), this.far ? Math.max(1.2, this.far / NEAREST) : (3.5 * this.span) / 9.45)
    if (zoom > this.zoom) {
      if (aimed && this.ground(_p)) this.pan.lerp(_p.sub(this.centre).setY(0), 1 - this.zoom / zoom).clampLength(0, this.span)
    } else if (zoom < this.zoom) this.pan.multiplyScalar((zoom - 0.7) / (this.zoom - 0.7))
    this.zoom = zoom
  }

  /** What is under the cursor: a thing (0 and up), an animal (PET and up), a tile (-2 and down), or nothing (-1). */
  private pick() {
    this.aimed = false
    if (!this.camera || this.outside) return -1
    this.raycaster.setFromCamera(this.ndc, this.camera)
    // A falling star is slight and quick: aiming close by it is aiming at it.
    const star = this.shooting
    if (star && !star.hidden && this.raycaster.ray.distanceSqToPoint(this.at.set(star.x, star.y, star.z)) < 0.8) return ((this.aimed = true), PET + this.critters.list.indexOf(star))
    // The nearest thing that is somebody's: the frog's cloud and the bees belong to nobody and let a click through.
    const owner = (h: { object: unknown; instanceId?: number }) => (h.object === this.critters.mesh ? 0 : (h.object === this.solid.mesh ? this.solid : this.wet).owner[h.instanceId!])
    const hit = this.raycaster.intersectObjects([this.solid.mesh, this.wet.mesh, this.critters.mesh]).find((h) => owner(h) !== -1)
    this.aimed = !!hit
    if (!hit) return -1
    this.at.copy(hit.point)
    if (hit.object !== this.critters.mesh) return owner(hit)
    const critter = this.critters.of(hit.instanceId!)
    return critter.thing ?? PET + this.critters.list.indexOf(critter)
  }

  /** The player has had enough of the ending. */
  private stop() {
    this.cut = true
    this.hush?.()
  }
  private click() {
    if (this.hush) return this.stop() // the ending is rolling: a click anywhere on the picture ends it, and does nothing else
    this.jump = 0 // whatever this click brings about is said at once
    const id = this.pick()
    const now = performance.now()
    this.clicks = [...this.clicks.filter((at) => now - at < 3000), now]
    if (this.clicks.length > 11) this.aside('hammer', NOTICED.hammer)
    if (id >= PET) {
      const c = this.critters.list[id - PET]
      // A dozen pats of each are kept for next time, enough for "most patted" to come back right: every one, from a child
      // who pats all afternoon, made the save grow without end and the page freeze for seconds when it was opened.
      const who = c.key ?? c.friend ?? c.kind
      // (Not a click on the sails of the windmill: that is a click on a toy, which stops and starts it, and a toy is
      // not kept. Kept, a mill stopped and started seven times came back stopped: only the first twelve were counted.)
      if (c.kind !== 'sails' && this.log.filter(([, kind, key]) => kind === 'p' && key === who).length < 12) this.record('p', who)
      this.pet(c)
    } else if (id >= 0) {
      // Kept for next time only once it has broken, or given what it had (a secret, a friend, a wish): not every knock on
      // the way there. A thing part of the way to breaking starts over next time, and nobody minds.
      const target = this.target(id)
      const had = target.hits
      if (this.strike(id) && (had ? !target.hits : !(target.tap && target.wanting?.()))) this.record('k', this.things[id].key!)
      if (this.knocks >= 100) this.aside('hundred', NOTICED.hundred)
    } else if (id <= -2) {
      // Bare ground or water: a little bounce, a little splash.
      const tile = -2 - id
      this.solid.poke(this.cap[tile], 3)
      if (this.lid[tile] >= 0) this.solid.poke(this.lid[tile], 3)
      if (this.filled[tile] && !this.hot[tile] && this.lid[tile] < 0) this.skip(tile)
      else if (++this.notes.ground === 25) this.aside('ground', NOTICED.ground)
    }
  }
  /** A click on an animal: a pat, unless it has something better to do with a click. */
  private pet(c: Critter) {
    this.as([c.friend ?? c.kind, -1, ''], () => (c.onPat ? c.onPat() : this.pat(c)))
  }

  /** Bits of a cube fly off. */
  rubble(cube: number, tile: number, n: number) {
    this.solid.mesh.getColorAt(cube, _c)
    const color = _c.getHex()
    for (let k = 0; k < n; k++)
      this.bits.spawn(tx(tile) + any(), this.solid.top(cube), tz(tile) + any(), any() * 8, 5 + Math.random() * 5, any() * 8, 0.16 + Math.random() * 0.16, color, 1.6, this.h[tile], 0.35)
  }
  /** A thing falls to pieces. */
  burst(t: number) {
    const thing = this.things[t]
    // A thing of many cubes (thorns, a dam) throws up a few pieces, not a cloud: about ten bits of rubble in all.
    const every = Math.ceil(thing.cubes.length / 6)
    thing.cubes.forEach((cube, k) => {
      if (k % every === 0) this.rubble(cube, thing.tile, 2)
      this.solid.hide(cube)
    })
    thing.cubes = []
    thing.spent = true
  }
  /** One more thing found. */
  score(tile: number) {
    const s = this.isle[tile]
    this.breath()
    this.found++
    this.lastFind = this.time
    // The last thing on an isle: whatever part of it nothing reached wakes as well, so that no patch is left bare.
    if (++this.foundOn[s] === this.quota[s]) for (const u of this.tiles[s]) if (this.wakeAt[u] === Infinity) this.wakeAt[u] = this.time + 2.5 + rnd(u) * 2
  }

  /**
   * One knock on a thing.
   * @returns whether it did anything
   */
  /** What a knock on a thing lands on: the thing, or whatever guards it while that is still unbroken (thorns round a tree). */
  private target(id: number) {
    const { guard } = this.things[id]
    return guard !== undefined && this.things[guard].hits ? this.things[guard] : this.things[id]
  }
  strike(id: number): boolean {
    let thing = this.things[id]
    if (thing.guard !== undefined && this.things[thing.guard].hits) thing = this.things[(id = thing.guard)]
    // What this brings about is said about the thing: whoever is shut in it or asleep on it, in plain view, or else
    // the first word or two of its label. Where it stands and what colour it is go along.
    const held = this.critters.list.find((c) => c.thing === id && !c.hidden)
    const about = held ? (held.friend ?? held.kind) : (thing.tip?.split(/[,.]/)[0].replace(/^An? /, '') ?? '')
    // And what it looks like, for a picture of it in the log: its boxes, from where it stands.
    const boxes = thing.cubes
      .filter((cube) => this.solid.on(cube))
      .map((cube) => {
        const [x, y, z, wide, high, deep] = this.solid.at(cube)
        this.solid.mesh.getColorAt(cube, _c)
        return [x - tx(thing.tile), y - this.h[thing.tile], z - tz(thing.tile), wide, high, deep, _c.getHex()]
      })
    return this.as([about, thing.tile, this.hue(thing), boxes], () => this.knock(thing, id))
  }
  private knock(thing: Thing, id: number): boolean {
    for (const cube of thing.cubes) this.solid.poke(cube, thing.hits || thing.tap ? 9 : 5) // all that counts bounces alike
    // Whoever is near looks round at it, and a bird that was sitting in it is off.
    this.notice([tx(thing.tile), this.h[thing.tile] + 0.6, tz(thing.tile)], 1, 3.6)
    for (const c of this.critters.list) if (c.roost && c.roost === thing.perch && c.t >= 1 && c.next && !this.fast) c.rest = 0
    const shout = (text: string) => this.word(text, tx(thing.tile), Math.max(this.h[thing.tile] + 0.8, ...thing.cubes.filter((cube) => this.solid.on(cube)).map((cube) => this.solid.top(cube))) + 0.2, tz(thing.tile))
    if (!thing.hits) {
      // Somebody's wish that this can grant comes before any use of its own.
      if (this.onKnock.some((heard) => heard(thing))) {
        shout('rustle')
        return true
      }
      // How often this one thing has been knocked on gets noticed: a thing with something to say about being fussed
      // over says it at the sixth knock, and one with nothing to give gets a word at the fifth, the tenth and the twentieth.
      const times = this.fast ? 0 : (this.fussed.get(thing) ?? 0) + 1
      this.fussed.set(thing, times)
      if (times === 6 && thing.fuss) this.after(5, () => this.aside(`fuss:${thing.key}`, thing.fuss!))
      if (thing.tap) {
        this.knocks++
        shout(thing.sound ?? 'tap')
        this.pending = { thing, stands: () => true } // see `say`
        thing.tap()
        this.pending = undefined
        return true
      }
      if (thing.play) {
        // A toy: it does something, and that is all. Nothing to find, nothing to count, nothing to remember.
        shout(thing.sound ?? '')
        this.pending = { thing, stands: () => true } // see `say`
        thing.play()
        this.pending = undefined
        return false
      }
      note(0.1 + Math.random() * 0.2, 0.05)
      if (times) this.notes.idle++
      if (times === 5) this.aside('nothing5', NOTICED.nothing5)
      else if (times === 10) this.aside('nothing10', NOTICED.nothing10)
      else if (times === 20) this.aside('nothing20', NOTICED.nothing20)
      return false
    }
    this.knocks++
    thing.hits--
    thump()
    const sound = thing.sound ?? 'knock'
    if (thing.hits > 0) {
      shout(sound)
      if (thing.cubes.length) this.rubble(thing.cubes[0], thing.tile, 5)
      this.dent(thing, id)
      this.pending = { thing, stands: () => !!thing.hits } // and once it has broken, what the knocks before said is old news: see `say`
      thing.onHit?.(thing.hits)
      this.pending = undefined
      return true
    }
    shout(`${sound.toUpperCase()}!`)
    thing.hits = thing.tip = undefined // whatever its label said is no longer so
    for (const cube of thing.dents ?? []) this.solid.hide(cube)
    this.score(thing.tile)
    if (!thing.keep) this.burst(id)
    thing.onBreak?.()
    this.closer(thing.tile)
    return true
  }

  /** A knock that does not break a thing still leaves its mark, and the mark stays: that is how it shows there is more to come. */
  private dent(thing: Thing, t: number) {
    const n = (thing.dented = (thing.dented ?? 0) + 1) - 1
    const { solid } = this
    if (thing.marks) {
      ;(thing.marks[n] ?? []).forEach((cube, k) => {
        if (!solid.on(cube)) solid.show(cube)
        else {
          if (k < 3) this.rubble(cube, thing.tile, 3) // (only the first few throw anything: a long mark is not a cloud)
          solid.hide(cube)
        }
      })
      return
    }
    const dents = (thing.dents ??= [])
    const { tile } = thing
    if (thing.sleeper) {
      // Somebody asleep stirs: a small "!" stands over it until the next knock.
      if (!n) dents.push(this.put(t, 0.3, 1.04, 0, 0.08, 0.24, 0.08, 0xffd45c), this.put(t, 0.3, 0.84, 0, 0.08, 0.08, 0.08, 0xffd45c))
      return
    }
    // Anything else cracks: one crack down the face of it that looks south, one across its top, and another pair with every knock.
    const boxes = thing.cubes.filter((cube) => solid.on(cube)).map((cube) => [cube, ...solid.at(cube)])
    if (!boxes.length) return
    const pick = (area: (b: number[]) => number, far: (b: number[]) => number) => {
      const most = Math.max(...boxes.map(area))
      return boxes.filter((b) => area(b) >= most * 0.3).reduce((a, b) => (far(b) > far(a) ? b : a))
    }
    const side = n % 2 ? 1 : -1
    const dark = (cube: number) => {
      solid.mesh.getColorAt(cube, _c)
      return _c.multiplyScalar(0.6).getHex()
    }
    const crack = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) => dents.push(this.put(t, x - tx(tile), y - this.h[tile], z - tz(tile), sx, sy, sz, color))
    const [fc, fx, fy, fz, fw, fh, fd] = pick((b) => b[4] * b[5], (b) => b[3] + b[6] / 2)
    const wide = Math.min(0.08, fw * 0.16)
    crack(fx + side * 0.2 * fw, fy + side * 0.08 * fh, fz + fd / 2 + 0.02, wide, fh * 0.6, 0.04, dark(fc))
    crack(fx + side * 0.2 * fw + wide, fy + side * 0.08 * fh - fh * 0.16, fz + fd / 2 + 0.02, wide, fh * 0.26, 0.04, dark(fc))
    const [tc, ux, uy, uz, uw, uh, ud] = pick((b) => b[4] * b[6], (b) => b[2] + b[5] / 2)
    crack(ux - side * 0.16 * uw, uy + uh / 2 + 0.02, uz + side * 0.06 * ud, Math.min(0.08, uw * 0.16), 0.04, ud * 0.55, dark(tc))
  }

  // --- every frame ------------------------------------------------------------------------

  /** One step of the game itself, with nothing of how it is shown: timers, water, waking ground, animals. */
  private advance(dt: number) {
    const time = (this.time += dt)
    const { bits, solid, drift } = this
    // The next line comes up once the one before it has had its time, and a breath after that. Never sooner. And not
    // while something just found has the picture to itself (`breath`).
    this.jump = -1
    if (this.lines.length && time >= this.until + 1 && !this.watching) {
      const line = this.due()
      if (line) this.voice(line)
    }
    for (let k = this.todo.length - 1; k >= 0; k--) if (this.todo[k].at <= time) this.todo.splice(k, 1)[0].run()
    if (time - this.tick > 0.2) {
      this.tick = time
      this.flow()
    }
    for (let t = 0; t < W * D; t++) if (!this.alive[t] && this.wakeAt[t] <= time) this.wake(t)
    for (const tick of this.ticks) tick(dt, time)
    // Night and day. At night whoever belongs to the day stays where it is, curls up and sleeps; by day it is the owls' turn.
    for (const c of this.critters.list) {
      const tired = !c.hidden && c.thing === undefined && c.t >= 1 && (this.night ? DAYTIME.includes(c.kind) : c.kind === 'owl')
      // Bedtime starts with a yawn, each in its own time; getting up, with a stretch.
      if (tired) {
        c.rest = Math.max(c.rest, 0.6)
        if (!this.abed.has(c) && Math.random() < dt * 2.5) {
          this.abed.add(c)
          this.critters.perform(c, 'yawn')
        }
      } else if (this.abed.delete(c) && !c.hidden && c.t >= 1) this.after(1.2 + Math.random() * 0.8, () => this.critters.perform(c, 'stretch'))
      // (The fox keeps her own hours: asleep in her nest until somebody wakes her, and after that on the nights she turns in.)
      const sleeps = c === this.fox ? c.act !== 'yawn' && (c.thing !== undefined || this.den.abed) : tired && this.abed.has(c) && c.act !== 'yawn'
      c.nap += ((sleeps ? 1 : 0) - c.nap) * Math.min(1, dt * 2.5)
      if (c.nap > 0.7 && Math.random() < dt * 0.3) bits.spawn(c.x + 0.12, c.y + 0.45 * c.grow, c.z, 0.12, 0.4, 0, 0.09, 0xffffff, 1.5, NEVER, 0, -0.3)
    }

    // Rain where it rains, water and lava off every edge and down every step.
    for (let k = this.showers.length - 1; k >= 0; k--) {
      const [x, z, until] = this.showers[k]
      if (time > until) {
        this.showers.splice(k, 1)
        this.soak(x, z, 4.5)
      }
      else {
        this.stir(x, z)
        for (let n = 0; n < 3; n++) {
          const a = Math.random() * 6.3
          const r = Math.random() * 3
          bits.spawn(x + Math.cos(a) * r, 7.2, z + Math.sin(a) * r, 0, -6, 0, 0.1, 0x9fd6ff, 1.2, GROUND + 0.4, 0)
        }
      }
    }
    for (const [x, top, z, di, dj, foot, beyond, hot] of this.falls) {
      // Nothing falls where land has come up beyond the edge. And a fall nobody can see is not drawn: there are only so
      // many loose cubes to go round, and from close to, where a fall is most of the picture, it gets more of them.
      if (beyond >= 0 && this.exists[beyond]) continue
      if (hot && this.memo.set) continue // lava that has set like glass, for the while that it has (see the volcano), does not fall
      if (this.camera && (Math.abs(_p.set(x, (top + foot) / 2, z).project(this.camera).x) > 1.2 || Math.abs(_p.y) > 1.5)) continue
      for (let n = 0; n < 2; n++)
        if (Math.random() < dt * (5 + 6 * this.near)) {
          const out = 0.3 + Math.random() * 0.5
          bits.spawn(x + any() * 0.9 * Math.abs(dj), top - 0.1, z + any() * 0.9 * Math.abs(di), di * out, 0, dj * out, 0.1 + Math.random() * 0.07, hot ? LAVA : 0x9fd6ff, 1.6, foot, 0)
        }
      // Where it lands, mist: small, and low. (Steam, where it is lava.)
      if (Math.random() < dt * 4) bits.spawn(x + any() * 0.8 * Math.abs(dj) + di * 0.12, foot + 0.06, z + any() * 0.8 * Math.abs(di) + dj * 0.12, any() * 0.3, 0.25, any() * 0.3, 0.12, 0xffffff, 0.9, NEVER, 0, -0.15)
    }
    // The frog's cloud on its way.
    if (drift) {
      const far = Math.hypot(drift.to[0] - drift.x, drift.to[1] - drift.z)
      if (far > 0.1) {
        drift.x += ((drift.to[0] - drift.x) / far) * Math.min(far, dt * 5)
        drift.z += ((drift.to[1] - drift.z) / far) * Math.min(far, dt * 5)
        this.stir(drift.x, drift.z, 0.5)
      } else if (drift.then) {
        const { then } = drift
        drift.then = undefined
        then()
      }
      drift.cubes.forEach((cube, k) => solid.place(cube, drift.x + CLOUD[k][0], 7.6 + CLOUD[k][1] + Math.sin(time + k) * 0.06, drift.z + CLOUD[k][2]))
    }
    // Whoever is asleep breathes out a little cloud now and then.
    for (const thing of this.things)
      if (thing.sleeper && thing.hits && this.open[this.isle[thing.tile]] && Math.random() < dt * 0.8) bits.spawn(tx(thing.tile) + 0.2, this.h[thing.tile] + 0.7, tz(thing.tile), 0.2, 0.5, 0, 0.1, 0xffffff, 1.5, NEVER, 0, -0.3)
    // Bees do their rounds, unhurried.
    const [hx, hy, hz, since] = this.hive
    this.bees.forEach((bee, k) => {
      const a = time * (0.2 + k * 0.025) + k * 2.4
      const round = [Math.cos(a) * (2 + k * 0.6) + Math.sin(a * 2.3) * 0.6, GROUND + 1.1 + Math.sin(time * 1.8 + k) * 0.2 + (k % 3) * 0.4, Math.sin(a * 0.9) * (2 + k * 0.55)]
      // Out of the crate one after another, round and round above it in a widening spiral, and only then away.
      const out = Math.min(1, Math.max(0, (time - since - k * 0.3) / 4.5))
      const up = Math.min(1, out * 3)
      const swirl = [hx + Math.cos(time * 5 + k * 0.7) * 0.6 * up, hy + up * 1.5, hz + Math.sin(time * 5 + k * 0.7) * 0.6 * up]
      const away = Math.max(0, out * 1.5 - 0.5) ** 2 * (3 - 2 * Math.max(0, out * 1.5 - 0.5))
      solid.place(bee, swirl[0] + (round[0] - swirl[0]) * away, swirl[1] + (round[1] - swirl[1]) * away, swirl[2] + (round[2] - swirl[2]) * away)
    })

    // Stuck for a while? Nothing is said: the button for a tip shows a dot, for whoever would like one.
    this.stuck = time - this.lastFind > 60 && this.things.some((thing) => (thing.hits || thing.todo) && thing.clue && this.open[this.isle[thing.tile]])

    // And until the first thing has been found, the one to start with stirs every few seconds: twice, as if somebody
    // knocked on it from inside. Whoever has not clicked on anything yet is shown where; whoever has found one thing
    // knows how it goes. (Which thing that is, the isle says: the boulder on the spring, with the first river under it.)
    if (!this.found && !this.fast && time >= this.beckon) {
      this.beckon = time + 4
      const first = this.things.find((thing) => thing.start)
      const jolt = () => {
        if (first?.hits && !this.found) for (const cube of first.cubes) solid.poke(cube, 7) // a fifth bigger for a moment: a knock is a quarter
      }
      jolt()
      this.after(0.25, jolt)
    }

    // The end: everything found. Whatever the water missed wakes too, and blossom drifts down.
    if (!this.done && this.found === this.quota.reduce((a, b) => a + b)) {
      this.done = true
      for (let t = 0; t < W * D; t++) if (this.exists[t] && this.wakeAt[t] === Infinity) this.wakeAt[t] = time + 2 + rnd(t) * 2
    }
    const won = this.preview || (this.done && this.lifeCount === this.total)
    if (won && !this.over) {
      // Once: the camera pulls back to take it all in and drifts round it, and everybody jumps for joy.
      this.over = true
      this.petals = this.fast ? 0 : time + 20
      this.show = { x: this.centre.x, z: this.centre.z, zoom: 1, until: time + 14, free: true }
      this.orbit = time + 14
      for (const critter of this.critters.list) critter.pet = 1
      for (let k = 0; k < 5; k++) this.after(k * 0.16, () => note(0.3 + k * 0.17, 0.14))
      // The balloon comes at once, and the ending begins with it, as the island starts to turn: whatever was still being
      // waited for goes into the log unsaid (see `epilogue`), and the ending says hello from it first, and then the news
      // that the whole world is awake. A game that is only being put back as it was has had its ending.
      this.after(0.4, () => this.balloon())
      this.notes.took ||= this.notes.played
      if (this.fast) this.ended = true
    }
    if (this.show?.free) this.going = this.following = undefined // the ending keeps the camera back: nothing sets it going in
    if (time < this.orbit) this.yaw += dt * 0.09
    // Blossom comes down over all of it when the world is first won: a shower of twenty seconds that thins out to
    // nothing, once. It used to fall for ever after, on every later visit too, which made the finished world the one
    // that never held still; a game put back as it was has had its shower.
    if (won && time < this.petals) {
      if (Math.random() < dt * (this.petals - time)) bits.spawn(this.centre.x + any() * 2 * this.span, 10, this.centre.z + any() * 2 * this.span, any(), -1, any(), 0.15, BLOSSOM[Math.floor(Math.random() * 3)], 6, GROUND, 0, 1.5)
    }

    // An isle that is whole (all of it awake, every thing on it found, its secrets and its snail) puts up a flag.
    if (time - this.flagged > 1) {
      this.flagged = time
      ISLES.forEach((_, s) => !this.flags[s] && this.open[s] && this.awake[s] === this.tiles[s].length && this.foundOn[s] === this.quota[s] && this.hid[s][0] === this.hid[s][1] && this.snailOn[s] !== false && this.flag(s))
    }
    this.company(dt)
    this.critters.update(dt, time)
    this.watched = this.watched.filter(([c, until]) => time < until && !c.hidden)
    for (const [c] of this.watched) this.stir(c.x, c.z, 0.5)
  }

  update(dt: number, camera: PerspectiveCamera, width: number, height: number) {
    // The world does not begin to put itself together until the picture can be drawn at a pace: three frames in a
    // row with no stall between them (or six seconds, on a machine that never gets there). The first frames of a
    // visit are when the graphics card is told how to draw everything, and on a slow tablet that takes seconds, in
    // one or two long stalls: the rise of the first isle was spent in them, and what was left came up all at once.
    if (this.warming) {
      const now = performance.now()
      this.calm = now - this.drawn < 120 ? this.calm + 1 : 0
      this.drawn = now
      if (this.calm >= 3 || now - this.born > 6000) this.warming = false
      else dt = 0
    }
    const { bits, solid, key, sky } = this

    // Moving the view: the ground follows the hand that holds it, and the arrow keys (or WASD) slide it.
    // Done here, before the camera moves, so that the cursor is read against the view it was drawn in.
    const { away, going } = this
    // Going along with something that is gone by now, or whose time is up: the view stays where that has left it.
    const spot = going?.at && (this.time < going.until! ? going.at() : undefined)
    if (going?.at && !spot) this.going = undefined
    else if (going) {
      // Being taken somewhere, to stay: to a thing the tip points out, or along with a friend (or whatever else is on
      // the move) wherever it goes.
      if (this.following?.hidden) this.following = undefined
      if (this.following) Object.assign(going, { x: this.following.x, z: this.following.z })
      if (spot) Object.assign(going, { x: spot[0], z: spot[1] })
      if (going !== this.wentOff[0]) this.wentOff = [going, this.time]
      // What it goes along with is seldom all that happens: the water it let out spreads, somebody comes to see. The view
      // stays far enough off to take that in too, as the one that widens by itself does (see `framed`).
      let aim = going.zoom
      const frame = spot && this.far && this.action.length ? framed(this.action, spot, this.yaw, this.far / aim, Math.tan((camera.fov / 2) * (Math.PI / 180)), width / height, this.pitch, Math.max(0, this.lifting)) : undefined
      if (frame) [going.x, going.z, aim] = [frame[0], frame[1], this.far / frame[2]]
      // It sets off gently, picking up over the first moments, and slows as it gets there: every move the camera makes
      // by itself starts like this, so that none of them lurches off at full speed.
      const start = Math.min(1, (this.time - this.wentOff[1]) / 0.8)
      const ease = (1 - Math.exp(-dt * 4)) * start * start * (3 - 2 * start)
      // A move that brings the view in for a look goes a touch too far and then steps back by as much: the step back
      // is how one can tell that it has arrived. (Not when it goes along with something: that does not arrive.)
      going.past ??= !going.at && !this.following && going.zoom > this.zoom * 1.08 ? STEP : 1
      // (No further out than the view is ever allowed to go: otherwise it would never arrive, and never let go.)
      _p.set(going.x - this.centre.x, 0, going.z - this.centre.z).clampLength(0, this.span)
      this.pan.x += (_p.x - this.pan.x) * ease
      this.pan.z += (_p.z - this.pan.z) * ease
      this.zoom += (aim * going.past - this.zoom) * ease
      const there = !this.following && !going.at && Math.hypot(_p.x - this.pan.x, _p.z - this.pan.z) < 0.02 && Math.abs(this.zoom / (going.zoom * going.past) - 1) < 0.005
      if (there && going.past > 1) going.past = 1
      else if (there) this.going = undefined
    }
    this.pointing?.()
    if (!away && this.press?.moved && this.press.grab && this.ground(_p)) {
      this.pan.add(_p.subVectors(this.press.grab, _p).setY(0))
      this.learn('m')
    }
    const held = (a: string, b: string) => (!away && (this.keys.has(a) || this.keys.has(b)) ? 1 : 0)
    const right = held('arrowright', 'd') - held('arrowleft', 'a')
    const ahead = held('arrowup', 'w') - held('arrowdown', 's')
    if (right || ahead) this.learn('m')
    const pace = (dt * this.span * 2.2) / this.zoom // a little over a screen every second, at any zoom
    this.pan.x += (Math.cos(this.yaw) * right - Math.sin(this.yaw) * ahead) * pace
    this.pan.z += (-Math.sin(this.yaw) * right - Math.cos(this.yaw) * ahead) * pace
    const spin = held('e', 'e') - held('q', 'q')
    this.yaw += spin * dt * 2.2
    if (spin) this.notes.turned = true
    if (this.notes.turned) this.learn('t')
    // And + and − zoom, about the middle of the view: where the cursor happens to lie has no say in what a key does.
    const closer = held('+', '=') - held('-', '_')
    if (closer) this.zoomTo(this.zoom * Math.exp(closer * dt * 1.1), false)
    this.pan.clampLength(0, this.span)
    this.camera = camera

    this.advance(dt)
    const time = this.time
    const won = this.over
    // What has been noticed is written down every few seconds, with the time: coming back can then be told from never having left.
    this.notes.played += dt
    if ((this.unsaved += dt) > 5) {
      this.unsaved = 0
      this.notes.seen = Date.now()
      try {
        localStorage.setItem(`${this.store}/notes`, JSON.stringify(this.notes))
      } catch {
        // no storage: it is noticed for this visit only
      }
    }
    if (!this.notes.turned && this.notes.played > 300 && this.open.filter(Boolean).length > 2) this.aside('unturned', `${NOTICED.unturned} ${this.touch ? 'Two fingers, and a twist.' : 'Right-drag turns it.'}`)
    this.nightFor = this.night ? this.nightFor + dt : 0
    if (this.nightFor > 180) this.aside('night', NOTICED.night)
    solid.update(dt)
    this.wet.update(dt)
    bits.update(dt)

    // The mood follows the land: dusty at first, fresh at the end. And the lantern can turn the day into night.
    const life = this.lifeCount / this.total
    // Day turns to night slowly enough to watch, and on the way through there is a while of golden light: the sun low
    // and warm, the shadows long. The sky light is a little lilac, so that shade reads soft rather than dark.
    // It runs on a plain clock, eased at both ends: four seconds, the gold at its fullest at two, and the same going
    // back to day. (Easing by a share of what is left got half way in a second, shadows swinging, and then crawled.)
    this.turned = Math.min(1, Math.max(0, this.turned + (this.night ? dt : -dt) / 4))
    const dusk = (this.dusk = this.turned * this.turned * (3 - 2 * this.turned))
    const gold = (this.gold = 4 * dusk * (1 - dusk))
    // The sky takes some of the gold too: half way from cream to indigo is otherwise a grey mauve, just when the light is at its warmest.
    // (The day itself rests a little way into that gold: the sun a shade warmer and a touch less strong than white
    // noon, and the paper a shade warmer to go with it. Only where the day ends up: the night, and the way there, are as they were.)
    this.bg.set(0xecdbbd).lerp(_c.set(0xe0efd8), life).lerp(_c.set(0x3b416e), dusk).lerp(_c.set(0xf6b98a), gold * 0.6)
    key.color.set(0xffdebc).lerp(_c.set(0xcfd6ff), dusk).lerp(_c.set(0xffc58f), gold)
    // On the night's navy, plum shade came out as bright blotches of magenta: there it is a darker blue than the sea, and lighter on it.
    this.shadow.color.set(0x6d4a7a).lerp(_c.set(0x141a3c), dusk)
    this.shadow.opacity = 0.25 - 0.07 * dusk
    key.intensity = 2.6 - 0.9 * dusk + 0.9 * gold // more of it while it is low: a low sun gives the ground less, and the ground would be darker at dusk than at night
    sky.color.set(0xdcd6ff).lerp(_c.set(0xa9b1de), dusk).lerp(_c.set(0xe8dcff), gold)
    sky.groundColor.set(0xffd9c4).lerp(_c.set(0x5d6494), dusk)
    sky.intensity = 1.45 - 0.4 * dusk
    const style = document.documentElement.style
    const paper = `#${toned(this.bg).getHexString()}`
    if (paper !== this.paper) {
      style.setProperty('--bg', (this.paper = paper))
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', paper) // what a browser tints its own bars with
    }
    const ink = dusk > 0.5 ? '#f4efff' : ''
    if (ink !== this.ink) {
      style.setProperty('--ink', (this.ink = ink) || '#3f3b4e')
      style.setProperty('--key', ink ? '74%' : '40%') // how light the words that name a thing are written: see the page
      document.documentElement.toggleAttribute('data-night', !!ink) // the paper of the cards and sheets goes dark with it
    }
    // Fireflies come out with the dark, and give a little light: as many of those in view as there are lamps for.
    for (let n = 0; n < 4; n++) {
      const u = Math.floor(Math.random() * W * D)
      if (dusk <= 0.5 || !this.exists[u] || Math.random() >= dt * 22) continue
      const [x, y, z] = [tx(u) + any(), this.h[u] + 0.3 + Math.random() * 1.4, tz(u) + any()]
      const drift = [any() * 0.4, any() * 0.25, any() * 0.4]
      bits.spawn(x, y, z, drift[0], drift[1], drift[2], 0.1, 0xe9ff8a, 4, NEVER, 0, 0, 3.5)
      const free = this.fireflies.find((firefly) => time > firefly.until)
      if (!free || Math.abs(_p.set(x, y, z).project(camera).x) > 1 || Math.abs(_p.y) > 1) continue
      free.lamp.position.set(x, y, z)
      free.drift.fromArray(drift)
      free.until = time + 4
    }
    for (const { lamp, drift, until } of this.fireflies) {
      const left = until - time
      lamp.intensity = left > 0 ? 3 * Math.min(1, left * 2, (4 - left) * 4) : 0 // it comes on quickly and goes out with its firefly
      lamp.position.addScaledVector(drift, dt)
    }
    this.lamplight(this.lamps.some((lamp) => lamp.intensity > 0.004))

    // The wind. Tree tops move a little in any air; once the windmill turns it blows in earnest, and the grass goes with it.
    this.gust += ((this.memo.wind ? 1 : 0) - this.gust) * Math.min(1, dt * 0.6)
    solid.wind.value.set(0.1, 0.11 * this.gust, time)
    for (const c of this.critters.list) {
      // Whoever sits in a tree top goes along with it.
      const { roost } = c
      if (roost?.[3] && c.t >= 1 && Math.hypot(c.x - roost[0], c.z - roost[2]) < 0.6) [c.ox, c.oz] = blown(solid.wind.value, roost[3], c.y - roost[4], roost[5], roost[6])
      else c.ox = c.oz = 0
    }
    // Water is never quite still: its surface rises and falls in waves that travel (the shader sees to that), and it glints here and there.
    this.wet.wind.value.set(0.025, 0, time)
    for (let n = 0; n < 6; n++) {
      const u = Math.floor(Math.random() * W * D)
      // (By night they are a paler gold, and brighter against the dark.)
      if (this.filled[u] && this.exists[u] && !this.hot[u] && Math.random() < dt * 30) bits.spawn(tx(u) + any() * 0.8, this.h[u] + 0.48, tz(u) + any() * 0.8, 0, 0, 0, 0.07, dusk > 0.5 ? 0xfff0b8 : 0xffffff, 0.9, NEVER, 0, 0, dusk > 0.5 ? 2.6 : 1.6)
    }

    // Camera: fitted to the land there is, moved by dragging, turned with the right button, zoomed with the wheel.
    const tan = Math.tan((camera.fov / 2) * (Math.PI / 180))
    const { pitch } = this
    // On a narrow screen there is room to spare above and below the land: it keeps clear of the line being said, at the bottom.
    // (On a narrow screen the land sits a little high, to leave room for the line across the bottom. While the ending rolls
    // there is no such line, and the credits go down the middle: the island comes down to the middle with them.)
    const room = width < 900 && !this.reel ? Math.min(120 / height, 0.3) : 0
    this.lifting = this.lifting < 0 ? room : this.lifting + (room - this.lifting) * (1 - Math.exp(-dt * 3))
    const words = this.lifting
    this.spare = words
    // How far off the camera has to be to take in land that reaches this far from its middle: room for the land across
    // the screen, and for it plus hills, trees and the cloud up and down.
    const fitted = (span: number) => Math.max((span + 2.2) / (tan * (width / height) * 0.92), (span * Math.sin(TILT) + 3.2) / (tan * 0.92 * (1 - words)))
    const ease = 1 - Math.exp(-dt * 1.6)
    const was = [this.centre.x, this.centre.z]
    this.centre.lerp(this.goal, ease)
    this.span += (this.reach - this.span) * ease
    const fit = fitted(this.span)
    // A view the player has zoomed in on stays on what it shows while the land grows round it, and when the window is
    // made another shape: its place and its nearness are kept. A view of the whole world grows (or is fitted afresh)
    // along with the world, and the ones in between do a bit of both.
    const close = Math.min(1, Math.max(0, (this.zoom - 1) * 2))
    this.pan.x -= (this.centre.x - was[0]) * close
    this.pan.z -= (this.centre.z - was[1]) * close
    this.zoom *= (fit / (this.far || fit)) ** close
    // Following the action: while something set off by a knock is on the move outside the player's view, the camera widens
    // to keep it in the picture together with what the player was looking at, and glides back once it has settled.
    this.action = this.action.filter((at) => at[2] > time)
    if (!this.action.length) {
      // Once the action is over the view stays where it followed it to: it is the player's from there, as if by hand.
      if (this.widen > 0.01) this.hands()
      this.mine = false
    }
    const look = [this.centre.x + this.pan.x, this.centre.z + this.pan.z]
    const frame = this.mine || this.going || won ? undefined : framed(this.action, look, this.yaw, fit / this.zoom, tan, width / height, pitch, words)
    if (frame) {
      // It sets out from the player's own view, and then keeps up with the action without hurry.
      if (this.widen < 0.01) Object.assign(this.wide, { x: look[0], z: look[1], zoom: this.zoom })
      const keep = 1 - Math.exp(-dt * 2.5)
      this.wide.x += (frame[0] - this.wide.x) * keep
      this.wide.z += (frame[1] - this.wide.z) * keep
      this.wide.zoom += (Math.max(0.7, fit / frame[2]) - this.wide.zoom) * keep
    }
    this.widen += ((frame ? 1 : 0) - this.widen) * (1 - Math.exp(-dt * (frame ? 1.8 : 1.3)))
    const own = { x: look[0] + (this.wide.x - look[0]) * this.widen - this.centre.x, z: look[1] + (this.wide.z - look[1]) * this.widen - this.centre.z, zoom: this.zoom + (this.wide.zoom - this.zoom) * this.widen }
    // Now and then it goes to look at something far off: new land, mostly. It does not come back: once it is there, or
    // its time is up, the view stays, and is the player's from then on.
    const { show } = this
    // From right up close to the far side of the world is a long way: a glance sets off at once, gently, and eases in
    // again at the end, over a time that is longer the further it has to zoom. It zooms by the same share every moment,
    // and moves across at a pace kept to the view (slowly while close, quickly once out), so that the ground never rushes
    // past. (It used to start at full speed and cross the world from close up in a second.)
    const ratio = (show?.zoom ?? own.zoom) / own.zoom
    if (show?.takes) {
      const k = Math.min(1, (time - show.from!) / show.takes)
      this.blend = k * k * (3 - 2 * k)
    } else if (show && time < show.until) this.blend += (1 - this.blend) * (1 - Math.exp(-dt * 3))
    const zoom = own.zoom * ratio ** this.blend
    const across = Math.abs(ratio - 1) < 0.01 ? this.blend : (ratio ** -this.blend - 1) / (1 / ratio - 1)
    const panX = own.x + ((show ? show.x - this.centre.x : own.x) - own.x) * across
    const panZ = own.z + ((show ? show.z - this.centre.z : own.z) - own.z) * across
    this.view = [panX, panZ, zoom]
    if (show && (time >= show.until || (!show.free && this.blend > 0.985))) {
      this.pan.set(panX, 0, panZ)
      this.zoom = zoom
      this.show = undefined
      this.blend = this.widen = 0
      // Brought in closer to see new land: it has arrived, and says so with the same small step back.
      if (!show.free && zoom > own.zoom * 1.08) this.going = { x: this.centre.x + panX, z: this.centre.z + panZ, zoom: zoom / STEP, past: 1 }
    }
    const dist = fit / zoom
    this.far = fit
    // Up close the camera comes down for a look from the side, as into a diorama; from further off it looks down as it always did.
    this.near = Math.min(1, Math.max(0, (34 - dist) / 20))
    this.pitch += (TILT - 0.17 * this.near * this.near * (3 - 2 * this.near) - pitch) * (1 - Math.exp(-dt * 5))
    // (Only from far enough off to see the land whole: close up, what is being looked at sits in the middle.)
    const lift = (words * 0.85 * dist * tan * (1 - this.near)) / Math.sin(pitch)
    const x = this.centre.x + panX + Math.sin(this.yaw) * lift
    const z = this.centre.z + panZ + Math.cos(this.yaw) * lift
    const shake = (this.shaking *= Math.exp(-dt * 5)) * dist * 0.012
    camera.position.set(x + Math.sin(this.yaw) * Math.cos(pitch) * dist + any() * shake, 1.5 + Math.sin(pitch) * dist + any() * shake, z + Math.cos(this.yaw) * Math.cos(pitch) * dist + any() * shake)
    camera.lookAt(x, 1.5, z)
    camera.updateMatrixWorld()
    // The things that can be touched stir now and then: one at a time, a small jolt, and only those in the picture. On a
    // touch screen there is no cursor to turn into a hand and no label to read: this is all that says what can be touched.
    // What counts towards finishing stirs until it is found: what takes a knock, the fairy ring by way of its mushrooms,
    // and the cactus, which asks for its rain when it is knocked. So does what a secret or a friend is still to be had
    // from (`wanting`: a sandcastle that never moved went unnoticed), and what a wish asks for (`wanted`), until it has
    // given it. Never scenery, and never toys: they count for nothing, and a hint says there is something to count.
    if (time >= this.twitch) {
      this.twitch = time + 2.2 + Math.random() * 2.2
      const seen = this.things.filter((thing) => {
        const due = (thing.hits || (thing.todo && (thing.touched || thing.tap))) && thing.clue
        if (!(due || (thing.tap && thing.wanting?.()) || this.wanted.some((wants) => wants(thing))) || !this.open[this.isle[thing.tile]]) return false
        _p.set(tx(thing.tile), this.h[thing.tile] + 0.5, tz(thing.tile)).project(camera)
        return Math.abs(_p.x) < 0.92 && Math.abs(_p.y) < 0.88 && _p.z < 1
      })
      const thing = seen[Math.floor(Math.random() * seen.length)]
      if (thing) {
        for (const cube of thing.touched?.() ?? thing.cubes) solid.poke(cube, STIR)
        // Somebody asleep, or shut in, has no cubes to speak of: it is the animal that stirs.
        const who = this.critters.list.find((c) => !c.hidden && c.thing !== undefined && this.things[c.thing] === thing)
        if (who) who.pet = Math.max(who.pet, 0.45)
      }
    }
    // By night the sea round the land glitters, a very little: a pale speck here and there, each just big enough to
    // show from where the camera stands. It is all there is to say that the dark is water.
    if (dusk > 0.5 && Math.random() < dt * 2.5) {
      const [a, out] = [Math.random() * 6.283, this.span + 1 + Math.random() * 14]
      const far = _p.set(this.centre.x + Math.cos(a) * out, 0.05, this.centre.z + Math.sin(a) * out).distanceTo(camera.position)
      bits.spawn(_p.x, 0.05, _p.z, 0, 0, 0, far * 0.0013, 0xcfe0ff, 1.4, NEVER, 0, 0, 1.6)
    }
    // The sun and its shadows keep the whole of it covered. It stands off to the side, not behind the camera, so that
    // what stands casts a shadow that shows; lower in the golden light between day and night.
    // It is never square to the rows of tiles (shadows along the grid, and nothing on the faces that look at the camera),
    // and it travels as it dips: by night the light comes from the north, so the night's shadows are not the day's.
    key.position.set(this.centre.x - 17 + 7 * this.dusk, 24 - 13 * this.gold, this.centre.z + 5 - 19 * this.dusk)
    const reach = camera.position.distanceTo(this.centre)
    this.haze.near = reach + this.span * 0.5
    this.haze.far = reach + this.span * (3 - 1.2 * this.gold) // a little more haze in the golden light
    key.target.position.copy(this.centre)
    const edge = this.span * 1.25 + 4
    Object.assign(key.shadow.camera, { left: -edge, right: edge, top: edge, bottom: -edge })
    key.shadow.camera.updateProjectionMatrix()
    // Butterflies turn up once a third of it is alive, and go to bed at night.
    this.butterflies.mesh.visible = life > 0.33 && dusk < 0.5
    this.butterflies.update(time, dt, _p.set(this.centre.x, GROUND - 0.2, this.centre.z).divideScalar(0.28), (this.span * 0.8) / 0.28)

    // Whatever the cursor rests on gives a small wobble; things that can be broken or tapped, and animals, also change the cursor.
    const over = this.press?.moved || this.touch ? -1 : this.pick() // a finger does not hover: on a touch screen the world is only asked what is where when it is tapped
    this.sway(dt)
    const thing = over >= 0 && over < PET ? this.things[over] : undefined
    if (over !== this.hover) {
      this.hover = over
      const wished = !!thing && this.wanted.some((wants) => wants(thing))
      if (thing) for (const cube of thing.play || wished ? [...thing.cubes, ...thing.grown] : thing.cubes) solid.poke(cube, thing.hits || thing.tap || wished ? 3.5 : 2)
    }
    // (What a click would give to somebody who wishes for it counts too: a carrot for the bunnies, a tree with a branch
    // for the beaver, a palm for the crab. It answers a click, so the cursor says so.)
    const breakable = thing && (thing.hits || thing.tap || thing.play || (thing.guard !== undefined && this.things[thing.guard].hits) || this.wanted.some((wants) => wants(thing)))
    const animal = over >= PET ? this.critters.list[over - PET] : undefined
    let tip = (animal ? (animal.tip ?? this.friends.find((f) => f.id === (animal.friend ?? animal.kind))?.name) : thing?.tip) ?? ''
    // The label stays up until the cursor moves on, or the view does: animals do not hold still to be read.
    const view = camera.position.x + camera.position.y * 1.7 + camera.position.z * 2.9
    if (tip) this.label = [tip, this.ndc.x, this.ndc.y, view]
    else if (Math.hypot(this.ndc.x - this.label[1], this.ndc.y - this.label[2]) < 0.004 && Math.abs(view - this.label[3]) < 0.02) tip = this.label[0]
    document.body.style.cursor = this.press?.moved ? 'grabbing' : breakable || over >= PET ? 'pointer' : ''

    if ((this.tune -= dt) < 0) {
      this.tune = 0.5
      music(Math.min(7, this.open.filter(Boolean).length), life, this.night, !!this.memo.frogSong)
    }
    const state: GameState = {
      life: Math.round(life * 100),
      found: this.found,
      total: this.quota.reduce((n, q, s) => n + (this.open[s] ? q : 0), 0),
      hint: this.hint,
      shown: this.time < this.until + (this.lines.length ? 0 : LINGER),
      waiting: this.lines.filter((line) => !this.moot(line)).length,
      fresh: this.fresh,
      stuck: this.stuck,
      known: this.notes.known,
      left: this.things.filter((thing) => (thing.hits || thing.todo) && thing.clue && this.open[this.isle[thing.tile]]).map((thing) => thing.tile),
      // The cloud that has rained itself out, the boulder in pieces: where one of those was, unless something else stands there.
      gone: this.things
        .filter((thing) => this.open[this.isle[thing.tile]] && !this.stands(thing) && !this.things.some((other) => other.tile === thing.tile && this.stands(other)))
        .map((thing) => thing.tile),
      done: won,
      tip,
      knocks: this.knocks,
      combos: this.extras.combo,
      secrets: this.extras.secret,
      snails: this.snails,
      friends: this.friends,
      isles: ISLES.map((isle, s) => ({
        id: isle.name,
        x: isle.at[0] + isle.rows[0].length / 2,
        z: isle.at[1] + isle.rows.length / 2,
        open: this.open[s],
        life: Math.round((100 * this.awake[s]) / this.tiles[s].length),
        found: [this.foundOn[s], this.quota[s]],
        secrets: this.hid[s],
        snail: this.snailOn[s],
      })),
      finds: this.finds.map(({ icon, name, riddle, told }) => ({ icon, name, hint: !name && told ? riddle : undefined })),
      pairs: this.pairs.map(({ name, riddle, told }) => ({ name, hint: !name && told ? riddle : undefined })),
      notes: won ? this.noticed : [],
      tally: won ? this.tally : [0, 0, 0],
      credits: this.reel?.lines ?? [],
      rolling: this.reel?.seconds ?? 0,
      rolled: this.reels,
      said: this.heard,
      ended: this.ended,
      cut: this.cut,
    }
    const sent = JSON.stringify(state)
    if (sent !== this.sent) {
      this.sent = sent
      this.report(state)
    }
  }
}
