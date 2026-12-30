import React, { useEffect, useState } from "react";
import { range, stats } from "./stats.js";
import { Avatar } from "./Photo.jsx";

const show = (d, o) => new Date(`${d}T12:00`).toLocaleDateString("en-US", o);

const names = { week: "Weekly", month: "Monthly", year: "Yearly" };

export default function Leaderboards({ api }) {
  const [data, setData] = useState(null);
  const [photos, setPhotos] = useState({});
  useEffect(() => {
    api("/api/photos")
      .then(setPhotos)
      .catch(() => {});
  }, []);
  const [period, setPeriod] = useState("week");
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(0);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    Promise.all([api("/api/members"), api("/api/list"), api("/api/schedule")])
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (!data) return <p className="card center">{error || "Loading…"}</p>;
  const dates = range(period, offset);
  const s = stats(...data, dates);
  const title =
    period === "year"
      ? dates[0].slice(0, 4)
      : period === "month"
        ? show(dates[0], { month: "long", year: "numeric" })
        : `${show(dates[0], { month: "short", day: "numeric" })} – ${show(dates[1], { month: "short", day: "numeric", year: "numeric" })}`;

  const boards = [
    [
      "Early birds",
      s.early,
      (p) => `${p.early}× early`,
      "No early sign-ins yet.",
    ],
    ["Most active", s.active, (p) => `${p.served} served`, "No sign-ins yet."],
    ["Absences", s.absent, (p) => `${p.absent} missed`, "No absences."],
  ];
  const [name, list, detail, empty] = boards[tab];

  return (
    <div className="lb">
      <h2>Leaderboards</h2>
      <div className="pills">
        {boards.map(([n], i) => (
          <button key={n} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {n}
          </button>
        ))}
      </div>
      <div className="period">
        <button
          aria-haspopup="true"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          📅 {names[period]} ▾
        </button>
        {menu && (
          <>
            <div className="backdrop" onClick={() => setMenu(false)} />
            <div className="menu">
              {Object.entries(names).map(([v, t]) => (
                <button
                  key={v}
                  aria-pressed={period === v}
                  onClick={() => {
                    setPeriod(v);
                    setOffset(0);
                    setMenu(false);
                  }}
                >
                  {t}
                  {period === v && " ✓"}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="when">
        <button aria-label="Previous" onClick={() => setOffset(offset - 1)}>
          ‹
        </button>
        <b>{title}</b>
        <button aria-label="Next" onClick={() => setOffset(offset + 1)}>
          ›
        </button>
      </div>

      {list.length === 0 ? (
        <p className="center">{empty}</p>
      ) : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) =>
              list[i] ? (
                <div className={`place p${i + 1}`} key={list[i].name}>
                  <span className="rank">
                    {i === 0 && tab !== 2 ? "👑" : i + 1}
                  </span>
                  <Avatar src={photos[list[i].name]} />
                  <b>{list[i].name}</b>
                  <em>{detail(list[i])}</em>
                </div>
              ) : (
                <div className="place" key={i} />
              ),
            )}
          </div>
          <ol className="rows">
            {list.slice(3).map((p, i) => (
              <li key={p.name}>
                <b>{i + 4}</b>
                <Avatar src={photos[p.name]} />
                <span>{p.name}</span>
                <em>{detail(p)}</em>
              </li>
            ))}
          </ol>
        </>
      )}

      <div className="totals" aria-label={name}>
        <p>
          <strong>{s.served}</strong>Masses served
        </p>
        <p>
          <strong>{s.scheduled}</strong>Masses scheduled
        </p>
      </div>
    </div>
  );
}
