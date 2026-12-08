export const DEPARTURE_SECONDS = 0.8;
export const REDUCED_DEPARTURE_SECONDS = 0.12;

/** The upward acceleration takes departing objects out of the arena view. */
export const departureLift = (age: number) => 10 * age + 130 * age * age;
