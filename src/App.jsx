import { useStayLoggedIn, logOut } from "./session.js";
import Servers from "./Servers.jsx";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import QRCode from "qrcode";
import "@fontsource/lexend/400.css";
import "@fontsource/lexend/600.css";
import "@fontsource/lexend/700.css";
import "./style.css";
import { api } from "./api.js";
import Directory from "./Directory.jsx";
import Profiles from "./Profiles.jsx";
import { Avatar, shrink } from "./Photo.jsx";
import { parseSchedule } from "./csv.js";
import Leaderboards from "./Leaderboards.jsx";

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
const label = (t) => {
  const [h, m] = t.split(":");
  return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
};
const pretty = (d) =>
  new Date(`${d}T12:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

const Head = ({ text, error }) => (
  <span className="head">
    <span>
      {text}
      <i aria-hidden="true"> *</i>
    </span>
    {error && <small role="alert">{error}</small>}
  </span>
);

function Field({ text, tried, value, onChange, ...props }) {
  const error = tried && !value.trim() ? "This field is required." : "";
  return (
    <label className={`field ${error ? "invalid" : ""}`}>
      <Head text={text} error={error} />
      <input
        {...props}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-required="true"
        aria-invalid={!!error}
      />
    </label>
  );
}

function SignIn() {
  const [tried, setTried] = useState(false);
  const [toast, notify] = useToast();
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [mass, setMass] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [day, setDay] = useState(null);

  useEffect(() => {
    const load = () =>
      api("/api/today")
        .then(setDay)
        .catch(() => setMessage("Cannot reach the laptop. Check the wifi."));
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    if (!first.trim() || !last.trim() || !day.open.includes(mass)) return;
    setBusy(true);
    try {
      const { message: reply } = await api("/api/sign", { first, last, mass });
      if (reply.includes("already"))
        notify(
          `${first.trim()} ${last.trim()}, you are already signed in for the ${mass} Mass.`,
        );
      else
        notify(
          `Successfully signed in! Thank you, ${first.trim()} ${last.trim()}. Your attendance for the ${mass} Mass has been recorded.`,
        );
      setFirst("");
      setLast("");
      setTried(false);
    } catch (err) {
      notify(
        err instanceof TypeError
          ? "Cannot reach the laptop. Please check that you are on the church wifi."
          : err.message.startsWith("Name not found")
            ? "This name is not registered. Please check the spelling or contact the admin."
            : err.message,
        "error",
      );
    }
    setBusy(false);
  }

  if (!day) return <p className="card center">{message || "Loading…"}</p>;
  if (!day.masses.length)
    return (
      <div className="card center">
        <p className="day">{pretty(day.date)}</p>
        <p>No Mass is scheduled today.</p>
        {day.next && <p>Next schedule: {pretty(day.next)}</p>}
      </div>
    );

  return (
    <form className="card" noValidate onSubmit={submit}>
      <p className="day">{pretty(day.date)}</p>
      <Field
        text="First name"
        tried={tried}
        value={first}
        onChange={setFirst}
        placeholder="Enter your first name"
      />
      <Field
        text="Last name"
        tried={tried}
        value={last}
        onChange={setLast}
        placeholder="Enter your last name"
      />
      <fieldset className={tried && !day.open.includes(mass) ? "invalid" : ""}>
        <legend>
          <Head
            text="Which Mass are you serving?"
            error={
              tried && !day.open.includes(mass) ? "Please select a Mass." : ""
            }
          />
        </legend>
        {day.masses.map((m) => (
          <label key={m}>
            <input
              type="radio"
              name="mass"
              value={m}
              checked={mass === m && day.open.includes(m)}
              disabled={!day.open.includes(m)}
              onChange={() => setMass(m)}
            />
            <span>
              {m}
              <small>{day.status[m]}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <button disabled={busy || !day.open.length}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {toast}
    </form>
  );
}

function Leader() {
  const [date, setDate] = useState(today());
  const [picked, setMass] = useState("");
  const [all, setAll] = useState([]);
  const [times, setTimes] = useState({});
  const [qr, setQr] = useState("");
  const [link, setLink] = useState("");

  useEffect(() => {
    api("/api/info").then(async ({ url }) => {
      setLink(url);
      setQr(await QRCode.toDataURL(url, { width: 300 }));
    });
  }, []);

  useEffect(() => {
    const load = () => {
      api(`/api/list?date=${date}`)
        .then(setAll)
        .catch(() => {});
      api("/api/schedule")
        .then(setTimes)
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [date]);

  const masses = [
    ...new Set([...(times[date] ?? []).map(label), ...all.map((r) => r.mass)]),
  ];
  const mass = masses.includes(picked) ? picked : (masses[0] ?? "");
  const rows = all.filter((r) => r.mass === mass);

  return (
    <>
      <section className="card filters">
        <input
          type="date"
          aria-label="Date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <select
          aria-label="Mass"
          value={mass}
          onChange={(e) => setMass(e.target.value)}
        >
          {masses.length ? (
            masses.map((m) => <option key={m}>{m}</option>)
          ) : (
            <option value="">No Mass scheduled</option>
          )}
        </select>
      </section>
      <section className="card">
        <p className="total">
          <strong>{rows.length}</strong>servers present
        </p>
        {rows.length === 0 && (
          <p className="center">No sign-ins yet for this Mass.</p>
        )}
        <ol>
          {rows.map((r) => (
            <li key={r.name}>
              {r.name}
              <small>{r.time}</small>
            </li>
          ))}
        </ol>
      </section>
      <section className="card center">
        <b>Scan to sign in</b>
        {qr && <img src={qr} alt="QR code for signing in" />}
        {link}
      </section>
    </>
  );
}

function useConfirm() {
  const [box, ask] = useState(null); // { title, text, yes, run }
  const view = box && (
    <div className="overlay top" onClick={() => ask(null)}>
      <div
        className="card modal center"
        role="alertdialog"
        aria-modal="true"
        aria-label={box.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`warn ${box.tone ?? ""}`} aria-hidden="true">
          {box.tone ? "⬆" : "!"}
        </div>
        <h3>{box.title}</h3>
        <p>{box.text}</p>
        <div className="actions">
          <button className="plain" autoFocus onClick={() => ask(null)}>
            Cancel
          </button>
          <button
            className={box.tone ?? "danger"}
            onClick={() => {
              ask(null);
              box.run();
            }}
          >
            {box.yes}
          </button>
        </div>
      </div>
    </div>
  );
  return [view, ask];
}

const Icon = ({ d }) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

function Members() {
  const [confirmBox, ask] = useConfirm();
  const [list, setList] = useState([]);
  const [photos, setPhotos] = useState({});
  const [photo, setPhoto] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [tried, setTried] = useState(false);
  const [toast, notify] = useToast();

  useEffect(() => {
    api("/api/members")
      .then(setList)
      .catch((e) =>
        notify(`Could not load the server list. ${e.message}`, "error"),
      );
  }, []);

  useEffect(() => {
    api("/api/photos")
      .then(setPhotos)
      .catch(() => {});
  }, []);

  async function pick(e, done) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      await done(await shrink(file));
    } catch {
      notify(
        "That photo could not be read. Please use a JPG or PNG image.",
        "error",
      );
    }
  }

  async function savePhoto(name, data) {
    try {
      setPhotos(await api("/api/photos", { name, photo: data }));
      notify(`Photo for ${name} has been saved successfully.`);
    } catch (e) {
      notify(`The photo was not saved. ${e.message}`, "error");
    }
  }

  async function change(body) {
    try {
      const updated = await api("/api/members", body);
      setList(updated);
      notify(
        body.remove
          ? `${body.remove} has been removed successfully.`
          : `${body.first} ${body.last} has been registered successfully.`,
      );
      if (!body.remove) {
        const typed = `${body.first} ${body.last}`
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        const name = updated.find((n) => n.toLowerCase() === typed);
        if (photo && name) setPhotos(await api("/api/photos", { name, photo }));
        setFirst("");
        setLast("");
        setPhoto("");
        setTried(false);
      }
    } catch (e) {
      notify(
        e instanceof TypeError
          ? "Cannot reach the laptop. Nothing was changed."
          : e.message,
        "error",
      );
    }
  }

  return (
    <section className="card">
      <b>Registered servers ({list.length})</b>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (first.trim() && last.trim()) change({ first, last });
        }}
      >
        <Field
          text="First name"
          tried={tried}
          value={first}
          onChange={setFirst}
          placeholder="Enter first name"
        />
        <Field
          text="Last name"
          tried={tried}
          value={last}
          onChange={setLast}
          placeholder="Enter last name"
        />
        {photo ? (
          <div className="preview">
            <Avatar src={photo} />
            <span>Photo selected</span>
            <label className="iconbtn" title="Change photo">
              <Icon d="M4 16L15 5l4 4L8 20H4v-4zM12 8l4 4M11 20h9" />
              <input
                type="file"
                accept="image/*"
                aria-label="Change photo"
                onChange={(e) => pick(e, setPhoto)}
              />
            </label>
            <button
              type="button"
              className="iconbtn del"
              title="Delete photo"
              aria-label="Delete photo"
              onClick={() => {
                setPhoto("");
                notify("The selected photo has been removed successfully.");
              }}
            >
              <Icon d="M4 7h16M9 7V4h6v3M6 7v12a2 2 0 002 2h8a2 2 0 002-2V7M10 11v6M14 11v6" />
            </button>
          </div>
        ) : (
          <label className="addphoto">
            <Avatar />
            <span>Add photo (optional)</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => pick(e, setPhoto)}
            />
          </label>
        )}
        <button>Register</button>
      </form>
      {toast}
      {confirmBox}
      <ol className="people">
        {list.map((n) => (
          <li key={n}>
            <Avatar src={photos[n]} />
            <div className="who">
              <span>{n}</span>
              <div className="tools">
                <label className="tool">
                  <Icon
                    d={
                      photos[n]
                        ? "M4 16L15 5l4 4L8 20H4v-4zM12 8l4 4M11 20h9"
                        : "M12 5v14M5 12h14"
                    }
                  />{" "}
                  {photos[n] ? "Edit" : "Add"} photo
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={`Photo for ${n}`}
                    onChange={(e) => pick(e, (d) => savePhoto(n, d))}
                  />
                </label>
              </div>
            </div>
            <button
              className="remove"
              onClick={() =>
                ask({
                  title: "Remove Server?",
                  text: `Are you sure you want to remove ${n}? You can register them again anytime.`,
                  yes: "Remove",
                  run: () => change({ remove: n }),
                })
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

const iso = (d) => d.toLocaleDateString("en-CA");
const between = (a, b) => {
  const [from, to] = [a, b].sort(),
    list = [];
  for (
    const d = new Date(`${from}T12:00`);
    iso(d) <= to;
    d.setDate(d.getDate() + 1)
  )
    list.push(iso(d));
  return list;
};

function useToast() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const view = toast && (
    <div className={`toast ${toast.type}`} role="status">
      <span aria-hidden="true">{toast.type === "ok" ? "✓" : "!"}</span>
      {toast.text}
    </div>
  );
  return [view, (text, type = "ok") => setToast({ text, type })];
}

function Schedule() {
  const [toast, notify] = useToast();
  const [confirmBox, ask] = useConfirm();
  const [all, setAll] = useState({});
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12),
  );
  const [mode, setMode] = useState("day");
  const [start, setStart] = useState("");
  const [dates, setDates] = useState([]); // modal is open when not empty
  const [time, setTime] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => {
    api("/api/schedule")
      .then(setAll)
      .catch((e) =>
        notify(`Could not load the schedule. ${e.message}`, "error"),
      );
  }, []);

  function tap(d) {
    if (mode === "day") setDates([d]);
    else if (!start) setStart(d);
    else {
      setDates(between(start, d));
      setStart("");
    }
  }
  const close = () => {
    setDates([]);
    setTime("");
    setTried(false);
  };

  async function change(body) {
    const where = dates.length > 1 ? `${dates.length} days` : pretty(dates[0]);
    const added = body.times?.[0];
    if (added && dates.length === 1 && all[dates[0]]?.includes(added))
      return notify(
        `The ${label(added)} Mass is already scheduled on ${where}.`,
        "error",
      );
    try {
      setAll(await api("/api/schedule", { dates, ...body }));
      setTime("");
      setTried(false);
      if (added)
        notify(
          `Mass schedule has been added successfully. (${label(added)}, ${where})`,
        );
      else if (body.remove)
        notify(`The ${label(body.remove)} Mass has been removed successfully.`);
      else notify(`All Masses for ${where} have been cleared successfully.`);
    } catch (e) {
      notify(`The schedule was not saved. ${e.message}`, "error");
    }
  }

  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = ""; // lets the same file be chosen again
    if (!file) return;
    if (!/\.csv$/i.test(file.name))
      return notify(
        "Please choose a .csv file. In Excel or Google Sheets, save or download it as CSV.",
        "error",
      );
    const { entries, invalid, past } = parseSchedule(
      await file.text(),
      today(),
    );
    const notes = [
      past && `${past} past date(s) skipped`,
      invalid && `${invalid} unreadable entry(ies) skipped`,
    ].filter(Boolean);
    if (!entries.length)
      return notify(
        `No Masses were added. ${notes.join(", ") || "The file has no schedules."}`,
        "error",
      );
    const days = entries.map((x) => x.date).sort();
    ask({
      title: "Import Mass Schedule?",
      text: `${entries.length} Mass(es) found, from ${pretty(days[0])} to ${pretty(days[days.length - 1])}. Masses already on the calendar will be skipped.`,
      yes: "Import",
      tone: "go",
      run: async () => {
        try {
          const r = await api("/api/import", { entries });
          setAll(r.schedule);
          const [yy, mm] = days[0].split("-");
          setMonth(new Date(+yy, mm - 1, 1, 12));
          if (r.skipped)
            notes.unshift(`${r.skipped} already scheduled skipped`);
          const extra = notes.length ? ` (${notes.join(", ")})` : "";
          notify(
            r.added
              ? `${r.added} Mass schedule(s) have been added successfully.${extra}`
              : `0 Masses added. Everything valid in the file is already scheduled.${extra}`,
          );
        } catch (err) {
          notify(`Import failed. ${err.message}`, "error");
        }
      },
    });
  }

  const y = month.getFullYear(),
    m = month.getMonth();
  const blanks = new Date(y, m, 1).getDay();
  const count = new Date(y, m + 1, 0).getDate();
  const move = (n) => setMonth(new Date(y, m + n, 1, 12));
  const single = dates.length === 1 ? (all[dates[0]] ?? []) : [];

  return (
    <section className="card">
      <div className="modes">
        {[
          ["day", "Specific day"],
          ["range", "Date range"],
        ].map(([v, t]) => (
          <button
            key={v}
            aria-pressed={mode === v}
            onClick={() => {
              setMode(v);
              setStart("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="month">
        <button aria-label="Previous month" onClick={() => move(-1)}>
          ‹
        </button>
        <b>
          {month.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
          })}
        </b>
        <button aria-label="Next month" onClick={() => move(1)}>
          ›
        </button>
      </div>
      <p className="center">
        {mode === "day"
          ? "Tap a day to set its Masses."
          : start
            ? "Now tap the last day."
            : "Tap the first day."}
      </p>
      <p className="center hint">
        A gold badge shows how many Masses a day has.
      </p>
      <div className="grid">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((w) => (
          <b key={w}>{w}</b>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`b${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const d = iso(new Date(y, m, i + 1, 12)),
            n = all[d]?.length;
          return (
            <button
              key={d}
              disabled={d < today()}
              aria-label={`${pretty(d)}, ${n ?? 0} Masses`}
              className={[
                n && "has",
                d === start && "start",
                d === today() && "now",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => tap(d)}
            >
              {i + 1}
              {n && <small>{n}</small>}
            </button>
          );
        })}
      </div>

      <div className="import">
        <label className="upload">
          ⬆ Import CSV file
          <input type="file" accept=".csv,text/csv" onChange={importFile} />
        </label>
        <a
          download="mass-schedule.csv"
          href={`data:text/csv,${encodeURIComponent("Date,Time\n2027-01-03,9:00 AM\n2027-01-03,3:00 PM\n2027-01-03,6:00 PM\n")}`}
        >
          Download a sample file
        </a>
      </div>

      {dates.length > 0 && (
        <div className="overlay" onClick={close}>
          <div
            className="card modal"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="day">
              {pretty(dates[0])}
              {dates.length > 1 && (
                <>
                  <br />
                  to {pretty(dates[dates.length - 1])} ({dates.length} days)
                </>
              )}
            </p>
            <div className="chips">
              {single.map((t) => (
                <button
                  className="chip"
                  key={t}
                  aria-label={`Remove ${label(t)}`}
                  onClick={() =>
                    ask({
                      title: "Remove Mass Schedule?",
                      text: `Are you sure you want to remove the ${label(t)} Mass? You can add it back anytime.`,
                      yes: "Remove",
                      run: () => change({ remove: t }),
                    })
                  }
                >
                  {label(t)} ✕
                </button>
              ))}
            </div>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                setTried(true);
                if (time) change({ times: [time] });
              }}
            >
              <Field
                text="Mass time"
                type="time"
                tried={tried}
                value={time}
                onChange={setTime}
              />
              <button>Add Mass</button>
            </form>
            <button
              className="plain"
              onClick={() =>
                dates.some((d) => all[d])
                  ? ask({
                      title: "Remove All Mass Schedules?",
                      text: `Are you sure you want to remove every Mass on ${dates.length > 1 ? `these ${dates.length} days` : pretty(dates[0])}? You can add them back anytime.`,
                      yes: "Remove all",
                      run: () => change({ clear: true }),
                    })
                  : notify(
                      "There are no Masses to remove on the selected date.",
                      "error",
                    )
              }
            >
              Clear all Masses
            </button>
            <button className="plain" onClick={close}>
              Done
            </button>
          </div>
        </div>
      )}
      {toast}
      {confirmBox}
    </section>
  );
}

function Admin() {
  const [value, setValue] = useState("");
  const [email, setEmail] = useState("");
  const [ok, setOk] = useState(false);
  const [tried, setTried] = useState(false);
  const [tab, setTab] = useState(
    () => sessionStorage.getItem("tab") || "Attendance",
  );
  useStayLoggedIn(setOk, tab);
  const [toast, notify] = useToast();

  async function login(e) {
    e.preventDefault();
    setTried(true);
    if (!email.trim() || !value.trim()) return;

    try {
      await api("/api/login", { email: email.trim(), password: value });
      setOk(true);
      notify("You have logged in successfully.");
    } catch (err) {
      notify(
        err instanceof TypeError
          ? "Cannot reach the laptop. Please try again."
          : "Wrong email or password. Please try again.",
        "error",
      );
    }
  }

  if (!ok)
    return (
      <>
        {toast}
        <form className="card" noValidate onSubmit={login}>
          <Field
            text="Admin email"
            type="email"
            tried={tried}
            value={email}
            onChange={setEmail}
            placeholder="Enter admin email"
          />
          <Field
            text="Admin password"
            type="password"
            tried={tried}
            value={value}
            onChange={setValue}
            placeholder="Enter admin password"
          />
          <button>Log in</button>
        </form>
      </>
    );
  return (
    <>
      {toast}
      <button className="plain logout" onClick={logOut}>
        Log out
      </button>
      <nav>
        {["Attendance", "Schedule", "Servers", "Leaderboards", "Profiles"].map(
          (t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ),
        )}
      </nav>
      {tab === "Attendance" ? (
        <Leader />
      ) : tab === "Profiles" ? (
        <Profiles />
      ) : tab === "Schedule" ? (
        <Schedule />
      ) : tab === "Leaderboards" ? (
        <Leaderboards api={api} />
      ) : (
        <Servers />
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(
  <>
    <header>
      <img src="/knights-192.png" alt="" />
      <h1>SPC Knights</h1>
    </header>
    <main>
      {location.pathname === "/admin" ? (
        <Admin />
      ) : (
        <>
          <SignIn />
          <Directory />
        </>
      )}
    </main>
  </>,
);
