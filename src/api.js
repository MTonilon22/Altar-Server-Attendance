// Replaces server.js: same requests the screens already make, answered by Supabase
import { createClient } from "@supabase/supabase-js";

export const db = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

const fail = (message) => { throw new Error(message); };
const ok = ({ data, error }) => {
  if (!error) return data;
  if (/fetch/i.test(error.message)) throw new TypeError(error.message);
  return fail(error.message);
};
const label = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const clean = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
const full = (s) => `${s.first_name} ${s.last_name}`;

async function all(query) { // Supabase returns at most 1000 rows at a time
  let rows = [], page;
  do {
    page = ok(await query().range(rows.length, rows.length + 999));
    rows = rows.concat(page);
  } while (page.length === 1000);
  return rows;
}
const servers = () => all(() => db.from("servers").select("*").order("first_name").order("id"));

async function schedule() {
  const out = {};
  for (const m of await all(() => db.from("masses").select("*").order("mass_date").order("mass_time").order("id")))
    (out[m.mass_date] ??= []).push(m.mass_time.slice(0, 5));
  return out;
}

async function addMasses(rows) {
  if (!rows.length) return 0;
  return ok(await db.from("masses").upsert(rows, { onConflict: "mass_date,mass_time", ignoreDuplicates: true }).select()).length;
}

async function photos() {
  const list = (await servers()).filter((s) => s.photo_path);
  // photos uploaded before server search had photos: save a copy that the search can show
  for (const s of list.filter((x) => !x.thumb)) {
    const { data } = await db.storage.from("photos").download(s.photo_path);
    if (!data) continue;
    const thumb = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(data); });
    await db.from("servers").update({ thumb }).eq("id", s.id);
  }
  if (!list.length) return {};
  const signed = ok(await db.storage.from("photos").createSignedUrls(list.map((s) => s.photo_path), 3600));
  return Object.fromEntries(list.map((s, i) => [full(s), signed[i].signedUrl]));
}

export async function api(url, body) {
  const [path, query] = url.split("?");

  if (path === "/api/login") {
    const { error } = await db.auth.signInWithPassword(body);
    if (error) ok({ error });
    if (!ok(await db.rpc("is_admin"))) fail("Not an admin.");
    return true;
  }
  if (path === "/api/today") {
    const masses = ok(await db.rpc("todays_masses"));
    // open from 45 minutes before the Mass until 90 minutes after it
    const [h, min] = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Manila" }).split(":").map(Number);
    const now = h * 60 + min, status = {};
    for (const m of masses) {
      const [mh, mm] = m.mass_time.split(":").map(Number), start = mh * 60 + mm, from = Math.max(start - 45, 0);
      status[label(m.mass_time)] = now < from ? `Opens ${label(`${Math.floor(from / 60)}:${String(from % 60).padStart(2, "0")}`)}` : now < start + 90 ? "Open" : "Closed";
    }
    const open = Object.keys(status).filter((k) => status[k] === "Open");
    return { date: today(), masses: masses.map((m) => label(m.mass_time)), status, open, next: "" };
  }
  if (path === "/api/sign") {
    const mass = ok(await db.rpc("todays_masses")).find((m) => label(m.mass_time) === body.mass);
    const result = mass ? ok(await db.rpc("sign_in", { first: clean(body.first), last: clean(body.last), mass: mass.id })) : "no_mass";
    if (result === "not_registered") fail("Name not found.");
    if (result === "closed") fail("Sign-in for this Mass is not open.");
    if (result === "inactive") fail("Your account is inactive. Please contact the admin.");
    if (result === "no_mass") fail("Please choose one of today's Masses.");
    return { message: result === "already" ? "already" : "ok" };
  }
  if (path === "/api/info") return { url: window.location.origin };

  if (path === "/api/list") {
    const date = new URLSearchParams(query).get("date");
    const rows = await all(() => {
      const q = db.from("attendance").select("id, signed_at, servers(first_name, last_name), masses!inner(mass_date, mass_time)").order("id");
      return date ? q.eq("masses.mass_date", date) : q;
    });
    return rows.map((r) => ({
      date: r.masses.mass_date,
      mass: label(r.masses.mass_time),
      name: full(r.servers),
      time: new Date(r.signed_at).toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" }),
    }));
  }
  if (path === "/api/schedule") {
    if (body) {
      const { dates, times = [], remove, clear } = body;
      if (clear) ok(await db.from("masses").delete().in("mass_date", dates));
      else if (remove) ok(await db.from("masses").delete().in("mass_date", dates).eq("mass_time", remove));
      else await addMasses(dates.flatMap((d) => times.map((t) => ({ mass_date: d, mass_time: t }))));
    }
    return schedule();
  }
  if (path === "/api/import") {
    const unique = [...new Set(body.entries.map((e) => `${e.date} ${e.time}`))];
    const added = await addMasses(unique.map((u) => ({ mass_date: u.slice(0, 10), mass_time: u.slice(11) })));
    return { schedule: await schedule(), added, skipped: body.entries.length - added };
  }
  if (path === "/api/joined") return Object.fromEntries((await servers()).map((s) => [full(s), s.created_at]));
  if (path === "/api/members") {
    if (body?.remove) {
      const s = (await servers()).find((x) => full(x) === body.remove);
      if (s) {
        ok(await db.from("servers").delete().eq("id", s.id));
        if (s.photo_path) await db.storage.from("photos").remove([s.photo_path]);
      }
    } else if (body) {
      const first_name = clean(body.first), last_name = clean(body.last);
      const { error } = await db.from("servers").insert({ first_name, last_name });
      if (error?.code === "23505") fail(`${first_name} ${last_name} is already registered.`);
      ok({ error });
    }
    return (await servers()).map(full);
  }
  if (path === "/api/photos") {
    if (body) {
      const s = (await servers()).find((x) => full(x) === body.name) ?? fail("Server not found.");
      let photo_path = null;
      if (!body.remove) {
        photo_path = `${s.id}-${Date.now()}.jpg`;
        const blob = await (await fetch(body.photo)).blob();
        ok(await db.storage.from("photos").upload(photo_path, blob, { contentType: "image/jpeg" }));
      }
      ok(await db.from("servers").update({ photo_path, thumb: body.remove ? null : body.photo }).eq("id", s.id));
      if (s.photo_path) await db.storage.from("photos").remove([s.photo_path]);
    }
    return photos();
  }
  return fail("Unknown request.");
}
