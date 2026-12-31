import React, { useState } from "react";
import { db } from "./api.js";

const time = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

export default function Directory() {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState("");
  const [code, setCode] = useState("");
  const [date, setDate] = useState(today());
  const [name, setName] = useState("");
  const [rows, setRows] = useState(null);
  const [message, setMessage] = useState("");

  function choose(v) { setView(v); setOpen(false); setRows(null); setMessage(""); }

  async function search(e) {
    e.preventDefault();
    setRows(null);
    setMessage("Searching…");
    const { data, error } = view === "served"
      ? await db.rpc("who_served", { code, day: date })
      : await db.rpc("server_profile", { code, search: name.trim() });
    if (error) return setMessage(/wrong_code/.test(error.message) ? "Wrong group code. Ask your admin." : "Could not load. Check your internet.");
    setRows(data);
    setMessage(data.length ? "" : "Nothing found.");
  }

  return (
    <div className="directory">
      <button className="plain" aria-expanded={open} onClick={() => setOpen(!open)}>☰ View records ▾</button>
      {open && (
        <div className="choices">
          <button className="plain" onClick={() => choose("served")}>Who served</button>
          <button className="plain" onClick={() => choose("profile")}>Search an altar server</button>
        </div>
      )}
      {view && (
        <form className="card" onSubmit={search}>
          <label className="field">Group code<input type="password" value={code} onChange={(e) => setCode(e.target.value)} required /></label>
          {view === "served"
            ? <label className="field">Date<input type="date" value={date} onChange={(e) => { setDate(e.target.value); setRows(null); }} required /></label>
            : <label className="field">Server name<input value={name} onChange={(e) => setName(e.target.value)} minLength={2} required /></label>}
          <button>{view === "served" ? "Show who served" : "Search"}</button>
          {message && <p className="message" role="status">{message}</p>}
          {view === "served" && rows?.length > 0 && [...new Set(rows.map((r) => r.mass_time))].map((t) => (
            <div className="entry" key={t}>
              <b>{time(t)} Mass</b>
              <ol>{rows.filter((r) => r.mass_time === t).map((r) => <li key={r.name}>{r.name}</li>)}</ol>
            </div>
          ))}
          {view === "profile" && rows?.map((r) => (
            <div className="entry" key={r.name}>
              <b>{r.name}</b>
              <p>Masses served: {r.total}<br />This month: {r.this_month}<br />Last served: {r.last_served ? day(r.last_served) : "Not yet"}</p>
            </div>
          ))}
          <button type="button" className="plain" onClick={() => choose("")}>Close</button>
        </form>
      )}
    </div>
  );
}
