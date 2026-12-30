// The same clock the backend uses to decide which day a score belongs to
export const TIME_ZONE = "Europe/London";

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }); // en-CA writes YYYY-MM-DD

export const dayOf = (unixSeconds: number) => dayFormat.format(new Date(unixSeconds * 1000));
export const today = () => dayFormat.format(new Date());

/** "2026-12-27" becomes "Sunday 27 December" */
export const longDay = (day: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(",", "");
