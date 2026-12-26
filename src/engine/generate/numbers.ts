/**
 * Things to type that are mostly digits: plain numbers, dates, times, prices,
 * phone-style numbers, measures and number-pad sums. Every generator takes a
 * random source and a count and returns that many strings. Some contain a
 * space ("3 March 1998"); `tokenize` splits those into words.
 */
import type { Rng } from "../rng";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Days in each month of an ordinary year, so 29 February is never written. */
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** The first year dates use, and how many years they span (1950 to 2039). */
const FIRST_YEAR = 1950;
const YEAR_SPAN = 90;

const UNITS = ["kg", "g", "km", "m", "cm", "mm", "ml", "mph", "lb", "oz", "ft"];

/** Prices people actually see end in a few familiar amounts of cents. */
const CENTS = ["99", "00", "50", "95", "25", "49", "75"];

const NUMPAD_OPERATORS = ["+", "-", "*", "/"];

/** Builds a list by calling `make` `count` times. */
function repeat(count: number, make: () => string): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(make());
  return out;
}

/** A whole number from `lo` to `hi`, both included. */
function between(rng: Rng, lo: number, hi: number): number {
  return lo + rng.int(hi - lo + 1);
}

/**
 * A random whole number with exactly `digits` digits, as a string. It has no
 * leading zero; only a one-digit number may be "0".
 */
export function numberOfDigits(rng: Rng, digits: number): string {
  let out = String(digits === 1 ? rng.int(10) : between(rng, 1, 9));
  for (let i = 1; i < digits; i++) out += String(rng.int(10));
  return out;
}

const twoDigits = (n: number) => String(n).padStart(2, "0");

/** 1250 -> "1,250". */
const withCommas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/**
 * `count` whole numbers of 1 to 5 digits, each length equally likely:
 * "7", "42", "1986", "30517". No leading zeros.
 */
export function plainNumbers(rng: Rng, count: number): string[] {
  return repeat(count, () => numberOfDigits(rng, between(rng, 1, 5)));
}

/**
 * `count` dates between 1950 and 2039, day first, half as "12/05/2024"
 * (two-digit day and month) and half as "3 March 1998". Every date exists.
 */
export function dates(rng: Rng, count: number): string[] {
  return repeat(count, () => {
    const month = rng.int(12);
    const day = between(rng, 1, DAYS_IN_MONTH[month]);
    const year = FIRST_YEAR + rng.int(YEAR_SPAN);
    return rng.next() < 0.5 ? `${twoDigits(day)}/${twoDigits(month + 1)}/${year}` : `${day} ${MONTHS[month]} ${year}`;
  });
}

/** `count` times on the 24-hour clock, from "0:00" to "23:59": "7:45", "18:30". */
export function times(rng: Rng, count: number): string[] {
  return repeat(count, () => `${rng.int(24)}:${twoDigits(rng.int(60))}`);
}

/**
 * `count` prices in dollars and cents, from "$1.00" to "$99,999.99". Half are
 * under $100 ("$4.99"), a fifth in the hundreds, the rest in the thousands
 * with a comma ("$1,250.00").
 */
export function prices(rng: Rng, count: number): string[] {
  return repeat(count, () => {
    const size = rng.next();
    const dollars = size < 0.5 ? between(rng, 1, 99) : size < 0.7 ? between(rng, 100, 999) : between(rng, 1000, 99999);
    return `$${withCommas(dollars)}.${rng.pick(CENTS)}`;
  });
}

/**
 * `count` phone-style numbers, "555-0100" to "555-0199": the range kept for
 * stories and examples, so none of them is anybody's real number.
 */
export function phoneLike(rng: Rng, count: number): string[] {
  return repeat(count, () => `555-01${twoDigits(rng.int(100))}`);
}

/**
 * `count` measures: half percentages ("72%", 0 to 100) and half a number with
 * a unit after a space ("3.5 kg", "120 km"), with or without one decimal place.
 */
export function measures(rng: Rng, count: number): string[] {
  return repeat(count, () => {
    if (rng.next() < 0.5) return `${rng.int(101)}%`;
    const value = rng.next() < 0.5 ? String(between(rng, 1, 999)) : `${rng.int(100)}.${between(rng, 1, 9)}`;
    return `${value} ${rng.pick(UNITS)}`;
  });
}

/**
 * `count` things to key in on the number pad, using only its keys (digits,
 * the decimal point and + - * /): sums such as "456+123" and "7.25*4", longer
 * ones such as "12+7-3", and plain entries such as "30517" and "19.95". No
 * number has a leading zero or is zero.
 */
export function numpadSequences(rng: Rng, count: number): string[] {
  const whole = () => String(between(rng, 1, 999));
  const decimal = () => `${between(rng, 1, 99)}.${twoDigits(between(rng, 1, 99))}`;
  const operator = () => rng.pick(NUMPAD_OPERATORS);

  return repeat(count, () => {
    const shape = rng.next();
    if (shape < 0.4) return whole() + operator() + whole();
    if (shape < 0.6) return decimal() + operator() + whole();
    if (shape < 0.75) return whole() + operator() + whole() + operator() + whole();
    if (shape < 0.9) return numberOfDigits(rng, between(rng, 3, 6));
    return decimal();
  });
}
