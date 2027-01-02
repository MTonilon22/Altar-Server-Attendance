import React, { useEffect, useState } from "react";
import { db } from "./api.js";

const time = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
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

const Phone = ({ n }) => (n ? <a href={`tel:${n}`}>📞 {n}</a> : <em>No number added</em>);

function ServerSearch() {
  const [code, setCode] = useState("");
  const [tried, setTried] = useState(false);
  const codeError = tried && !code.trim() ? "This field is required." : "";
  const [name, setName] = useState("");
  const nameError = !tried ? "" : !name.trim() ? "This field is required." : name.trim().length < 2 ? "Enter at least 2 letters." : "";
  const [rows, setRows] = useState(null);
  const [message, setMessage] = useState("");

  async function search(e) {
    e.preventDefault();
    setTried(true);
    if (!code.trim() || name.trim().length < 2) { setRows(null); setMessage(""); return; }
    e.preventDefault();
    setRows(null);
    setMessage("Searching…");
    const { data, error } = await db.rpc("server_search", { code, search: name.trim() });
    if (error) return setMessage(/wrong_code/.test(error.message) ? "Wrong secret code. Ask your admin." : "Could not load. Check your internet.");
    setRows(data);
    setMessage(data.length ? "" : "No server found with that name.");
  }

  return (
    <form className="card" noValidate onSubmit={search}>
      <label className={`field ${codeError ? "invalid" : ""}`}><span className="head"><span>Secret code</span><small role="alert">{codeError}</small></span><input type="password" value={code} onChange={(e) => setCode(e.target.value)} required /></label>
      <label className={`field ${nameError ? "invalid" : ""}`}><span className="head"><span>Server name</span><small role="alert">{nameError}</small></span><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} required /></label>
      <button>Search</button>
      {message && <p className="message" role="status">{message}</p>}
      {rows?.map((r) => (
        <article className="profile" key={r.name}>
          {r.photo ? <img className="face" src={r.photo} alt="" /> : <span className="face" aria-hidden="true">{r.name[0]}</span>}
          <h3>{r.name}</h3>
          <div className="stats">
            <p><strong>{r.total}</strong>Total served</p>
            <p><strong>{r.this_month}</strong>This month</p>
          </div>
          <p className="last">Last served: {r.last_served ? day(r.last_served) : "Not yet"}{r.last_time && <><br />{time(r.last_time)} Mass</>}</p>
          <div className="contact"><small>Contact number</small><Phone n={r.contact_number} /></div>
          <div className="contact urgent"><small>In case of emergency</small><span>{r.emergency_name || "Not added"}</span><Phone n={r.emergency_number} /></div>
        </article>
      ))}
    </form>
  );
}

export default function Directory() {
  const [view, setView] = useState("");
  const toggle = (v) => setView(view === v ? "" : v);

  return (
    <div className="directory">
      <button className="plain" aria-expanded={view === "served"} onClick={() => toggle("served")}>{view === "served" ? "Hide who served" : "View who served"}</button>
      {view === "served" && <div className="results"><WhoServed /></div>}
      <button className="plain" aria-expanded={view === "search"} onClick={() => toggle("search")}>{view === "search" ? "Hide server search" : "Emergency Contacts"}</button>
      {view === "search" && <div className="results"><ServerSearch /></div>}
    </div>
  );
}
