"use strict";

/** Config */
let SHEET_CSV_URL = new URLSearchParams(location.search).get("sheet") || "";
const STATE = {
    unit: "bpm",
    thresholds: { low: 50, high: 100 },
    readings: [] // { ts: ISO8601, heartRate: number }
};

/** Elements */
const els = {
    statusBadge: document.getElementById("statusBadge"),
    statusText: document.getElementById("statusText"),
    lastBpm: document.getElementById("lastBpm"),
    lastTs: document.getElementById("lastTs"),
    unit: document.getElementById("unit"),
    minVal: document.getElementById("minVal"),
    avgVal: document.getElementById("avgVal"),
    maxVal: document.getElementById("maxVal"),
    countVal: document.getElementById("countVal"),
    sparkline: document.getElementById("sparkline"),
    sheetUrl: document.getElementById("sheetUrl"),
    useSheet: document.getElementById("useSheet"),
    useLocal: document.getElementById("useLocal")
};

els.unit.textContent = STATE.unit;

/** Utils */
const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
function toISO(x){ return new Date(x).toISOString(); }
function parseCSV(text){
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
    const out = [];
    for (let i = 1; i < lines.length; i++){
        const cells = lines[i].split(",");
        const row = {};
        headers.forEach((h, idx) => row[h] = (cells[idx] || "").trim());
        const ts = row.ts || row.timestamp || row.date || row.time;
        const hr = row.heartrate || row.bpm || row.pouls || row.heart || row.hr;
        if (ts && hr && !isNaN(Number(hr))){
            out.push({ ts: toISO(ts), heartRate: Number(hr) });
        }
    }
    return out;
}

function stats(arr){
    if (!arr.length) return { min: NaN, max: NaN, avg: NaN, count: 0 };
    let min = Infinity, max = -Infinity, sum = 0;
    for (const r of arr){ const v = r.heartRate; if (v<min) min=v; if (v>max) max=v; sum+=v; }
    return { min, max, avg: sum/arr.length, count: arr.length };
}

function renderSparkline(arr){
    els.sparkline.innerHTML = "";
    if (arr.length < 2){ els.sparkline.textContent = "Pas assez de points."; return; }
    const w = els.sparkline.clientWidth || 600;
    const h = els.sparkline.clientHeight || 100;
    const min = Math.min(...arr.map(d => d.heartRate));
    const max = Math.max(...arr.map(d => d.heartRate));
    const xs = arr.map((_, i) => (i/(arr.length-1)) * (w-16) + 8);
    const ys = arr.map(d => {
        if (max === min) return h/2;
        const t = (d.heartRate - min) / (max - min);
        return (1 - t) * (h-16) + 8;
    });
    const points = xs.map((x,i)=>`${x},${ys[i]}`).join(" ");

    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);

    const path = document.createElementNS(svg.namespaceURI,"polyline");
    path.setAttribute("fill","none");
    path.setAttribute("stroke","currentColor");
    path.setAttribute("stroke-width","2");
    path.setAttribute("points", points);
    svg.appendChild(path);

    els.sparkline.appendChild(svg);
}

function updateStatus(last){
    const { low, high } = STATE.thresholds;
    const ok = last.heartRate >= low && last.heartRate <= high;
    els.statusBadge.classList.toggle("ok", ok);
    els.statusBadge.classList.toggle("alert", !ok);
    els.statusBadge.textContent = ok ? "OK" : "ALERTE";
    els.statusText.textContent = ok
        ? `Pouls dans la plage ${low}-${high} ${STATE.unit}.`
        : `Hors seuil ${low}-${high} ${STATE.unit}.`;
}

function updateUI(){
    const arr = STATE.readings.slice().sort((a,b)=>new Date(a.ts)-new Date(b.ts));
    if (!arr.length){
        els.statusBadge.className = "badge";
        els.statusBadge.textContent = "Inconnu";
        els.statusText.textContent = "En attente de données…";
        els.lastBpm.textContent = "—";
        els.lastTs.textContent = "—";
        els.minVal.textContent = "—";
        els.avgVal.textContent = "—";
        els.maxVal.textContent = "—";
        els.countVal.textContent = "0";
        els.sparkline.innerHTML = "";
        return;
    }
    const last = arr[arr.length-1];
    els.lastBpm.textContent = fmt.format(last.heartRate);
    els.lastTs.textContent = new Date(last.ts).toLocaleString("fr-FR");
    const s = stats(arr);
    els.minVal.textContent = fmt.format(s.min);
    els.avgVal.textContent = fmt.format(s.avg);
    els.maxVal.textContent = fmt.format(s.max);
    els.countVal.textContent = s.count.toString();
    updateStatus(last);
    renderSparkline(arr);
}

/** Chargement des données */
async function loadFromLocal(){
    const res = await fetch("./data.json", { cache:"no-store" });
    const json = await res.json();
    STATE.unit = json.unit || "bpm";
    els.unit.textContent = STATE.unit;
    if (json.thresholds) STATE.thresholds = json.thresholds;
    STATE.readings = Array.isArray(json.readings) ? json.readings : [];
    updateUI();
}

async function loadFromCSV(url){
    const res = await fetch(url, { cache:"no-store" });
    const text = await res.text();
    STATE.readings = parseCSV(text);
    updateUI();
}

/** Events UI */
els.useSheet.addEventListener("click", () => {
    const url = els.sheetUrl.value.trim();
    if (!url){ alert("Colle l’URL CSV publiée de Google Sheets."); return; }
    SHEET_CSV_URL = url;
    loadFromCSV(SHEET_CSV_URL).catch(e=>alert("Erreur CSV: "+e));
});
els.useLocal.addEventListener("click", () => {
    loadFromLocal().catch(e=>alert("Erreur JSON local: "+e));
});

/** Auto au chargement */
window.addEventListener("DOMContentLoaded", () => {
    if (SHEET_CSV_URL){
        els.sheetUrl.value = SHEET_CSV_URL;
        loadFromCSV(SHEET_CSV_URL).catch(()=>loadFromLocal());
    } else {
        loadFromLocal();
    }
});
