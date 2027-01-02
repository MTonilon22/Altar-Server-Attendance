import React, { useState } from "react";
import "@fontsource/noto-serif/400.css";
import "@fontsource/noto-serif/700.css";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/700.css";
import "@fontsource/lobster-two/700-italic.css";

const periods = { week: "Week", month: "Month", year: "Year" };
const places = ["First Place", "Second Place", "Third Place"];
const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

const SERIF = '"Noto Serif", serif', SANS = "Montserrat, sans-serif", SCRIPT = '"Lobster Two", cursive';

export async function draw({ name, rank, category, period, dates }) {
  const W = 1754, H = 1240; // A4 landscape
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  await Promise.all([`700 40px ${SERIF}`, `400 40px ${SERIF}`, `400 40px ${SANS}`, `700 40px ${SANS}`, `italic 700 40px ${SCRIPT}`].map((f) => document.fonts.load(f)));

  const bg = c.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 1000);
  bg.addColorStop(0, "#fffdf6"); bg.addColorStop(1, "#f8e7b8");
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.strokeStyle = "#8f0007"; c.lineWidth = 36; c.strokeRect(30, 30, W - 60, H - 60);
  c.strokeStyle = "#c9a227"; c.lineWidth = 6; c.strokeRect(80, 80, W - 160, H - 160);
  c.drawImage(await load("/knights-512.png"), 120, 120, 170, 170);

  const ink = "#361c06";
  c.textAlign = "center";
  const line = (text, y, size, font, weight = "400", color = ink) => {
    do c.font = `${weight} ${size}px ${font}`;
    while (c.measureText(text).width > W - 300 && --size > 18); // shrink long text to fit
    c.fillStyle = color; c.fillText(text, W / 2, y);
  };
  line("CERTIFICATE", 270, 140, SERIF, "700");
  line("OF APPRECIATION", 348, 56, SERIF);
  line("The Cebu Archdiocesan Shrine of Saint Pedro Calungsod", 430, 34, SERIF, "700", "#8f0007");
  line("THIS CERTIFICATE IS PRESENTED TO", 505, 30, SANS, "700");
  line(name, 650, 130, SCRIPT, "italic 700");
  c.fillStyle = ink; c.fillRect(W / 2 - 520, 695, 1040, 3);

  const award = category === "Early birds" ? "Top Early Bird" : "Most Active";
  line(`In recognition of earning ${places[rank]} as ${award} Altar Server of the ${periods[period]}`, 765, 31, SANS);
  line(`(${dates}). Your faithful and dedicated service at the altar`, 812, 31, SANS);
  line("is a blessing to our shrine and is deeply appreciated.", 859, 31, SANS);

  // same shading for every medal: gold shades are turned into silver (2nd) or bronze (3rd)
  const tone = (hex) => {
    if (rank === 0) return hex;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const light = 0.3 * r + 0.59 * g + 0.11 * b;
    const [mr, mg, mb] = rank === 1 ? [0.98, 1.01, 1.05] : [1.08, 0.78, 0.55];
    return `rgb(${[mr, mg, mb].map((m) => Math.min(255, Math.round(light * m)))})`;
  };
  // medal: ribbons, scalloped edge, raised rim and brushed-metal centre
  const x = W / 2, y = 985;
  const gradient = (...stops) => {
    const g = c.createLinearGradient(x - 110, y - 110, x + 110, y + 150);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), tone(color)));
    return g;
  };
  const circle = (r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };

  c.fillStyle = gradient("#fff3bd", "#d9b44a", "#f8e596");
  for (const d of [-1, 1]) {
    c.beginPath();
    [[12, 50], [72, 45], [112, 142], [78, 133], [60, 163], [6, 75]].forEach(([dx, dy], i) => c[i ? "lineTo" : "moveTo"](x + d * dx, y + dy));
    c.fill();
  }
  c.save();
  c.shadowColor = "#0005"; c.shadowBlur = 16; c.shadowOffsetY = 6;
  c.fillStyle = gradient("#fff0ae", "#b88a1e", "#f6dd7d", "#a87a14");
  c.beginPath();
  for (let i = 0; i <= 360; i += 2) {
    const t = (i * Math.PI) / 180, r = 101 + 7 * Math.abs(Math.sin(9 * t));
    c.lineTo(x + r * Math.cos(t), y + r * Math.sin(t));
  }
  c.fill();
  c.restore();
  circle(88, gradient("#9a7012", "#ffefa8", "#a87a14"));
  circle(79, gradient("#fff4bf", "#c39527", "#ffe894"));
  const shine = c.createConicGradient(-Math.PI / 4, x, y);
  ["#fff6c8", "#c89b2c", "#f3d56b", "#a77d18", "#fff1b0", "#c89b2c", "#f3d56b", "#a77d18", "#fff6c8"].forEach((color, i) => shine.addColorStop(i / 8, tone(color)));
  circle(66, shine);

  for (const [sx, title] of [[430, "COORDINATOR"], [W - 430, "PARISH PRIEST"]]) {
    c.fillStyle = ink; c.fillRect(sx - 190, 1050, 380, 3);
    c.font = `700 28px ${SANS}`; c.fillText(title, sx, 1095);
  }
  return canvas;
}

async function download(details) {
  const a = document.createElement("a");
  a.href = (await draw(details)).toDataURL("image/png");
  a.download = `Certificate - ${details.name} - ${details.category}.png`;
  a.click();
}

export default function Certificates({ list, category, period, dates }) {
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  function make(name, rank) {
    setOpen(false);
    setError("");
    download({ name, rank, category, period, dates }).catch(() => setError("Could not create it. Check your internet."));
  }

  return (
    <div className="certificates">
      <button className="generate" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a6 6 0 100 12 6 6 0 000-12zM8.5 14L7 21l5-3 5 3-1.5-7" />
        </svg>
        Generate certificate
      </button>
      {open && (
        <>
          <div className="backdrop" onClick={() => setOpen(false)} />
          <div className="menu">
            {list.map((p, rank) => (
              <button key={p.name} onClick={() => make(p.name, rank)}>Top {rank + 1}: {p.name}</button>
            ))}
          </div>
        </>
      )}
      {error && <p className="message">{error}</p>}
    </div>
  );
}
