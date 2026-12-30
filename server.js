import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, "dist");
const FILE = path.join(root, "attendance.json");
const PORT = 8000;
// to set your password, put it in admin-password.txt (updates will not overwrite it)
const PASSWORD_FILE = path.join(root, "admin-password.txt");
const ADMIN_PASSWORD = (fs.existsSync(PASSWORD_FILE) && fs.readFileSync(PASSWORD_FILE, "utf8").trim()) || "change-me";
const MEMBERS = path.join(root, "members.json");
const members = () => (fs.existsSync(MEMBERS) ? JSON.parse(fs.readFileSync(MEMBERS, "utf8")) : []);
const clean = (v) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
const PHOTOS = path.join(root, "photos.json");
const photos = () => (fs.existsSync(PHOTOS) ? JSON.parse(fs.readFileSync(PHOTOS, "utf8")) : {});
const SCHEDULE = path.join(root, "schedule.json");
const schedule = () => (fs.existsSync(SCHEDULE) ? JSON.parse(fs.readFileSync(SCHEDULE, "utf8")) : {});
const label = (t) => { const [h, m] = t.split(":"); return `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`; };
const today = () => new Date().toLocaleDateString("en-CA");
const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : []);

const ip = Object.values(os.networkInterfaces()).flat()
  .find((n) => n.family === "IPv4" && !n.internal)?.address ?? "localhost";

function send(res, code, data) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const isLaptop = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);

  if (url.pathname === "/api/today") {
    const all = schedule(), date = today();
    const next = Object.keys(all).sort().find((d) => d > date);
    return send(res, 200, { date, masses: (all[date] ?? []).map(label), next: next ?? "" });
  }

  if (url.pathname === "/api/sign" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 2000) req.destroy(); });
    req.on("end", () => {
      let typed, mass;
      try {
        const input = JSON.parse(body);
        typed = `${clean(input.first)} ${clean(input.last)}`;
        mass = input.mass;
      } catch { return send(res, 400, { message: "Please try again." }); }
      if (!(schedule()[today()] ?? []).map(label).includes(mass))
        return send(res, 400, { message: "Please choose one of today's Masses." });
      const name = members().find((n) => n.toLowerCase() === typed.toLowerCase());
      if (!name)
        return send(res, 404, { message: "Name not found. Check the spelling or ask the admin to register you." });
      const now = new Date();
      const date = now.toLocaleDateString("en-CA");
      const rows = load();
      if (rows.some((r) => r.date === date && r.mass === mass && r.name.toLowerCase() === name.toLowerCase()))
        return send(res, 200, { message: `${name}, you are already on the list.` });
      rows.push({ date, mass, name, time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) });
      fs.writeFileSync(FILE, JSON.stringify(rows, null, 1));
      send(res, 200, { message: `Thank you, ${name}. You are signed in for the ${mass} Mass.` });
    });
    return;
  }

  if (url.pathname.startsWith("/api/")) {
    if (!isLaptop) return send(res, 403, { message: "Leader's laptop only." });
    if (req.headers["x-password"] !== encodeURIComponent(ADMIN_PASSWORD))
      return send(res, 401, { message: "Wrong password." });
    if (url.pathname === "/api/members") {
      if (req.method !== "POST") return send(res, 200, members());
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 2000) req.destroy(); });
      req.on("end", () => {
        let input;
        try { input = JSON.parse(body); } catch { return send(res, 400, { message: "Please try again." }); }
        let list = members();
        if (input.remove) {
          list = list.filter((n) => n !== input.remove);
          const saved = photos();
          delete saved[input.remove];
          fs.writeFileSync(PHOTOS, JSON.stringify(saved));
        }
        else {
          const first = clean(input.first), last = clean(input.last);
          if (!first || !last) return send(res, 400, { message: "Enter both first and last name." });
          const name = `${first} ${last}`;
          if (list.some((n) => n.toLowerCase() === name.toLowerCase()))
            return send(res, 400, { message: `${name} is already registered.` });
          list = [...list, name].sort((a, b) => a.localeCompare(b));
        }
        fs.writeFileSync(MEMBERS, JSON.stringify(list, null, 1));
        send(res, 200, list);
      });
      return;
    }
    if (url.pathname === "/api/schedule") {
      if (req.method !== "POST") return send(res, 200, schedule());
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 20000) req.destroy(); });
      req.on("end", () => {
        let input;
        try { input = JSON.parse(body); } catch { return send(res, 400, { message: "Please try again." }); }
        const { dates, times = [], remove, clear } = input;
        if (!Array.isArray(dates) || !dates.length || dates.length > 366 || !dates.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
          return send(res, 400, { message: "Select up to one year of dates." });
        if (!Array.isArray(times) || !times.every((t) => /^\d{2}:\d{2}$/.test(t)))
          return send(res, 400, { message: "Check the Mass time." });
        const all = schedule();
        for (const d of dates) {
          const next = clear ? [] : [...new Set([...(all[d] ?? []), ...times])].filter((t) => t !== remove).sort();
          if (next.length) all[d] = next; else delete all[d];
        }
        fs.writeFileSync(SCHEDULE, JSON.stringify(all, null, 1));
        send(res, 200, all);
      });
      return;
    }
    if (url.pathname === "/api/import" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 500000) req.destroy(); });
      req.on("end", () => {
        let entries;
        try { entries = JSON.parse(body).entries; } catch { entries = null; }
        const valid = (e) => /^\d{4}-\d{2}-\d{2}$/.test(e?.date) && /^\d{2}:\d{2}$/.test(e?.time);
        if (!Array.isArray(entries) || !entries.every(valid)) return send(res, 400, { message: "The file could not be read." });
        const all = schedule();
        let added = 0, skipped = 0;
        for (const { date, time } of entries) {
          const list = all[date] ?? [];
          if (list.includes(time)) skipped++;
          else { all[date] = [...list, time].sort(); added++; }
        }
        fs.writeFileSync(SCHEDULE, JSON.stringify(all, null, 1));
        send(res, 200, { schedule: all, added, skipped });
      });
      return;
    }
    if (url.pathname === "/api/photos") {
      if (req.method !== "POST") return send(res, 200, photos());
      let body = "";
      req.on("data", (c) => { body += c; if (body.length > 300000) req.destroy(); });
      req.on("end", () => {
        let input;
        try { input = JSON.parse(body); } catch { input = {}; }
        const { name, photo, remove } = input;
        if (remove) {
          const rest = photos();
          delete rest[name];
          fs.writeFileSync(PHOTOS, JSON.stringify(rest));
          return send(res, 200, rest);
        }
        if (!members().includes(name) || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))
          return send(res, 400, { message: "The photo could not be saved." });
        const saved = { ...photos(), [name]: photo };
        fs.writeFileSync(PHOTOS, JSON.stringify(saved));
        send(res, 200, saved);
      });
      return;
    }
    if (url.pathname === "/api/info") return send(res, 200, { url: `http://${ip}:${PORT}` });
    const q = url.searchParams;
    return send(res, 200, load().filter((r) => !q.get("date") || r.date === q.get("date")));
  }

  // serve the built React app
  let file = path.join(dist, path.normalize(url.pathname));
  if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
    file = path.join(dist, "index.html");
  const types = { ".woff2": "font/woff2", ".woff": "font/woff", ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8" };
  res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, "0.0.0.0", () => console.log(`Open the admin page: http://localhost:${PORT}/admin`));
