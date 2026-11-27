import { isValid, parseISO } from "date-fns";

// Format a Date uising its local calendar fields, woithout converting to UTC
export function getLocalDateISO(date: Date = new Date()): string {
  if (!isValid(date)) {
    throw new Error("Cannot format an invalid date.");
  }

  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Accept only a valid, complete local calendar date
export function parseLocalDate(value: string): Date | null {
  {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return null;
    }
    const date = parseISO(value);
    if (!isValid(date) || getLocalDateISO(date) !== value) {
      return null;
    }

    return date;
  }
}
