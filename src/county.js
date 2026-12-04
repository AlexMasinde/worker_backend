const MIN_COUNTY = 1;
const MAX_COUNTY = 47;

/** Returns a zero-padded county code string from "001" to "047". */
export function randomCountyCode() {
  const n = Math.floor(Math.random() * (MAX_COUNTY - MIN_COUNTY + 1)) + MIN_COUNTY;
  return String(n).padStart(3, '0');
}
