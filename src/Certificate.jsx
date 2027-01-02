import React, { useState } from "react";

const periods = { week: "Week", month: "Month", year: "Year" };
const places = ["First Place", "Second Place", "Third Place"];
const load = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

async function download({ name, rank, category, period, dates }) {
  const W = 1754, H = 1240; // A4 landscape
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = canvas.getContext("2d");
  c.fillStyle = "#fffdf7"; c.fillRect(0, 0, W, H);
  c.strokeStyle = "#8f0007"; c.lineWidth = 36; c.strokeRect(40, 40, W - 80, H - 80);
  c.strokeStyle = "#c9a227"; c.lineWidth = 8; c.strokeRect(82, 82, W - 164, H - 164);
  c.drawImage(await load("/knights-512.png"), W / 2 - 100, 120, 200, 200);

  c.textAlign = "center";
  const line = (text, y, size, color = "#221b30", style = "") => {
    do c.font = `${style} ${size}px "Times New Roman", Times, serif`;
    while (c.measureText(text).width > W - 260 && --size > 20); // shrink long names to fit
    c.fillStyle = color; c.fillText(text, W / 2, y);
  };
  line("The Cebu Archdiocesan Shrine of Saint Pedro Calungsod", 372, 40, "#221b30", "bold");
  line("SPC KNIGHTS", 418, 30, "#8f0007", "bold");
  line("Certificate of Appreciation", 490, 88, "#8f0007", "bold");
  line("is proudly presented to", 565, 38, "#221b30", "italic");
  line(name, 690, 104, "#221b30", "bold");
  c.fillStyle = "#c9a227"; c.fillRect(W / 2 - 420, 720, 840, 4);
  line(`for earning ${places[rank]} as`, 795, 40);
  line(`${category === "Early birds" ? "Top Early Bird" : "Most Active"} Altar Server of the ${periods[period]}`, 860, 52, "#8f0007", "bold");
  line(dates, 915, 36);
  line("Thank you for your faithful service at the altar.", 980, 36, "#221b30", "italic");

  c.font = '30px "Times New Roman", serif'; c.fillStyle = "#221b30";
  for (const [x, label] of [[450, "Coordinator"], [W - 450, "Parish Priest"]]) {
    c.fillRect(x - 210, 1070, 420, 2); c.fillText(label, x, 1112);
  }

  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `Certificate - ${name} - ${category}.png`;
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
