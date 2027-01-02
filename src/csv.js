const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];
const pad = (n) => String(n).padStart(2, "0");

const cells = (line) =>
  [...line.matchAll(/(?:^|[,;\t])\s*(?:"((?:[^"]|"")*)"|([^,;\t]*))/g)]
    .map((m) => (m[1] ?? m[2] ?? "").trim())
    .filter(Boolean);

function toDate(text, dayFirst) {
  let m, y, mo, d;
  if ((m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/))) [, y, mo, d] = m;
  else if ((m = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/))) {
    const [a, b] = [+m[1], +m[2]];
    if (dayFirst === null && a !== b) return null; // cannot tell day from month
    [d, mo] = dayFirst === false ? [b, a] : [a, b];
    y = m[3];
  } else if ((m = text.match(/^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/i))) {
    [mo, d, y] = [MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2], m[3]];
  } else return null;
  const real = new Date(Date.UTC(y, mo - 1, d));
  return real.getUTCMonth() === mo - 1 && real.getUTCDate() === +d
    ? `${y}-${pad(mo)}-${pad(d)}`
    : null;
}

function toTime(text) {
  const m = text.match(
    /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])?\.?(?:m\.?)?$/i,
  );
  if (!m || (!m[2] && !m[3])) return null;
  let h = +m[1];
  const min = +(m[2] ?? 0),
    half = m[3]?.toLowerCase();
  if (min > 59 || (half ? h < 1 || h > 12 : h > 23)) return null;
  if (half) h = (h % 12) + (half === "p" ? 12 : 0);
  return `${pad(h)}:${pad(min)}`;
}

export function parseSchedule(text, today) {
  const rows = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map(cells)
    .filter((r) => r.length);
  if (rows.length && /date/i.test(rows[0][0])) rows.shift();
  // decide DD/MM or MM/DD from the whole file
  const pairs = rows
    .map((r) => r[0].match(/^(\d{1,2})[-/](\d{1,2})[-/]\d{4}$/))
    .filter(Boolean);
  const dmy = pairs.some((p) => +p[1] > 12),
    mdy = pairs.some((p) => +p[2] > 12);
  const dayFirst = dmy === mdy ? null : dmy;

  const entries = [];
  let invalid = 0,
    past = 0;
  for (const [first, ...rest] of rows) {
    const date = toDate(first, dayFirst);
    if (!date || !rest.length) {
      invalid++;
      continue;
    }
    for (const value of rest) {
      const time = toTime(value);
      if (!time) invalid++;
      else if (date < today) past++;
      else entries.push({ date, time });
    }
  }
  return { entries, invalid, past };
}
