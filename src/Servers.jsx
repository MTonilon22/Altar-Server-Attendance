import React, { useEffect, useState } from "react";
import { api, db } from "./api.js";
import { Avatar, shrink } from "./Photo.jsx";

const DAYS = 30; // no service for this long = inactive
const date = (d) => new Date(d).toLocaleDateString("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" });

function statusOf(s) {
  const last = s.attendance[0]?.signed_at;
  const since = Math.max(...[last, s.reactivated_at, s.created_at].filter(Boolean).map((d) => new Date(d).getTime()));
  return { last, active: !s.deactivated_at && Date.now() - since < DAYS * 86400000 };
}

export default function Servers() {
  const [list, setList] = useState([]);
  const [photos, setPhotos] = useState({});
  const [filter, setFilter] = useState("All");
  const [form, setForm] = useState({ first: "", last: "", photo: "" });
  const [tried, setTried] = useState(false);
  const [toast, setToast] = useState(null);
  const [ask, setAsk] = useState(null);

  const notify = (text, type = "ok") => setToast({ text, type });
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  async function load() {
    const { data, error } = await db.from("servers").select("*, attendance(signed_at)")
      .order("first_name")
      .order("signed_at", { referencedTable: "attendance", ascending: false })
      .limit(1, { referencedTable: "attendance" });
    if (error) return notify("Could not load the server list.", "error");
    setList(data.map((s) => ({ ...s, name: `${s.first_name} ${s.last_name}`, ...statusOf(s) })));
    setPhotos(await api("/api/photos").catch(() => ({})));
  }
  useEffect(() => { load(); }, []);

  async function pick(e, done) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try { await done(await shrink(file)); }
    catch { notify("That photo could not be saved. Please use a JPG or PNG image.", "error"); }
  }

  async function register(e) {
    e.preventDefault();
    setTried(true);
    const first = form.first.trim().replace(/\s+/g, " "), last = form.last.trim().replace(/\s+/g, " ");
    if (!first || !last) return;
    try {
      await api("/api/members", { first, last });
      if (form.photo) await api("/api/photos", { name: `${first} ${last}`, photo: form.photo });
      setForm({ first: "", last: "", photo: "" });
      setTried(false);
      notify(`${first} ${last} has been registered successfully.`);
    } catch (err) { notify(err.message, "error"); }
    load();
  }

  async function setActive(s, active) {
    const now = new Date().toISOString();
    const { error } = await db.from("servers")
      .update(active ? { deactivated_at: null, reactivated_at: now } : { deactivated_at: now })
      .eq("id", s.id);
    if (error) return notify("Nothing was changed. Please try again.", "error");
    notify(`${s.name} has been ${active ? "reactivated" : "deactivated"} successfully.`);
    load();
  }

  const shown = list.filter((s) => filter === "All" || s.active === (filter === "Active"));
  const count = (f) => (f === "All" ? list.length : list.filter((s) => s.active === (f === "Active")).length);
  const field = (key, text) => (
    <label className={`field ${tried && !form[key].trim() ? "invalid" : ""}`}>
      <span className="head">
        <span>{text}<i aria-hidden="true"> *</i></span>
        {tried && !form[key].trim() && <small role="alert">This field is required.</small>}
      </span>
      <input value={form[key]} placeholder={`Enter ${text.toLowerCase()}`} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  return (
    <section className="card">
      <b>Registered servers ({list.length})</b>
      <form noValidate onSubmit={register}>
        {field("first", "First name")}
        {field("last", "Last name")}
        <label className="addphoto">
          <Avatar src={form.photo} />
          <span>{form.photo ? "Change photo" : "Add photo (optional)"}</span>
          <input type="file" accept="image/*" onChange={(e) => pick(e, (photo) => setForm((f) => ({ ...f, photo })))} />
        </label>
        <button>Register</button>
      </form>

      <div className="status-filter">
        {["All", "Active", "Inactive"].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} ({count(f)})</button>
        ))}
      </div>
      {shown.length === 0 && <p className="center">No servers here.</p>}
      <ul className="members">
        {shown.map((s) => (
          <li key={s.id}>
            <Avatar src={photos[s.name]} />
            <div>
              <span>{s.name}</span>
              <small><b className={s.active ? "on" : "off"}>{s.active ? "Active" : "Inactive"}</b> {s.last ? `Last served ${date(s.last)}` : "Not served yet"}</small>
              <label>
                {photos[s.name] ? "Edit photo" : "Add photo"}
                <input type="file" accept="image/*" aria-label={`Photo for ${s.name}`}
                  onChange={(e) => pick(e, async (photo) => { setPhotos(await api("/api/photos", { name: s.name, photo })); notify(`Photo for ${s.name} has been saved successfully.`); })} />
              </label>
            </div>
            <button onClick={() => (s.active ? setAsk(s) : setActive(s, true))}>{s.active ? "Deactivate" : "Reactivate"}</button>
          </li>
        ))}
      </ul>

      {ask && (
        <div className="overlay top" onClick={() => setAsk(null)}>
          <div className="card modal center" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>Deactivate Server?</h3>
            <p>{ask.name} will not be able to sign in. Their records are kept, and you can reactivate them anytime.</p>
            <div className="actions">
              <button className="plain" onClick={() => setAsk(null)}>Cancel</button>
              <button className="danger" onClick={() => { setActive(ask, false); setAsk(null); }}>Deactivate</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className={`toast ${toast.type}`} role="status"><span aria-hidden="true">✓</span>{toast.text}</div>}
    </section>
  );
}
