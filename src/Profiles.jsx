import React, { useEffect, useState } from "react";
import { api, db } from "./api.js";
import { Avatar, shrink } from "./Photo.jsx";

const manila = { timeZone: "Asia/Manila" };
const isoDay = (d) => d.toLocaleDateString("en-CA", manila);
const Icon = ({ d }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

// greyed out until the pencil is tapped; the check saves
function EditField({ label, type = "text", value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  async function submit(e) {
    e.preventDefault();
    if (!editing) return setEditing(true);
    if (await onSave(text.trim() || null)) setEditing(false);
  }
  return (
    <form className="edit" onSubmit={submit}>
      <label className="field">{label}
        <input type={type} value={text} readOnly={!editing} maxLength={200} max={type === "date" ? isoDay(new Date()) : undefined} onChange={(e) => setText(e.target.value)} />
      </label>
      <button aria-label={`${editing ? "Save" : "Edit"} ${label}`}>
        <Icon d={editing ? "M5 13l5 5L19 7" : "M4 16L15 5l4 4L8 20H4v-4zM12 8l4 4M11 20h9"} />
      </button>
    </form>
  );
}

function statsFor(server, masses) {
  const now = new Date(), today = isoDay(now);
  const served = server.attendance.filter((a) => a.masses); // removed Masses are hidden
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(+today.slice(0, 4), +today.slice(5, 7) - 6 + i, 1, 12);
    const key = isoDay(d).slice(0, 7);
    return { key, name: d.toLocaleDateString("en-US", { month: "short" }), count: served.filter((a) => a.masses.mass_date.startsWith(key)).length + (server.past_counts ?? []).filter((p) => p.month.startsWith(key)).reduce((n, p) => n + p.served, 0) };
  });
  // Masses this month that this server attended, or missed after registering
  const attended = new Set(served.map((a) => a.mass_id));
  const joined = new Date(server.reactivated_at ?? server.created_at);
  const expected = masses.filter((m) => {
    if (!m.mass_date.startsWith(today.slice(0, 7))) return false;
    const start = new Date(`${m.mass_date}T${m.mass_time}+08:00`);
    return attended.has(m.id) || (start > joined && now - start > 90 * 60000);
  });
  const present = expected.filter((m) => attended.has(m.id)).length;
  return { total: served.length + (server.past_counts ?? []).reduce((n, p) => n + p.served, 0), month: months[5].count, months, present, expected: expected.length };
}

export default function Profiles() {
  const [list, setList] = useState([]);
  const [masses, setMasses] = useState([]);
  const [photos, setPhotos] = useState({});
  const [search, setSearch] = useState("");
  const [id, setId] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = (text, type = "ok") => setToast({ text, type });
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function load() {
    const [servers, all] = await Promise.all([
      db.from("servers").select("*, attendance(mass_id, masses(mass_date)), past_counts(month, served)").order("first_name"),
      db.from("masses").select("id, mass_date, mass_time").order("mass_date", { ascending: false }),
    ]);
    if (servers.error || all.error) return notify("Could not load the profiles.", "error");
    setList(servers.data.map((s) => ({ ...s, name: `${s.first_name} ${s.last_name}` })));
    setMasses(all.data);
    setPhotos(await api("/api/photos").catch(() => ({})));
  }
  useEffect(() => { load(); }, []);

  async function save(field, label, value) {
    if (field.endsWith("_name")) {
      value = value?.replace(/\s+/g, " ");
      if (!value) { notify(`${label} cannot be empty.`, "error"); return false; }
    }
    if (field.endsWith("_number") && value) {
      const digits = value.replace(/\D/g, "").length;
      if (!/^\+?[\d\s-]+$/.test(value) || digits < 7 || digits > 15) { notify(`${label} is not a valid phone number.`, "error"); return false; }
    }
    const { error } = await db.from("servers").update({ [field]: value }).eq("id", id);
    if (error?.code === "23505") { notify("Another server is already registered with that name.", "error"); return false; }
    if (error) { notify(`${label} was not saved. Please try again.`, "error"); return false; }
    notify(`${label} has been saved successfully.`);
    load();
    return true;
  }

  const picked = list.find((s) => s.id === id);
  const s = picked && statsFor(picked, masses);
  const top = s && Math.max(1, ...s.months.map((m) => m.count));

  return (
    <section className="card">
      {picked ? (
        <>
          <div className="who-photo"><Avatar src={photos[picked.name]} />
            <label>{photos[picked.name] ? "Edit photo" : "Add photo"}
              <input type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                try { setPhotos(await api("/api/photos", { name: picked.name, photo: await shrink(file) })); notify("Photo has been saved successfully."); }
                catch { notify("That photo could not be saved. Please use a JPG or PNG image.", "error"); }
              }} />
            </label>
          </div>
          <p className="day">{picked.name}</p>
          <div className="tiles">
            <p><strong>{s.total}</strong>Total Masses served</p>
            <p><strong>{s.month}</strong>Served this month</p>
          </div>
          <p className="center">
            {s.expected ? <>This month: <b>{s.present} of {s.expected}</b> Masses ({Math.round((s.present / s.expected) * 100)}%)</> : "No finished Masses yet this month."}
          </p>
          <b>Masses served per month</b>
          <div className="bars">
            {s.months.map((m) => (
              <div key={m.key}><small>{m.count}</small><i style={{ height: `${(m.count / top) * 90}px` }} /><span>{m.name}</span></div>
            ))}
          </div>
          <EditField key={`f${id}`} label="First name" value={picked.first_name} onSave={(v) => save("first_name", "First name", v)} />
          <EditField key={`l${id}`} label="Last name" value={picked.last_name} onSave={(v) => save("last_name", "Last name", v)} />
          <EditField key={`b${id}`} label="Birthday" type="date" value={picked.birthdate ?? ""} onSave={(v) => save("birthdate", "Birthday", v)} />
          <EditField key={`a${id}`} label="Address" value={picked.address ?? ""} onSave={(v) => save("address", "Address", v)} />
          <EditField key={`c${id}`} label="Contact number" type="tel" value={picked.contact_number ?? ""} onSave={(v) => save("contact_number", "Contact number", v)} />
          <b>In case of emergency</b>
          <EditField key={`en${id}`} label="Contact person" value={picked.emergency_name ?? ""} onSave={(v) => save("emergency_name", "Emergency contact person", v)} />
          <EditField key={`ec${id}`} label="Contact person's number" type="tel" value={picked.emergency_number ?? ""} onSave={(v) => save("emergency_number", "Emergency number", v)} />
          <button className="plain" onClick={() => setId(null)}>Back</button>
        </>
      ) : (
        <>
          <label className="field">Search a server<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          {list.filter((x) => x.name.toLowerCase().includes(search.toLowerCase())).map((x) => (
            <button key={x.id} className="plain" onClick={() => setId(x.id)}>{x.name}</button>
          ))}
        </>
      )}
      {toast && <div className={`toast ${toast.type}`} role="status"><span aria-hidden="true">✓</span>{toast.text}</div>}
    </section>
  );
}
