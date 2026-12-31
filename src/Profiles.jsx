import React, { useEffect, useState } from "react";
import { db } from "./api.js";

const age = (b) => {
  if (!b) return "—";
  const now = new Date(), born = new Date(`${b}T12:00`);
  const had = now.getMonth() > born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() >= born.getDate());
  return now.getFullYear() - born.getFullYear() - (had ? 0 : 1);
};

export default function Profiles() {
  const [list, setList] = useState([]);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState(null);
  const [message, setMessage] = useState("");

  const load = async () => {
    const { data, error } = await db.from("servers").select("*, attendance(count)").order("first_name");
    if (error) setMessage("Could not load the profiles.");
    else setList(data);
  };
  useEffect(() => { load(); }, []);

  async function save(e) {
    e.preventDefault();
    const { error } = await db.from("servers")
      .update({ birthdate: picked.birthdate || null, address: picked.address?.trim() || null })
      .eq("id", picked.id);
    setMessage(error ? "The profile was not saved. Please try again." : "Profile has been saved successfully.");
    if (!error) load();
  }

  const shown = list.filter((s) => `${s.first_name} ${s.last_name}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <section className="card">
      {picked ? (
        <form onSubmit={save}>
          <p className="day">{picked.first_name} {picked.last_name}</p>
          <p>Age: <b>{age(picked.birthdate)}</b><br />Masses served: <b>{picked.attendance[0].count}</b></p>
          <label className="field">Birthday<input type="date" max={new Date().toLocaleDateString("en-CA")} value={picked.birthdate ?? ""} onChange={(e) => setPicked({ ...picked, birthdate: e.target.value })} /></label>
          <label className="field">Address<input value={picked.address ?? ""} maxLength={200} onChange={(e) => setPicked({ ...picked, address: e.target.value })} /></label>
          <button>Save profile</button>
          <button type="button" className="plain" onClick={() => { setPicked(null); setMessage(""); }}>Back</button>
        </form>
      ) : (
        <>
          <label className="field">Search a server<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          {shown.map((s) => <button key={s.id} className="plain" onClick={() => setPicked(s)}>{s.first_name} {s.last_name}</button>)}
          {shown.length === 0 && <p>No servers found.</p>}
        </>
      )}
      {message && <p className="message" role="status">{message}</p>}
    </section>
  );
}
