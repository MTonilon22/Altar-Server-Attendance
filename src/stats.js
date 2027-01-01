const iso = (d) => d.toLocaleDateString("en-CA");
const minutes = (t) => { // "6:00 PM" -> 1080
  const [, h, m, p] = t.match(/(\d+):(\d+)\s*([AP]M)/);
  return (h % 12) * 60 + +m + (p === "PM" ? 720 : 0);
};
const label = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };

export function range(period, offset, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate() - now.getDay();
  const [from, to] = {
    week: [new Date(y, m, d + offset * 7, 12), new Date(y, m, d + offset * 7 + 6, 12)],
    month: [new Date(y, m + offset, 1, 12), new Date(y, m + offset + 1, 0, 12)],
    year: [new Date(y + offset, 0, 1, 12), new Date(y + offset, 11, 31, 12)],
  }[period];
  return [iso(from), iso(to)];
}

export function stats(members, records, schedule, [from, to], now = new Date(), joined = {}) {
  // true only for Masses that start after the server was registered (Philippine time)
  const afterJoining = (s, stamp) => {
    if (!stamp) return false;
    const t = new Date(stamp), zone = { timeZone: "Asia/Manila" };
    const day = t.toLocaleDateString("en-CA", zone);
    const [h, m] = t.toLocaleTimeString("en-GB", zone).split(":").map(Number);
    return s.date > day || (s.date === day && minutes(s.mass) > h * 60 + m);
  };
  const today = iso(now), nowMin = now.getHours() * 60 + now.getMinutes();
  const scheduled = Object.entries(schedule).filter(([d]) => d >= from && d <= to)
    .flatMap(([date, times]) => times.map((t) => ({ date, mass: label(t) })));
  const present = records.filter((r) => r.date >= from && r.date <= to);
  const key = (r) => `${r.date}|${r.mass}`;
  const attended = new Set(present.map(key));
  // absences start from the first day the system was used, for Masses that already started
  const first = records.map((r) => r.date).sort()[0];
  const done = scheduled.filter((s) => first && s.date >= first &&
    (s.date < today || (s.date === today && minutes(s.mass) + 90 <= nowMin)));

  const people = members.map((name) => {
    const mine = present.filter((r) => r.name.toLowerCase() === name.toLowerCase());
    const keys = new Set(mine.map(key));
    const early = mine.map((r) => minutes(r.mass) - minutes(r.time)).filter((n) => n > 0);
    return {
      name, served: mine.length, early: early.length,
      average: early.length ? Math.round(early.reduce((a, n) => a + Math.min(n, 60), 0) / early.length) : 0,
      absent: done.filter((s) => afterJoining(s, joined[name]) && !keys.has(key(s))).length,
    };
  });
  const top = (field, tie = () => 0) => people.filter((p) => p[field] > 0)
    .sort((a, b) => b[field] - a[field] || tie(a, b) || a.name.localeCompare(b.name)).slice(0, 5);

  return {
    scheduled: scheduled.length,
    served: scheduled.filter((s) => attended.has(key(s))).length,
    early: top("early", (a, b) => b.average - a.average),
    active: top("served"),
    absent: top("absent"),
  };
}
