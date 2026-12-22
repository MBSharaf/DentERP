// Hand-drawn occlusal anatomy for the tooth chart. Original artwork, one drawing per tooth form.
// Every drawing lives in a -50..50 box: +x is mesial (towards the midline), -y is buccal (towards the cheek or lip).

export type Point = readonly [x: number, y: number]
/** A raised cusp or ridge: centre, radii, and tilt in degrees. */
export type Mound = readonly [x: number, y: number, rx: number, ry: number, tilt: number]

export interface ToothForm {
  outline: readonly Point[]
  /** Raised enamel that catches the light. */
  mounds: readonly Mound[]
  /** Hollows between the ridges that fall into shade. */
  hollows: readonly Mound[]
  /** Deep developmental grooves. */
  grooves: readonly (readonly Point[])[]
  /** Fine secondary grooves. */
  creases: readonly (readonly Point[])[]
}

/** A drawing as text, the way SVG writes points: "x,y x,y"; separate lines are split by "|". */
type DrawingText = Record<keyof ToothForm, string>

const readTuples = <T extends readonly number[]>(text: string): T[] =>
  text
    .split(' ')
    .filter(Boolean)
    .map((tuple) => tuple.split(',').map(Number) as unknown as T)

const readLines = (text: string): Point[][] => text.split(' | ').filter(Boolean).map((line) => readTuples<Point>(line))

function drawing(text: DrawingText): ToothForm {
  return {
    outline: readTuples<Point>(text.outline),
    mounds: readTuples<Mound>(text.mounds),
    hollows: readTuples<Mound>(text.hollows),
    grooves: readLines(text.grooves),
    creases: readLines(text.creases),
  }
}

const UPPER_CENTRAL = drawing({
  outline: '0,-47 24,-45 44,-36 49,-22 43,-2 31,22 17,42 0,49 -17,42 -32,22 -44,-3 -49,-23 -43,-37 -24,-45',
  mounds: '0,-31,40,11,0 0,33,15,13,0 33,-4,8,24,22 -33,-4,8,24,-22',
  hollows: '0,2,21,19,0',
  grooves: '-37,-19 -18,-16 0,-17 18,-16 37,-19',
  creases: '-9,-12 -7,4 -3,17 | 9,-12 7,4 3,17',
})

const UPPER_LATERAL = drawing({
  outline: '2,-47 25,-43 43,-30 46,-12 38,10 25,33 8,48 -8,47 -25,32 -39,9 -46,-12 -41,-31 -22,-44',
  mounds: '1,-30,36,11,-2 0,32,14,13,0 31,-1,8,22,22 -31,0,8,22,-22',
  hollows: '0,3,19,18,0',
  grooves: '-34,-17 -16,-15 2,-16 19,-15 35,-17',
  creases: '0,-12 -1,5 0,18',
})

const UPPER_CANINE = drawing({
  outline: '3,-49 22,-42 39,-25 47,-4 40,15 25,35 7,48 -9,48 -27,35 -43,14 -48,-5 -39,-26 -18,-43',
  mounds: '1,-14,15,28,0 0,33,17,12,0 27,-11,13,9,38 -28,-10,14,9,-38',
  hollows: '20,11,10,15,24 -21,11,10,15,-24',
  grooves: '40,-2 21,-11 3,-18 -20,-10 -42,-1',
  creases: '15,-2 13,12 7,23 | -16,-2 -14,12 -8,23',
})

const UPPER_FIRST_PREMOLAR = drawing({
  outline: '0,-49 24,-45 41,-30 43,-10 36,6 37,23 25,41 3,49 -19,44 -35,28 -39,9 -44,-9 -42,-29 -25,-45',
  mounds: '0,-24,28,18,0 3,27,23,16,0 33,3,6,15,0 -34,3,6,15,0',
  hollows: '20,4,9,8,0 -20,4,9,8,0',
  grooves: '25,5 11,3 0,4 -12,3 -25,5 | 25,5 32,-4 | 25,5 33,12 | -25,5 -32,-4 | -25,5 -32,12',
  creases: '11,3 15,-9 14,-19 | -12,3 -15,-9 -14,-19 | 9,5 12,16 | -9,5 -9,16',
})

const UPPER_SECOND_PREMOLAR = drawing({
  outline: '0,-48 25,-44 42,-28 45,-6 43,16 30,38 6,49 -16,46 -35,33 -44,13 -45,-8 -41,-29 -24,-44',
  mounds: '0,-22,28,18,0 2,25,27,17,0 35,1,6,15,0 -35,1,6,15,0',
  hollows: '16,2,8,7,0 -16,2,8,7,0',
  grooves: '19,3 8,1 0,2 -9,1 -19,3 | 19,3 28,-6 | 19,3 28,11 | -19,3 -28,-6 | -19,3 -28,11',
  creases: '8,1 12,-10 22,-18 | -9,1 -13,-10 -22,-18 | 7,3 10,15 19,23 | -7,3 -10,15 -18,22',
})

const UPPER_FIRST_MOLAR = drawing({
  outline: '45,-36 31,-48 12,-46 -3,-42 -19,-47 -37,-42 -47,-26 -45,-5 -48,15 -44,34 -28,47 -11,47 3,43 21,49 40,41 49,21 47,-3 49,-20',
  mounds: '24,-25,19,17,-12 -25,-24,18,17,10 20,22,25,20,14 -28,29,15,14,-20 -5,-3,20,6,42',
  hollows: '10,-4,12,9,12 -23,8,9,9,0 36,-1,6,8,0',
  grooves: '36,-2 24,-5 12,-4 5,-6 | 5,-6 1,-18 -2,-30 -3,-40 | 36,-2 42,-10 | 36,-2 43,6 | -37,1 -28,6 -18,11 -10,22 -7,34 -7,45 | -37,1 -42,-6',
  creases: '24,-5 28,-15 36,-24 | 12,-4 14,8 22,17 | 5,-6 -6,-11 -17,-19 | -18,11 -27,18 -34,22 | -28,6 -24,-5',
})

const UPPER_SECOND_MOLAR = drawing({
  outline: '44,-33 29,-48 10,-45 -6,-42 -23,-46 -39,-36 -45,-17 -42,3 -43,22 -33,40 -14,47 6,46 26,47 42,34 48,12 46,-10',
  mounds: '23,-25,19,17,-10 -23,-23,16,15,12 17,22,25,19,10 -26,25,12,12,-20 -5,-3,17,5,44',
  hollows: '9,-4,11,8,10 -21,7,8,8,0',
  grooves: '34,-2 22,-5 10,-4 2,-7 | 2,-7 -2,-20 -5,-38 | 34,-2 41,-9 | 34,-2 41,6 | -34,2 -25,6 -16,13 -12,27 -13,42',
  creases: '22,-5 26,-16 33,-24 | 10,-4 13,9 21,16 | 2,-7 -9,-12 -18,-18 | -25,6 -22,-4',
})

const UPPER_THIRD_MOLAR = drawing({
  outline: '41,-32 26,-46 6,-46 -14,-44 -32,-35 -43,-17 -43,5 -35,27 -17,43 6,48 28,41 43,22 47,-3',
  mounds: '21,-23,18,16,-10 -19,-21,16,15,10 7,22,27,17,0',
  hollows: '4,-2,13,8,0',
  grooves: '33,-1 18,-3 5,-3 -11,-1 -28,3 | 5,-3 1,-18 -3,-37 | 33,-1 39,-8 | -28,3 -34,10',
  creases: '18,-3 23,-14 | -11,-1 -17,-11 | 10,-2 14,11 | -6,-1 -9,13',
})

const LOWER_INCISOR = drawing({
  outline: '0,-47 24,-45 41,-35 44,-18 35,7 24,32 11,47 -11,47 -24,32 -35,7 -44,-18 -41,-35 -24,-45',
  mounds: '0,-28,33,11,0 0,33,14,12,0',
  hollows: '0,5,17,16,0',
  grooves: '-32,-15 -12,-13 12,-13 32,-15',
  creases: '',
})

const LOWER_CANINE = drawing({
  outline: '4,-48 23,-41 40,-24 45,-4 37,16 23,37 6,48 -10,47 -26,35 -40,13 -45,-6 -37,-27 -16,-43',
  mounds: '2,-14,14,27,0 0,33,15,11,0 26,-10,12,9,38 -26,-10,13,9,-38',
  hollows: '18,12,9,14,22 -19,12,9,14,-22',
  grooves: '37,-1 20,-10 4,-17 -18,-9 -38,0',
  creases: '',
})

const LOWER_FIRST_PREMOLAR = drawing({
  outline: '2,-48 26,-43 43,-26 47,-3 38,18 24,37 4,48 -16,45 -34,32 -45,11 -46,-10 -38,-31 -20,-45',
  mounds: '0,-13,27,24,0 1,33,14,10,0 35,8,6,13,-18 -35,9,6,13,18',
  hollows: '20,16,9,8,0 -20,16,9,8,0',
  grooves: '21,14 10,20 0,21 -11,20 -22,14 | 21,14 29,6 | -22,14 -30,7 | 21,14 27,24',
  creases: '-22,14 -27,23 | 12,-18 15,0 | -12,-18 -15,0',
})

const LOWER_SECOND_PREMOLAR = drawing({
  outline: '2,-48 26,-44 43,-29 48,-6 46,17 34,38 13,47 -9,47 -31,40 -45,21 -48,-4 -42,-28 -23,-45',
  mounds: '0,-23,29,18,0 21,24,18,16,0 -21,25,15,14,0',
  hollows: '3,4,11,7,0',
  grooves: '32,-1 17,1 2,5 -14,2 -31,0 | 2,5 -2,19 -3,40 | 32,-1 38,-9 | -31,0 -37,-7',
  creases: '17,1 20,-11 | -14,2 -18,-10 | 17,1 23,11 | -14,2 -21,12',
})

const LOWER_FIRST_MOLAR = drawing({
  outline: '46,-31 33,-45 17,-45 9,-41 -3,-46 -18,-44 -27,-39 -40,-32 -48,-13 -47,11 -41,33 -25,45 -9,45 2,41 15,46 34,44 46,28 49,0',
  mounds: '27,-24,17,16,-8 -6,-26,16,15,0 -33,-14,11,14,20 24,24,20,17,6 -19,25,20,16,-6',
  hollows: '6,0,14,9,0 -23,4,8,7,0 31,1,7,7,0',
  grooves: '36,1 24,4 11,-2 0,3 -13,-1 -24,4 -37,5 | 11,-2 10,-14 9,-26 9,-38 | -13,-1 -21,-13 -26,-25 -28,-36 | 0,3 2,17 2,39 | 36,1 42,-7 | 36,1 42,9 | -37,5 -42,12',
  creases: '24,4 27,-10 34,-18 | 24,4 22,15 29,23 | 0,3 -4,-12 -9,-20 | -13,-1 -12,13 -20,21 | -24,4 -28,14',
})

const LOWER_SECOND_MOLAR = drawing({
  outline: '46,-29 33,-44 15,-45 0,-41 -15,-45 -34,-42 -46,-26 -48,-3 -46,22 -34,40 -15,46 0,42 16,46 35,42 47,25 48,-3',
  mounds: '23,-23,20,17,-6 -23,-23,19,16,6 23,23,20,17,6 -23,23,19,16,-6',
  hollows: '0,0,14,10,0 30,0,7,7,0 -30,0,7,7,0',
  grooves: '37,0 22,-2 9,1 0,0 -10,-1 -22,2 -37,0 | 0,0 1,-15 0,-38 | 0,0 -1,16 0,39 | 37,0 42,-8 | 37,0 42,8 | -37,0 -42,-8 | -37,0 -42,8',
  creases: '22,-2 24,-13 32,-19 | -22,2 -23,-11 -31,-18 | 9,1 15,12 24,19 | -10,-1 -15,11 -24,19',
})

const LOWER_THIRD_MOLAR = drawing({
  outline: '44,-27 29,-43 9,-44 -11,-44 -31,-36 -45,-18 -47,5 -38,28 -20,43 2,45 24,43 41,29 48,3',
  mounds: '21,-21,19,16,-6 -20,-20,18,15,6 20,22,18,15,6 -19,22,17,14,-6',
  hollows: '0,1,15,10,0',
  grooves: '34,1 19,-2 4,2 -12,-1 -32,2 | 4,2 3,-16 -1,-36 | 4,2 1,18 2,36 | 34,1 40,-7 | -32,2 -38,10',
  creases: '19,-2 22,-13 | -12,-1 -15,-12 | 12,0 17,12 | -9,0 -14,12',
})

interface ToothSpec {
  form: ToothForm
  /** Average crown size in millimetres: along the arch, and from cheek to tongue. */
  width: number
  depth: number
}

/** Reads a crown size written as "width x depth". */
function tooth(form: ToothForm, size: string): ToothSpec {
  const [width, depth] = size.split(' x ').map(Number)
  return { form, width, depth }
}

/** Tooth positions 1 (central incisor) to 8 (wisdom tooth) of each jaw. */
export const UPPER_TEETH: readonly ToothSpec[] = [
  tooth(UPPER_CENTRAL, '8.9 x 9.2'),
  tooth(UPPER_LATERAL, '7.1 x 8.2'),
  tooth(UPPER_CANINE, '7.8 x 9'),
  tooth(UPPER_FIRST_PREMOLAR, '7.1 x 9.6'),
  tooth(UPPER_SECOND_PREMOLAR, '6.9 x 9.5'),
  tooth(UPPER_FIRST_MOLAR, '10.3 x 11.6'),
  tooth(UPPER_SECOND_MOLAR, '9.7 x 11.3'),
  tooth(UPPER_THIRD_MOLAR, '8.7 x 10.3'),
]

export const LOWER_TEETH: readonly ToothSpec[] = [
  tooth(LOWER_INCISOR, '6 x 7.8'),
  tooth(LOWER_INCISOR, '6.4 x 8'),
  tooth(LOWER_CANINE, '7.1 x 8.6'),
  tooth(LOWER_FIRST_PREMOLAR, '7.2 x 8.4'),
  tooth(LOWER_SECOND_PREMOLAR, '7.4 x 8.9'),
  tooth(LOWER_FIRST_MOLAR, '11.3 x 10.6'),
  tooth(LOWER_SECOND_MOLAR, '10.7 x 10.4'),
  tooth(LOWER_THIRD_MOLAR, '9.9 x 9.8'),
]
