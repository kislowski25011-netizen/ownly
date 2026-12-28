export type Place = { x: number; up: number };

/** Where a parcel can lie on the street, in metres: from the left end, and up from the lower edge of the houses. */
export const PLACES = {
  doorstep: { x: 58.05, up: 1.03 },
  counter: { x: 71.6, up: 0.9 },
} satisfies Record<string, Place>;
