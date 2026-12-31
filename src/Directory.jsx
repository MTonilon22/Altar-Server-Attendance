import React, { useEffect, useState } from "react";
import { db } from "./api.js";

const time = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const SHOW_SEARCH = false; // change to true to bring back "Search an altar server"
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });

function WhoServed() {
  const [date, setDate] = useState(today());
  const [picked, setPicked] = useState("");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true; // ignore a slow answer for a date that was changed
    setRows(null);
    setError("");
    db.rpc("who_served_public", { day: date }).then(({ data, error }) => {
      if (!current) return;
      if (error) setError("Could not load. Check your internet.");
      else setRows(data);
    });
    return () => { current = false; };
  }, [date]);

  const times = [...new Set((rows ?? []).map((r) => r.mass_time))];
  const mass = times.includes(picked) ? picked : times[0] ?? "";
  const names = (rows ?? []).filter((r) => r.mass_time === mass && r.name);

  return (
    <>
      <section className="card filters">
        <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select aria-label="Mass time" value={mass} onChange={(e) => setPicked(e.target.value)} disabled={!times.length}>
          {times.length ? times.map((t) => <option key={t} value={t}>{time(t)}</option>) : <option value="">No Mass</option>}
        </select>
      </section>
      <section className="card">
        {error ? <p className="message">{error}</p> : !rows ? <p className="center">Loading…</p> : (
          <>
            <p className="total"><strong>{names.length}</strong>{names.length === 1 ? "server present" : "servers present"}</p>
            {!times.length && <p className="center">No Mass was scheduled on this date.</p>}
            {times.length > 0 && !names.length && <p className="center">No sign-ins for this Mass.</p>}
            <ol>{names.map((r) => (
              <li key={r.name}>{r.name}
                <small>{new Date(r.signed_at).toLocaleTimeString("en-US", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit" })}</small>
              </li>
            ))}</ol>
          </>
        )}
      </section>
    </>
  );
}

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

  if (!SHOW_SEARCH) return (
    <div className="directory">
      <button className="plain" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide who served" : "View who served"}</button>
      {open && <div className="results"><WhoServed /></div>}
    </div>
  );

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
