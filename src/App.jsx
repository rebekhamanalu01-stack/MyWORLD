import React, { useState, useMemo, useEffect, useRef, useCallback, memo } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Leaf, Info, Mail, Trash2, Check, Sprout, TreePine, ListChecks, RotateCcw, Flame, Award, MapPin, Wind, Waves, Layers,
  Car, Snowflake, Beef, Tv, ShoppingBag, Droplets, Bike, Sparkles, ShieldCheck,
  CloudRain, Sun, Cloud, Home, Thermometer, Clock, Bell, Moon
} from "lucide-react";
import { MapContainer, TileLayer, Marker, Popup, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const EMERALD = "#027A48";

/* ---------- helpers ---------- */
function useAnimatedNumber(target, duration = 700) {
  const [val, setVal] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const begin = from.current;
    let raf;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = begin + (target - begin) * eased;
      setVal(v);
      from.current = v;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return val;
}

const Card = ({ className = "", children, ...rest }) => (
  <div className={`rounded-[2rem] bg-white p-5 shadow-[0_8px_30px_rgba(16,24,40,0.06)] ${className}`} {...rest}>
    {children}
  </div>
);

/* Muncul dengan skala halus; murni kelas Tailwind + satu state */
function PopIn({ className = "", style, children }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div style={style}
      className={`transition duration-500 ease-out motion-reduce:transition-none ${on ? "scale-100 opacity-100" : "scale-50 opacity-0"} ${className}`}>
      {children}
    </div>
  );
}

/* ---------- LOGO: Bumi Tersenyum (datar, ringan, tanpa filter/animasi) ---------- */
const Logo = memo(function Logo({ size = 48 }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} role="img" aria-label="Logo MyWORLD">
      <circle cx="24" cy="24" r="22" fill={EMERALD} />
      <path d="M8 18C10 11 18 8 22 11C24 14 19 17 20 20C21 23 15 24 12 22C9 21 7 21 8 18Z" fill="#A7F3D0" />
      <path d="M34 29C38 28 41 31 40 35C39 39 34 41 31 38C29 35 30 30 34 29Z" fill="#A7F3D0" />
      <circle cx="18" cy="26" r="2.2" fill="#fff" />
      <circle cx="30" cy="26" r="2.2" fill="#fff" />
      <path d="M17.5 31C20 35 27 35 29.5 31" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
});

/* ---------- TAB 1: RADAR KESEHATAN LINGKUNGAN & PERJALANAN SEHAT ---------- */
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const pad2 = (n) => String(n).padStart(2, "0");

function makeDemoGeo() {
  const h0 = new Date().getHours();
  const hours = Array.from({ length: 24 }, (_, i) => (h0 + i) % 24);
  return {
    cur: { temp: DEMO_WEATHER.data.temp, app: DEMO_WEATHER.data.temp + 1, hum: 64, wind: 9 },
    aq: { aqi: 24, pm25: 8, pm10: 14, no2: 10 },
    hourly: {
      time: hours.map((h) => `2026-01-01T${pad2(h)}:00`),
      rain: hours.map(() => 5),
      temp: hours.map((h) => DEMO_WEATHER.data.temp + (h >= 11 && h <= 15 ? 3 : h >= 20 || h <= 5 ? -3 : 0)),
      aqi: hours.map((h) => 20 + ((h >= 7 && h <= 9) || (h >= 17 && h <= 19) ? 18 : 0)),
    },
  };
}

function useGeoData(pos) {
  const lat = pos ? pos.lat : DEFAULT_CENTER[0];
  const lng = pos ? pos.lng : DEFAULT_CENTER[1];
  const [g, setG] = useState({ status: "loading", data: null });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (DEMO_WEATHER) { setG({ status: "ready", data: makeDemoGeo() }); return; }
    let off = false;
    setG({ status: "loading", data: null });
    const f = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m,precipitation_probability&forecast_hours=24&timezone=auto`;
    const a = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=european_aqi,pm2_5,pm10,nitrogen_dioxide&hourly=european_aqi&forecast_hours=24&timezone=auto`;
    Promise.allSettled([fetch(f).then((r) => r.json()), fetch(a).then((r) => r.json())]).then(([rw, ra]) => {
      if (off) return;
      const w = rw.status === "fulfilled" ? rw.value : null;
      if (!w?.current || typeof w.current.temperature_2m !== "number") { setG({ status: "error", data: null }); return; }
      const q = ra.status === "fulfilled" ? ra.value : null;
      setG({
        status: "ready",
        data: {
          cur: { temp: w.current.temperature_2m, app: w.current.apparent_temperature, hum: w.current.relative_humidity_2m, wind: w.current.wind_speed_10m },
          aq: q?.current ? { aqi: q.current.european_aqi, pm25: q.current.pm2_5, pm10: q.current.pm10, no2: q.current.nitrogen_dioxide } : null,
          hourly: { time: w.hourly.time, rain: w.hourly.precipitation_probability, temp: w.hourly.temperature_2m, aqi: q?.hourly?.european_aqi || null },
        },
      });
    });
    return () => { off = true; };
  }, [lat, lng, tick]);
  return useMemo(() => ({ ...g, retry }), [g, retry]);
}

const LEVEL = (s) => (s < 35 ? { t: "Rendah", cls: "bg-emerald-100 text-emerald-700", bar: "#16A34A" } : s < 65 ? { t: "Waspada", cls: "bg-amber-100 text-amber-700", bar: "#F59E0B" } : { t: "Tinggi", cls: "bg-rose-100 text-rose-700", bar: "#E11D48" });
const AQI_CAT = (v) => (v == null ? { t: "Tidak tersedia", cls: "bg-slate-100 text-slate-500" } : v <= 40 ? { t: "Baik", cls: "bg-emerald-100 text-emerald-700" } : v <= 60 ? { t: "Sedang", cls: "bg-amber-100 text-amber-700" } : { t: "Tidak Sehat", cls: "bg-rose-100 text-rose-700" });

function riskScores(d) {
  const q = d.aq, rain = d.hourly.rain[0] ?? 0;
  return [
    { t: "Pernapasan (ISPA & asma)", d: "Dari PM₂.₅, PM₁₀, dan NO₂", icon: Wind, c: "#0EA5E9", s: q ? clamp(((q.pm25 ?? 0) / 55) * 50 + ((q.pm10 ?? 0) / 150) * 30 + ((q.no2 ?? 0) / 200) * 20) : null },
    { t: "Heat stress & dehidrasi", d: "Dari suhu, suhu terasa, dan kelembapan", icon: Thermometer, c: "#F97316", s: clamp(((d.cur.app - 27) / 14) * 100 + (d.cur.hum > 70 ? 10 : 0)) },
    { t: "Cuaca & kelembapan ekstrem", d: "Dari angin, peluang hujan, dan kelembapan", icon: CloudRain, c: "#8B5CF6", s: clamp((d.cur.wind / 60) * 40 + rain * 0.4 + (d.cur.hum > 85 ? 20 : 0)) },
  ];
}

function goldenWindow(d) {
  const T = d.hourly.time, rain = d.hourly.rain, tmp = d.hourly.temp, ai = d.hourly.aqi;
  const N = Math.min(12, T.length - 2);
  let best = null;
  for (let i = 0; i < N; i++) {
    let sc = 0;
    for (let j = i; j < i + 2; j++) sc += (ai ? ai[j] ?? 0 : 0) + (rain[j] ?? 0) * 0.3 + Math.max(0, tmp[j] - 32) * 3;
    if (!best || sc < best.sc) best = { sc, i };
  }
  if (!best) return null;
  const i = best.i, h0 = Number(T[i].slice(11, 13));
  const r = Math.round(((rain[i] ?? 0) + (rain[i + 1] ?? 0)) / 2);
  return { i, label: `${pad2(h0)}:00–${pad2((h0 + 2) % 24)}:00`, detail: (ai ? `AQI rata-rata ${Math.round(((ai[i] ?? 0) + (ai[i + 1] ?? 0)) / 2)} · ` : "") + `peluang hujan ${r}%` };
}
const AQI_DOT = (v) => (v == null ? "#CBD5E1" : v <= 40 ? "#16A34A" : v <= 60 ? "#F59E0B" : "#E11D48");

const ForecastCard = memo(function ForecastCard({ data }) {
  const win = useMemo(() => goldenWindow(data), [data]);
  const { time, rain, temp, aqi } = data.hourly;
  const n = Math.min(12, time.length);
  return (
    <Card className="bg-gradient-to-br from-amber-50 via-white to-sky-50">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_4px_14px_rgba(16,24,40,0.08)]"><Clock size={20} color="#D97706" /></span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500">Prediksi 12 jam ke depan</p>
          <h3 className="text-xl font-extrabold leading-tight text-slate-900">{win ? win.label : "Data belum tersedia"}</h3>
        </div>
        {win && <span className="ml-auto shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">Jam terbaik</span>}
      </div>
      {win && <p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">{win.detail}. Berangkat di jam ini membuat paparan polusi dan peluang kehujanan lebih kecil.</p>}
      <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {time.slice(0, n).map((tm, i) => {
          const h = Number(tm.slice(11, 13)), r = Math.round(rain[i] ?? 0), inWin = win && (i === win.i || i === win.i + 1);
          const day = h >= 6 && h < 18;
          const Icon = r >= 50 ? CloudRain : day ? Sun : Moon;
          const c = r >= 50 ? "#2563EB" : day ? "#F59E0B" : "#7C3AED";
          return (
            <div key={tm} className={`flex w-[3.6rem] shrink-0 flex-col items-center gap-1 rounded-[1.5rem] px-1 py-3 ${inWin ? "bg-white shadow-[0_6px_16px_rgba(2,122,72,0.18)] ring-2 ring-emerald-500" : "bg-white/70"}`}>
              <span className="text-[11px] font-bold text-slate-500">{pad2(h)}:00</span>
              <Icon size={18} color={c} />
              <span className="text-sm font-extrabold text-slate-900">{Math.round(temp[i])}°</span>
              <span className="h-1.5 w-8 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-sky-500" style={{ width: `${clamp(r)}%` }} /></span>
              <span className="text-[10px] font-semibold text-slate-400">{r}%</span>
              <span className="h-2 w-2 rounded-full" style={{ background: AQI_DOT(aqi ? aqi[i] : null) }} />
            </div>
          );
        })}
      </div>
      <p className="text-[10px] leading-relaxed text-slate-400">Batang biru: peluang hujan. Titik: kualitas udara (hijau baik, kuning sedang, merah tidak sehat).</p>
    </Card>
  );
});

function GeoHealth({ geo, pos }) {
  const { status, data, retry } = geo;
  const place = DEMO_WEATHER ? DEMO_WEATHER.place : pos ? "lokasimu" : "Tarutung";

  if (status === "loading") return <Card className="!p-4"><p className="text-xs font-medium text-slate-500">Memuat radar kesehatan…</p></Card>;
  if (status === "error") return (
    <Card className="!p-4">
      <p className="text-sm font-semibold text-slate-600">Data udara dan cuaca belum bisa dimuat. Periksa koneksi internet, lalu coba lagi.</p>
      <button onClick={retry} className="mt-3 rounded-full bg-[#027A48] px-4 py-2 text-xs font-extrabold text-white">Coba lagi</button>
    </Card>
  );

  const risks = riskScores(data);
  const cat = AQI_CAT(data.aq ? data.aq.aqi : null);
  return (
    <div className="space-y-4">
      <Card className="bg-gradient-to-br from-emerald-50 via-white to-sky-50">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-slate-500">Radar kesehatan lingkungan</p>
            <h2 className="text-xl font-extrabold text-slate-900">Kondisi di {place}</h2>
          </div>
          <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${cat.cls}`}>Udara {cat.t}</span>
        </div>
        {data.aq && (
          <p className="mt-2 text-xs font-medium text-slate-500">
            AQI {Math.round(data.aq.aqi ?? 0)} · PM₂.₅ {Math.round((data.aq.pm25 ?? 0) * 10) / 10} µg/m³ · PM₁₀ {Math.round((data.aq.pm10 ?? 0) * 10) / 10} µg/m³ · NO₂ {Math.round((data.aq.no2 ?? 0) * 10) / 10} µg/m³
          </p>
        )}
        <div className="mt-4 space-y-3">
          {risks.map(({ t, d, icon: Icon, c, s }) => {
            const lv = s == null ? null : LEVEL(s);
            return (
              <div key={t} className="rounded-[1.5rem] bg-white/80 p-3.5">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: c + "26" }}><Icon size={18} color={c} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-slate-900">{t}</p>
                    <p className="text-[11px] text-slate-500">{d}</p>
                  </div>
                  {lv ? (
                    <div className="text-right">
                      <p className="text-xl font-extrabold leading-none text-slate-900">{Math.round(s)}</p>
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${lv.cls}`}>{lv.t}</span>
                    </div>
                  ) : <span className="text-xs font-semibold text-slate-400">Data belum tersedia</span>}
                </div>
                {lv && (
                  <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${Math.round(s)}%`, background: lv.bar, transition: "width 600ms cubic-bezier(.22,1,.36,1)" }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-400">Skor 0–100 bersifat indikatif untuk edukasi, bukan diagnosis medis.</p>
      </Card>

      <ForecastCard data={data} />
    </div>
  );
}

/* ---------- TAB 2: ECO SIMULATOR ---------- */
const MODES = [
  { key: "motor", label: "Motor", f: 0.1, icon: Car },
  { key: "mobil", label: "Mobil", f: 0.19, icon: Car },
  { key: "bus", label: "Angkot/Bus", f: 0.05, icon: Car },
  { key: "sepeda", label: "Sepeda/Jalan", f: 0, icon: Bike },
];

function lerp(a, b, t) { return a + (b - a) * t; }

function Tree({ health }) {
  // health 0..1 → ukuran, warna, jumlah daun & buah
  const scale = lerp(0.5, 1, health);
  const hue = lerp(38, 152, health);
  const sat = lerp(45, 90, health);
  const light = lerp(42, 28, health);
  const fill = `hsl(${hue} ${sat}% ${light}%)`;
  const fill2 = `hsl(${hue} ${sat}% ${light + 8}%)`;
  const fruits = Math.round(health * 6);
  const pos = [[88, 78], [128, 70], [108, 104], [76, 112], [140, 108], [112, 62]];
  const fallen = Math.round((1 - health) * 5);
  const fpos = [[60, 214], [92, 220], [128, 216], [156, 221], [110, 224]];
  return (
    <svg viewBox="0 0 216 240" className="mx-auto h-56 w-56">
      <ellipse cx="108" cy="226" rx="78" ry="9" fill="#EEF0F2" />
      <rect x="99" y={lerp(150, 120, health)} width="18" height={lerp(76, 106, health)} rx="8" fill="#8A6A4F"
        style={{ transition: "all 600ms cubic-bezier(.22,1,.36,1)" }} />
      <g style={{ transformOrigin: "108px 150px", transform: `scale(${scale})`, transition: "transform 600ms cubic-bezier(.22,1,.36,1)" }}>
        <circle cx="70" cy="110" r="42" fill={fill} style={{ transition: "fill 600ms" }} />
        <circle cx="146" cy="110" r="42" fill={fill} style={{ transition: "fill 600ms" }} />
        <circle cx="108" cy="78" r="52" fill={fill2} style={{ transition: "fill 600ms" }} />
        <circle cx="108" cy="124" r="46" fill={fill} style={{ transition: "fill 600ms" }} />
      </g>
      {pos.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i < fruits ? 6 : 0} fill="#F79009"
          style={{ transition: "r 500ms cubic-bezier(.34,1.56,.64,1)", transitionDelay: `${i * 60}ms` }} />
      ))}
      {fpos.map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx={i < fallen ? 7 : 0} ry={i < fallen ? 3.5 : 0} fill="#B9A27C"
          style={{ transition: "all 400ms" }} />
      ))}
    </svg>
  );
}

function Simulator() {
  const [mode, setMode] = useState("motor");
  const [km, setKm] = useState(12);
  const [ac, setAc] = useState(5);
  const [meat, setMeat] = useState(2);
  const [stream, setStream] = useState(3);
  const [plastic, setPlastic] = useState(4);

  const items = useMemo(() => {
    const f = MODES.find((m) => m.key === mode).f;
    return [
      { k: "Transportasi", v: km * f },
      { k: "Pendingin ruangan", v: ac * 0.9 },
      { k: "Daging", v: meat * 2.5 },
      { k: "Streaming", v: stream * 0.05 },
      { k: "Plastik sekali pakai", v: plastic * 0.03 },
    ];
  }, [mode, km, ac, meat, stream, plastic]);

  const dayKg = items.reduce((a, i) => a + i.v, 0);
  const yearT = (dayKg * 365) / 1000;
  const health = Math.max(0, Math.min(1, 1 - (yearT - 0.5) / 5.5));
  const trees = Math.ceil((yearT * 1000) / 21);
  const animT = useAnimatedNumber(yearT, 500);
  const maxV = Math.max(...items.map((i) => i.v), 0.1);

  const status = health > 0.75 ? "Taman subur" : health > 0.5 ? "Cukup lestari" : health > 0.3 ? "Mulai layu" : "Perlu dipulihkan";
  const sliders = [
    { label: "Jarak tempuh", unit: "km/hari", v: km, set: setKm, max: 60, icon: Car, c: "#0EA5E9" },
    { label: "Pendingin ruangan", unit: "jam/hari", v: ac, set: setAc, max: 12, icon: Snowflake, c: "#06B6D4" },
    { label: "Porsi daging", unit: "porsi/hari", v: meat, set: setMeat, max: 4, icon: Beef, c: "#F43F5E" },
    { label: "Streaming video", unit: "jam/hari", v: stream, set: setStream, max: 10, icon: Tv, c: "#8B5CF6" },
    { label: "Plastik sekali pakai", unit: "item/hari", v: plastic, set: setPlastic, max: 10, icon: ShoppingBag, c: "#F59E0B" },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Taman yang kamu rawat</p>
            <h2 className="text-xl font-extrabold text-slate-900">{status}</h2>
          </div>
          <div className="text-right">
            <p className="text-2xl font-extrabold" style={{ color: EMERALD }}>{animT.toFixed(1)}</p>
            <p className="text-xs font-semibold text-slate-500">ton CO₂e / tahun</p>
          </div>
        </div>
        <Tree health={health} />
        <div className="mt-1 flex items-center justify-between rounded-full bg-slate-50 px-4 py-3">
          <span className="text-xs font-semibold text-slate-500">Pohon untuk menyerap emisimu</span>
          <span className="text-sm font-extrabold text-slate-900">{trees} pohon / tahun</span>
        </div>
      </Card>

      <Card className="bg-gradient-to-br from-violet-50 via-white to-sky-50">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900">Kebiasaan harianmu</h3>
        <div className="mb-4 grid grid-cols-4 gap-1 rounded-full bg-slate-100 p-1">
          {MODES.map((m) => (
            <button key={m.key} onClick={() => setMode(m.key)}
              className={`rounded-full px-1 py-2 text-[11px] font-bold transition-all ${mode === m.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="space-y-5">
          {sliders.map(({ label, unit, v, set, max, icon: Icon, c }) => (
            <div key={label}>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ background: c + "26" }}><Icon size={16} color={c} /></span>
                  {label}
                </span>
                <span className="text-sm font-extrabold text-slate-900">{v} <span className="text-xs font-medium text-slate-400">{unit}</span></span>
              </div>
              <input type="range" min="0" max={max} value={v} onChange={(e) => set(+e.target.value)}
                className="h-2 w-full cursor-pointer" style={{ accentColor: c }} aria-label={label} />
            </div>
          ))}
        </div>
      </Card>

      <Card className="bg-gradient-to-br from-amber-50 via-white to-rose-50">
        <h3 className="mb-3 text-sm font-extrabold text-slate-900">Dari mana emisimu berasal</h3>
        <div className="space-y-3">
          {items.map((i, idx) => (
            <div key={i.k}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-semibold text-slate-600">{i.k}</span>
                <span className="font-bold text-slate-900">{i.v.toFixed(2)} kg/hari</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ width: `${(i.v / maxV) * 100}%`, background: ["#0EA5E9", "#06B6D4", "#F43F5E", "#8B5CF6", "#F59E0B"][idx], transition: "width 500ms cubic-bezier(.22,1,.36,1)" }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          Angka bersifat estimasi edukatif dengan faktor emisi rata-rata. Perubahan besar dimulai dari kebiasaan kecil yang diulang setiap hari.
        </p>
      </Card>
    </div>
  );
}

/* ---------- TAB 3: ECO MISSIONS ---------- */
const TIPS = [
  "Tas belanja yang dipakai berulang bisa menggantikan banyak kantong plastik sekali pakai.",
  "Perangkat yang dicolok tapi tidak dipakai tetap menarik listrik siaga, jadi mencabutnya ikut menghemat energi.",
  "Makanan yang terbuang ikut menyia-nyiakan air, energi, dan lahan yang dipakai untuk memproduksinya.",
  "Kualitas udara bisa sangat berbeda antarjam, jadi menunda aktivitas ke jam yang lebih bersih mengurangi paparan polusi.",
  "Berjalan kaki atau naik angkutan umum untuk jarak dekat mengurangi emisi kendaraan pribadi.",
  "Menanam dan merawat tanaman membantu menyejukkan lingkungan sekitar dan menyerap sebagian karbon.",
];
const MISSION_COLORS = { 1: "#0EA5E9", 2: "#F59E0B", 3: "#F97316", 4: "#14B8A6", 5: "#22C55E", 6: "#8B5CF6" };

const MISSIONS = [
  { id: 1, t: "Bawa tumbler dan tas belanja sendiri", d: "Kurangi plastik sekali pakai hari ini", p: 15, icon: ShoppingBag },
  { id: 2, t: "Matikan lampu dan perangkat yang tak terpakai", d: "Hemat listrik di rumah dan kampus", p: 10, icon: Sparkles },
  { id: 3, t: "Habiskan makananmu, tanpa sisa", d: "Hargai makanan dengan tidak membuangnya", p: 15, icon: Leaf },
  { id: 4, t: "Pilih rute atau jam dengan polusi rendah", d: "Lihat jam berangkat terbaik di tab Beranda", p: 20, icon: Clock },
  { id: 5, t: "Tanam atau siram satu tanaman", d: "Rawat satu tanaman, sekecil apa pun", p: 25, icon: Sprout },
  { id: 6, t: "Berjalan kaki atau naik angkutan umum", d: "Satu perjalanan tanpa kendaraan pribadi", p: 15, icon: Bike },
];

/* ---------- TAB 4: PETA EKOLOGI (React Leaflet + OpenStreetMap, data nyata) ---------- */
const GEO_CATS = [
  { key: "all", label: "Semua", icon: Layers, color: "#027A48" },
  { key: "udara", label: "Udara", icon: Wind, color: "#0EA5E9" },
  { key: "air", label: "Air", icon: Droplets, color: "#2563EB" },
  { key: "hutan", label: "Hutan", icon: TreePine, color: "#16A34A" },
  { key: "limbah", label: "Limbah", icon: Trash2, color: "#D97706" },
];
const STATUS_COLOR = { Kritis: "#D92D20", Waspada: "#F79009", Aman: EMERALD };
const CAT_META = {
  udara: { icon: Wind, label: "Udara", color: "#0EA5E9" },
  air: { icon: Droplets, label: "Air", color: "#2563EB" },
  hutan: { icon: TreePine, label: "Hutan", color: "#16A34A" },
  limbah: { icon: Trash2, label: "Limbah", color: "#D97706" },
};

// Ikon penanda: bentuk dan warna sudah menjelaskan kategorinya, tanpa perlu diketuk.
// Udara: lingkaran bening dengan cincin warna status. Air: biru. Hutan: pohon hijau (oranye bila statusnya buruk). Limbah: kuning tua.
const glyph = (Icon, color) => renderToStaticMarkup(<Icon size={18} color={color} strokeWidth={2.4} />);
const iconCache = {};
function pinIcon(p) {
  const key = `${p.cat}-${p.status || "-"}`;
  if (iconCache[key]) return iconCache[key];
  let bg = "#fff", fg = "#fff", border = "#fff", extra = "";
  if (p.cat === "udara") {
    const c = STATUS_COLOR[p.status] || "#0EA5E9";
    bg = "rgba(255,255,255,.55)"; fg = c; border = c; extra = "backdrop-filter:blur(3px);";
  } else if (p.cat === "air") bg = "#2563EB";
  else if (p.cat === "hutan") bg = p.status === "Kritis" || p.status === "Waspada" ? "#F97316" : "#16A34A";
  else bg = "#D97706";
  const Icon = CAT_META[p.cat].icon;
  iconCache[key] = L.divIcon({
    className: "",
    html: `<span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${bg};border:3px solid ${border};box-shadow:0 3px 10px rgba(16,24,40,.35);${extra}">${glyph(Icon, fg)}</span>`,
    iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -18],
  });
  return iconCache[key];
}

const USER_ICON = L.divIcon({
  className: "",
  html: '<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.2),0 3px 10px rgba(16,24,40,.35)"></span>',
  iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -12],
});
const DEFAULT_CENTER = [2.0031, 98.9640]; // Tapanuli Utara
const DEFAULT_ZOOM = 11; // pas untuk Tarutung, Sipoholon, Adiankoting, dan Siatas Barita
const USER_ZOOM = 12; // zoom saat peta dipusatkan ke lokasi pengguna
const MIN_LIVE_ZOOM = 11; // di bawah ini area terlalu luas, data nyata tidak dimuat
const OSM_PER_SET = 25; // batas objek per kategori agar peta tetap ringan
const LIVE_TTL = 10 * 60 * 1000; // data di-cache 10 menit per area

const OSM_NOTE = "Lokasi ini terpetakan di OpenStreetMap. Kondisi atau kualitasnya belum diukur oleh MyWORLD.";

/* ---------- Data nyata: lokasi hutan, air, dan limbah dari OpenStreetMap (Overpass API) ---------- */
function classifyOsm(t) {
  if (t.landuse === "forest" || t.natural === "wood") return { cat: "hutan", name: t.name || "Tutupan hutan" };
  if (t.natural === "water" || t.waterway) return { cat: "air", name: t.name || (t.waterway ? "Sungai" : "Badan air") };
  if (t.landuse === "landfill") return { cat: "limbah", name: t.name || "TPA / tempat pembuangan akhir" };
  if (t.amenity === "recycling") return { cat: "limbah", name: t.name || "Titik daur ulang" };
  if (t.amenity === "waste_transfer_station") return { cat: "limbah", name: t.name || "Stasiun transfer sampah" };
  if (t.amenity === "waste_disposal") return { cat: "limbah", name: t.name || "Tempat pembuangan sampah" };
  return null;
}

async function fetchOsm(s, w, n, e, signal) {
  const bb = `${s},${w},${n},${e}`;
  const q = `[out:json][timeout:20];
(way["landuse"="forest"](${bb});way["natural"="wood"](${bb});relation["landuse"="forest"](${bb});relation["natural"="wood"](${bb}););out center ${OSM_PER_SET};
(way["natural"="water"](${bb});relation["natural"="water"](${bb});way["waterway"="river"](${bb}););out center ${OSM_PER_SET};
(node["amenity"~"^(waste_disposal|waste_transfer_station|recycling)$"](${bb});way["amenity"~"^(waste_disposal|waste_transfer_station|recycling)$"](${bb});way["landuse"="landfill"](${bb}););out center ${OSM_PER_SET};`;
  const r = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "data=" + encodeURIComponent(q),
    signal,
  });
  if (!r.ok) throw new Error("osm " + r.status);
  const j = await r.json();
  const seen = new Set();
  const out = [];
  (j.elements || []).forEach((el) => {
    const c = classifyOsm(el.tags || {});
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    const id = `osm-${el.type}-${el.id}`;
    if (!c || lat == null || lng == null || seen.has(id)) return;
    seen.add(id);
    out.push({ id, cat: c.cat, name: c.name, lat, lng, status: null, desc: OSM_NOTE, real: "OpenStreetMap" });
  });
  return out;
}

/* ---------- Data nyata: kualitas udara tiap area dari Open-Meteo (titik grid 3 x 3 di area peta) ---------- */
async function fetchAqiGrid(s, w, n, e, signal) {
  const lats = [], lngs = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    lats.push((s + ((n - s) * (i + 0.5)) / 3).toFixed(4));
    lngs.push((w + ((e - w) * (j + 0.5)) / 3).toFixed(4));
  }
  const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats.join(",")}&longitude=${lngs.join(",")}&current=european_aqi`, { signal });
  if (!r.ok) throw new Error("aqi " + r.status);
  const j = await r.json();
  const arr = Array.isArray(j) ? j : [j];
  return arr.map((d, i) => {
    const v = d?.current?.european_aqi;
    if (typeof v !== "number") return null;
    const aqi = Math.round(v);
    const status = v <= 40 ? "Aman" : v <= 60 ? "Waspada" : "Kritis";
    return {
      id: `aqi-${i}`, cat: "udara", status, lat: +lats[i], lng: +lngs[i], aqi,
      name: `Kualitas udara (AQI ${aqi})`,
      desc: `Perkiraan model Open-Meteo (European AQI ${aqi}) untuk area ini, bukan hasil sensor resmi. ${status === "Aman" ? "Udara tergolong baik." : status === "Waspada" ? "Kelompok sensitif sebaiknya berhati-hati dan memakai masker." : "Udara tidak sehat. Kurangi aktivitas di luar ruangan dan pakai masker."}`,
      real: "Open-Meteo",
    };
  }).filter(Boolean);
}

// Memuat data nyata setiap peta selesai digeser (ditunda sebentar agar hemat permintaan)
function LiveLayer({ onData, onState }) {
  const map = useMap();
  const timer = useRef(null);
  const ctrl = useRef(null);
  const cache = useRef(new Map());
  const load = useCallback(() => {
    const size = map.getSize();
    if (!size.x || !size.y) return; // peta masih tersembunyi
    if (map.getZoom() < MIN_LIVE_ZOOM) { ctrl.current?.abort(); onData([]); onState("zoom"); return; }
    const b = map.getBounds();
    const s = b.getSouth(), w = b.getWest(), n = b.getNorth(), e = b.getEast();
    const key = [s, w, n, e].map((v) => v.toFixed(2)).join(",");
    const hit = cache.current.get(key);
    if (hit && Date.now() - hit.t < LIVE_TTL) { onData(hit.pts); onState("ready"); return; }
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    onState("loading");
    Promise.allSettled([fetchOsm(s, w, n, e, c.signal), fetchAqiGrid(s, w, n, e, c.signal)]).then(([o, a]) => {
      if (c.signal.aborted) return;
      if (o.status === "rejected" && a.status === "rejected") { onState("error"); return; }
      const pts = [...(o.status === "fulfilled" ? o.value : []), ...(a.status === "fulfilled" ? a.value : [])];
      if (cache.current.size > 12) cache.current.clear();
      if (o.status === "fulfilled" && a.status === "fulfilled") cache.current.set(key, { t: Date.now(), pts });
      onData(pts);
      onState(o.status === "rejected" || a.status === "rejected" ? "partial" : "ready");
    });
  }, [map, onData, onState]);
  useEffect(() => { load(); }, [load]);
  useMapEvents({ moveend: () => { clearTimeout(timer.current); timer.current = setTimeout(load, 600); } });
  useEffect(() => () => { clearTimeout(timer.current); ctrl.current?.abort(); }, []);
  return null;
}

function MapSync({ active, userPos }) {
  const map = useMap();
  const lat = userPos ? userPos.lat : null;
  const lng = userPos ? userPos.lng : null;
  // Setiap kali tab Peta dibuka (atau lokasi pengguna baru tersedia), pusatkan ke lokasi pengguna.
  // Jika lokasi belum ada atau ditolak, gunakan DEFAULT_CENTER (Tapanuli Utara) sebagai fallback.
  useEffect(() => {
    if (!active) return;
    map.invalidateSize();
    if (lat !== null && lng !== null) map.setView([lat, lng], USER_ZOOM);
    else map.setView(DEFAULT_CENTER, DEFAULT_ZOOM);
  }, [map, active, lat, lng]);
  return null;
}

const LOAD_TEXT = {
  loading: "Memuat data nyata di area ini…",
  zoom: "Perbesar peta sedikit agar data nyata di area ini dimuat.",
  error: "Data nyata belum bisa dimuat. Periksa koneksi internet, lalu geser peta untuk mencoba lagi.",
  partial: "Sebagian data belum bisa dimuat. Geser peta untuk mencoba lagi.",
  ready: "",
};

function EcoMap({ active, userPos }) {
  const [cat, setCat] = useState("all");
  const [live, setLive] = useState([]);
  const [load, setLoad] = useState("loading");
  const shown = useMemo(() => (cat === "all" ? live : live.filter((p) => p.cat === cat)), [live, cat]);
  const count = (k) => (k === "all" ? live.length : live.filter((p) => p.cat === k).length);
  const udara = useMemo(() => live.filter((p) => p.cat === "udara"), [live]);
  return (
    <div className="space-y-4">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {GEO_CATS.map(({ key, label, icon: Icon, color }) => {
          const on = cat === key;
          return (
            <button key={key} onClick={() => setCat(key)} aria-pressed={on}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold shadow-[0_4px_14px_rgba(16,24,40,0.06)] transition-colors ${on ? "text-white" : "bg-white text-slate-600"}`}
              style={on ? { background: color } : undefined}>
              <Icon size={14} color={on ? "#fff" : color} /> {label}
              <span className={`rounded-full px-1.5 text-[10px] ${on ? "bg-white/20" : "bg-slate-100 text-slate-500"}`}>{count(key)}</span>
            </button>
          );
        })}
      </div>

      <div className="isolate overflow-hidden rounded-[2rem] bg-white shadow-[0_8px_30px_rgba(16,24,40,0.06)] [&_.leaflet-popup-content-wrapper]:rounded-[1.5rem] [&_.leaflet-popup-content-wrapper]:shadow-[0_8px_30px_rgba(16,24,40,0.18)] [&_.leaflet-popup-content]:m-4">
        <MapContainer center={userPos ? [userPos.lat, userPos.lng] : DEFAULT_CENTER} zoom={userPos ? USER_ZOOM : DEFAULT_ZOOM} scrollWheelZoom={false} className="h-[26rem] w-full">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <MapSync active={active} userPos={userPos} />
          <LiveLayer onData={setLive} onState={setLoad} />
          {userPos && (
            <Marker position={[userPos.lat, userPos.lng]} icon={USER_ICON}>
              <Popup><div className="text-sm font-extrabold text-slate-900">Lokasi Anda</div></Popup>
            </Marker>
          )}
          {shown.map((p) => (
            <Marker key={p.id} position={[p.lat, p.lng]} icon={pinIcon(p)}>
              <Popup>
                <div className="min-w-[200px]">
                  <div className="text-sm font-extrabold text-slate-900">{p.name}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white" style={{ background: CAT_META[p.cat].color }}>{CAT_META[p.cat].label}</span>
                    {p.status && <span className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white" style={{ background: STATUS_COLOR[p.status] }}>{p.status}</span>}
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">Data nyata · {p.real}</span>
                  </div>
                  <div className="mt-2 text-xs leading-relaxed text-slate-600">{p.desc}</div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {LOAD_TEXT[load] && (
        <p role="status" aria-live="polite" className="px-2 text-center text-xs font-semibold text-slate-500">{LOAD_TEXT[load]}</p>
      )}

      <Card className="!p-4">
        <p className="text-xs font-extrabold text-slate-900">Cara membaca penanda</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {[
            { cat: "udara", status: "Aman", t: "Udara", d: "Bening, cincin warna = kualitas udara" },
            { cat: "air", status: null, t: "Air", d: "Biru: sungai dan badan air" },
            { cat: "hutan", status: null, t: "Hutan", d: "Pohon hijau: tutupan hutan" },
            { cat: "limbah", status: null, t: "Limbah", d: "Kuning tua: TPA dan tempat sampah" },
          ].map((x) => (
            <div key={x.cat} className="flex items-center gap-2.5 rounded-[1.25rem] bg-slate-50 p-2.5">
              <span className="shrink-0" dangerouslySetInnerHTML={{ __html: pinIcon(x) .options.html }} />
              <span className="min-w-0">
                <span className="block text-xs font-extrabold text-slate-900">{x.t}</span>
                <span className="block text-[10px] leading-snug text-slate-500">{x.d}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(STATUS_COLOR).map(([k, c]) => (
            <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} /> Udara {k} · {udara.filter((p) => p.status === k).length}
            </span>
          ))}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Semua penanda berasal dari data nyata di area yang sedang kamu lihat dan diperbarui saat peta digeser. Lokasi hutan, air, dan limbah dari OpenStreetMap. Kualitas udara dari perkiraan model Open-Meteo (bukan sensor resmi). Kondisi atau kualitas hutan, air, dan limbah belum diukur, jadi tidak diberi status. Untuk kehilangan hutan di Sumatera Utara, lihat <a href="https://hutansumut.org/peta.html" target="_blank" rel="noopener noreferrer" className="font-bold underline" style={{ color: EMERALD }}>Peta Hutan Sumut</a>.</p>
      </Card>
    </div>
  );
}

const LEVELS = [
  { at: 0, name: "Benih" },
  { at: 60, name: "Tunas" },
  { at: 150, name: "Pohon muda" },
  { at: 300, name: "Pohon rimbun" },
  { at: 500, name: "Hutan kecil" },
];
const IMPACT_G = { 1: 30, 2: 90, 3: 150, 4: 0, 5: 60, 6: 200 }; // estimasi edukatif g CO2e per misi
const DAYS_KEY = "myworld_days_v1";
const dayKey = (d = new Date()) => d.toLocaleDateString("sv-SE");

// Jam hidup: hari berganti otomatis (tengah malam, saat tab dibuka lagi, saat fokus kembali)
function useClock() {
  const calc = () => {
    const n = new Date();
    return { today: dayKey(n), msLeft: new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n };
  };
  const [c, setC] = useState(calc);
  useEffect(() => {
    const tick = () => setC((p) => {
      const n = calc();
      return n.today === p.today && Math.floor(n.msLeft / 60000) === Math.floor(p.msLeft / 60000) ? p : n;
    });
    const iv = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", tick); window.removeEventListener("focus", tick); };
  }, []);
  return c;
}
const fmtLeft = (ms) => {
  const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60);
  return h ? `${h} jam ${m % 60} menit` : `${m} menit`;
};
function loadDays() {
  try { return JSON.parse(localStorage.getItem(DAYS_KEY)) || {}; } catch (e) { return {}; }
}
function stats(days) {
  let pts = 0, g = 0;
  Object.values(days).forEach((ids) => ids.forEach((id) => {
    const m = MISSIONS.find((x) => x.id === id);
    if (m) { pts += m.p; g += IMPACT_G[id] || 0; }
  }));
  let streak = 0;
  const d = new Date();
  if (!(days[dayKey(d)] || []).length) d.setDate(d.getDate() - 1);
  while ((days[dayKey(d)] || []).length) { streak++; d.setDate(d.getDate() - 1); }
  return { pts, g, streak };
}

/* ---------- CUACA (Open-Meteo, tanpa API key) ---------- */
// Cuaca dan kualitas udara berasal dari model Open-Meteo, bukan sensor resmi.
// Tampilan tetap untuk demo/tangkapan layar. Ubah menjadi null agar kartu memakai data cuaca langsung.
const DEMO_WEATHER = { place: "Sipahutar", data: { temp: 26, rain: 0, code: 0, uv: 6, aqi: 35 } };

function useWeather(pos) {
  const lat = pos ? pos.lat : DEFAULT_CENTER[0];
  const lng = pos ? pos.lng : DEFAULT_CENTER[1];
  const [w, setW] = useState({ status: "loading", data: null });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    if (DEMO_WEATHER) { setW({ status: "ready", data: DEMO_WEATHER.data }); return; }
    let off = false;
    setW({ status: "loading", data: null });
    const wx = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,weather_code,uv_index&timezone=auto`;
    const aq = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi`;
    Promise.allSettled([fetch(wx).then((r) => r.json()), fetch(aq).then((r) => r.json())]).then(([a, b]) => {
      if (off) return;
      const c = a.status === "fulfilled" ? a.value?.current : null;
      if (!c || typeof c.temperature_2m !== "number") { setW({ status: "error", data: null }); return; }
      const aqi = b.status === "fulfilled" ? b.value?.current?.us_aqi : null;
      setW({ status: "ready", data: { temp: c.temperature_2m, rain: c.precipitation || 0, code: c.weather_code, uv: c.uv_index, aqi: typeof aqi === "number" ? aqi : null } });
    });
    return () => { off = true; };
  }, [lat, lng, tick]);
  return { ...w, retry };
}

/* ---------- NAMA TEMPAT (Nominatim / OpenStreetMap), di-cache agar hemat permintaan ---------- */
const PLACE_KEY = "myworld_place_v1";
function readPlaceCache() {
  try { return JSON.parse(localStorage.getItem(PLACE_KEY)) || {}; } catch (e) { return {}; }
}
function usePlaceName(pos) {
  const [name, setName] = useState(null);
  const lat = pos ? pos.lat : null;
  const lng = pos ? pos.lng : null;
  useEffect(() => {
    if (DEMO_WEATHER) { setName(DEMO_WEATHER.place); return; }
    if (lat === null || lng === null) { setName(null); return; }
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`; // ketelitian ±110 m
    const cached = readPlaceCache()[key];
    if (cached) { setName(cached); return; }
    const ctrl = new AbortController();
    fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&accept-language=id&lat=${lat}&lon=${lng}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        const a = j?.address || {};
        const n = a.village || a.suburb || a.neighbourhood || a.hamlet || a.town || a.city_district || a.city || a.municipality || a.county || null;
        if (!n) return;
        setName(n);
        try {
          let c = readPlaceCache();
          if (Object.keys(c).length > 20) c = {};
          c[key] = n;
          localStorage.setItem(PLACE_KEY, JSON.stringify(c));
        } catch (e) { /* abaikan */ }
      })
      .catch(() => { /* gagal: tetap memakai "lokasimu" */ });
    return () => ctrl.abort();
  }, [lat, lng]);
  return name;
}

const isRainy = (d) => d.rain > 0 || (d.code >= 51 && d.code <= 99);

function weatherLabel(d) {
  const c = d.code;
  if (c === 0) return "Cerah";
  if (c === 1 || c === 2) return "Cerah berawan";
  if (c === 3) return "Berawan";
  if (c === 45 || c === 48) return "Berkabut";
  if (c >= 95) return "Badai petir";
  if (c >= 80) return "Hujan deras";
  if (c >= 61) return "Hujan";
  if (c >= 51) return "Gerimis";
  return isRainy(d) ? "Hujan" : "Berawan";
}

// Satu kalimat saran, menyesuaikan cuaca di lokasi saat ini
function weatherAdvice(d, place) {
  if (d.aqi !== null && d.aqi > 100)
    return `Udara kurang sehat di ${place}. Kurangi motor untuk jarak dekat, jangan bakar sampah, dan pakai masker bila perlu keluar.`;
  if (isRainy(d))
    return `Sedang hujan di ${place}. Tampung air hujan untuk menyiram tanaman dan jemur pakaian di dalam ruangan, tanpa mesin pengering.`;
  if (d.temp >= 30)
    return `Cuaca panas di ${place}. Jaga suhu pendingin ruangan tetap efisien di 25–26°C dan hindari penggunaan plastik sekali pakai hari ini.`;
  if (d.temp <= 24)
    return `Cuaca sejuk di ${place}. Cukup buka jendela atau pakai kipas tanpa AC, hemat listrik sekaligus menekan emisi.`;
  return `Cuaca bersahabat di ${place}. Jemur pakaian di bawah matahari, berjalan kaki untuk jarak dekat, dan bawa tumbler sendiri.`;
}

function WeatherCard({ pos, onNavigate }) {
  const { status, data, retry } = useWeather(pos);
  const placeName = usePlaceName(pos);
  if (status === "loading") return <Card className="!p-4"><p className="text-xs font-medium text-slate-500">Memuat cuaca…</p></Card>;
  if (status === "error") return (
    <Card className="!p-4">
      <p className="text-sm font-semibold text-slate-600">Cuaca belum bisa dimuat. Periksa koneksi internet, lalu coba lagi.</p>
      <button onClick={retry} className="mt-3 rounded-full bg-[#027A48] px-4 py-2 text-xs font-extrabold text-white">Coba lagi</button>
    </Card>
  );

  const place = DEMO_WEATHER ? DEMO_WEATHER.place : pos ? placeName || "lokasimu" : "Tarutung";
  const Icon = isRainy(data) ? CloudRain : data.code <= 1 ? Sun : Cloud;

  return (
    <Card className="bg-gradient-to-br from-sky-100 via-white to-amber-50 !p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-extrabold leading-snug text-slate-900">
          {weatherLabel(data)} di {place}, {Math.round(data.temp)}°C
        </h2>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white shadow-[0_2px_8px_rgba(16,24,40,0.08)]">
          <Icon size={22} color={EMERALD} />
        </span>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{weatherAdvice(data, place)}</p>

      <div className="mt-4 flex gap-2">
        <button onClick={() => onNavigate?.("map")}
          className="rounded-full px-4 py-2 text-xs font-extrabold text-white transition-transform active:scale-[0.97]"
          style={{ background: EMERALD }}>
          Lihat Peta
        </button>
        <button onClick={() => onNavigate?.("missions")}
          className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 transition-transform active:scale-[0.97]">
          Misi Ekologi
        </button>
      </div>
    </Card>
  );
}

function Missions({ days, setDays, today, msLeft, onToast }) {
  const done = new Set(days[today] || []);
  const total = MISSIONS.reduce((a, m) => a + m.p, 0);
  const todayPts = MISSIONS.filter((m) => done.has(m.id)).reduce((a, m) => a + m.p, 0);
  const pct = Math.round((todayPts / total) * 100);
  const { pts, g, streak } = stats(days);
  const li = LEVELS.reduce((acc, l, i) => (pts >= l.at ? i : acc), 0);
  const next = LEVELS[li + 1];
  const lvlPct = next ? Math.round(((pts - LEVELS[li].at) / (next.at - LEVELS[li].at)) * 100) : 100;
  const animG = useAnimatedNumber(g, 600);
  const tip = TIPS[Number(today.slice(8)) % TIPS.length];

  const flip = (id) => setDays((d) => {
    const cur = new Set(d[today] || []);
    cur.has(id) ? cur.delete(id) : cur.add(id);
    return { ...d, [today]: [...cur] };
  });
  const toggle = (id) => {
    const was = done.has(id);
    const m = MISSIONS.find((x) => x.id === id);
    flip(id);
    onToast?.(was ? `Misi dibatalkan: ${m.t}` : `Misi selesai! +${m.p} poin`, () => flip(id));
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Perjalananmu menuju hutan kecil</p>
            <h2 className="text-xl font-extrabold text-slate-900">{LEVELS[li].name}</h2>
          </div>
          <p className="text-3xl font-extrabold" style={{ color: EMERALD }}>{pts}<span className="text-sm font-semibold text-slate-400"> poin</span></p>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full" style={{ width: `${lvlPct}%`, background: EMERALD, transition: "width 900ms cubic-bezier(.22,1,.36,1)" }} />
        </div>
        <p className="mt-2 text-xs font-medium text-slate-500">
          {next ? `${next.at - pts} poin lagi menuju ${next.name}` : "Kamu sudah mencapai puncak: Penjaga Bumi"}
        </p>
        <div className="mt-4 flex items-start justify-between">
          {LEVELS.map((l, i) => (
            <div key={l.name} className="flex w-14 flex-col items-center gap-1.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors"
                style={{ borderColor: i <= li ? EMERALD : "#D0D5DD", background: i <= li ? EMERALD : "#fff" }}>
                {i <= li ? <Check size={15} color="#fff" strokeWidth={3} /> : <span className="text-[11px] font-bold text-slate-400">{l.at}</span>}
              </span>
              <span className={`text-center text-[10px] font-bold leading-tight ${i <= li ? "text-slate-800" : "text-slate-400"}`}>{l.name}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="!p-4 !bg-amber-50">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Flame size={14} color={EMERALD} /> Beruntun</p>
          <p className="mt-1 text-xl font-extrabold text-slate-900">{streak} <span className="text-sm font-semibold text-slate-400">hari</span></p>
        </Card>
        <Card className="!p-4 !bg-emerald-50">
          <p className="text-xs font-semibold text-slate-500">Dampak total (estimasi)</p>
          <p className="mt-1 text-xl font-extrabold" style={{ color: EMERALD }}>{Math.round(animG)} <span className="text-sm font-semibold text-slate-400">g CO₂e</span></p>
        </Card>
      </div>

      <Card className="!p-4 !bg-orange-50">
        <div className="flex items-center justify-between">
          <p className="text-sm font-extrabold text-slate-900">Misi hari ini</p>
          <p className="text-sm font-extrabold" style={{ color: EMERALD }}>{pct}%</p>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full" style={{ width: `${pct}%`, background: EMERALD, transition: "width 900ms cubic-bezier(.22,1,.36,1)" }} />
        </div>
        <p className="mt-2 text-xs font-medium text-slate-500">{done.size} dari {MISSIONS.length} misi selesai · misi baru muncul otomatis dalam {fmtLeft(msLeft)}</p>
      </Card>

      <Card className="!p-4 !bg-sky-50">
        <p className="text-xs font-bold text-sky-700">Fakta hari ini</p>
        <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-700">{tip}</p>
      </Card>

      <div className="space-y-3">
        {MISSIONS.map(({ id, t, d, p, icon: Icon }) => {
          const on = done.has(id);
          const col = MISSION_COLORS[id] || EMERALD;
          const isNext = !on && MISSIONS.find((m) => !done.has(m.id))?.id === id;
          return (
            <button key={id} onClick={() => toggle(id)}
              aria-pressed={on} className={`flex w-full items-center gap-4 rounded-[2rem] bg-white p-4 text-left shadow-[0_8px_30px_rgba(16,24,40,0.06)] transition-transform active:scale-[0.99] ${isNext ? "ring-2 ring-emerald-500/40" : ""}`}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors"
                style={{ background: on ? col : col + "26" }}>
                <Icon size={22} color={on ? "#fff" : col} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-extrabold transition-colors ${on ? "text-slate-400 line-through" : "text-slate-900"}`}>{t}</span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">{d}</span>
                <span className="mt-1 block text-xs font-bold" style={{ color: col }}>+{p} poin · {id === 4 ? "dampaknya dihitung di tab Beranda" : `hemat ±${IMPACT_G[id]} g CO₂e`}</span>
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-all"
                style={{ borderColor: on ? EMERALD : "#D0D5DD", background: on ? EMERALD : "#fff" }}>
                {on && <Check size={15} color="#fff" strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>

      {pct === 100 && (
        <Card className="flex items-center gap-3 !bg-emerald-50">
          <ShieldCheck size={24} color={EMERALD} />
          <p className="text-sm font-bold" style={{ color: EMERALD }}>Semua misi hari ini beres. Terima kasih sudah ikut merawat bumi. Misi baru hadir dalam {fmtLeft(msLeft)}.</p>
        </Card>
      )}
      <p className="text-center text-xs text-slate-500">Misi baru muncul otomatis tiap pergantian hari. Poin dan runtunmu tersimpan di perangkat ini.</p>
    </div>
  );
}

const TITLES = { home: "Beranda", sim: "Simulator Jejak", missions: "Misi Harian", map: "Peta Ekologi" };
const GeoTab = memo(GeoHealth);
const SimulatorTab = memo(Simulator);
const MapTab = memo(EcoMap);
const MissionsTab = memo(Missions);

/* ---------- APP SHELL ---------- */
const TABS = [
  { key: "home", label: "Beranda", icon: Home, color: "#027A48" },
  { key: "sim", label: "Simulasi", icon: TreePine, color: "#7C3AED" },
  { key: "missions", label: "Misi", icon: ListChecks, color: "#EA580C" },
  { key: "map", label: "Peta Ekologi", icon: MapPin, color: "#0284C7" },
];

const TodayStrip = memo(function TodayStrip({ grams, streak, doneCount, total, onNavigate }) {
  const tiles = [
    { label: "Dihemat", value: `${grams} g`, sub: "CO₂e", icon: Leaf, color: "#027A48", bg: "#E6F7EE", go: "home" },
    { label: "Beruntun", value: `${streak} hari`, sub: "tanpa putus", icon: Flame, color: "#EA580C", bg: "#FFF1E6", go: "missions" },
    { label: "Misi", value: `${doneCount}/${total}`, sub: "hari ini", icon: ListChecks, color: "#7C3AED", bg: "#F1EBFF", go: "missions" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {tiles.map(({ label, value, sub, icon: Icon, color, bg, go }) => (
        <button key={label} onClick={() => onNavigate(go)}
          className="flex flex-col items-start gap-1 rounded-[1.5rem] p-3 text-left transition-transform active:scale-95" style={{ background: bg }}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white"><Icon size={16} color={color} /></span>
          <span className="text-[11px] font-bold text-slate-500">{label}</span>
          <span className="text-base font-extrabold leading-none" style={{ color }}>{value}</span>
          <span className="text-[10px] font-semibold text-slate-400">{sub}</span>
        </button>
      ))}
    </div>
  );
});

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(onClose, 5000);
    return () => clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div role="status" aria-live="polite"
      className="fixed inset-x-4 bottom-28 z-[55] mx-auto flex max-w-md items-center justify-between gap-3 rounded-full bg-slate-900 px-5 py-3 text-sm font-bold text-white shadow-[0_12px_30px_rgba(16,24,40,0.3)]">
      <span className="min-w-0 truncate">{toast.msg}</span>
      {toast.undo && (
        <button onClick={() => { toast.undo(); onClose(); }} className="shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-emerald-300">Urungkan</button>
      )}
    </div>
  );
}

/* ---------- NOTIFIKASI: CUACA, UDARA, DAN RUNTUNAN MISI ---------- */
const NOTIF_KEY = "myworld_notif_v1";
function loadNotif() {
  try {
    const j = JSON.parse(localStorage.getItem(NOTIF_KEY));
    return { read: j?.read || {}, shown: j?.shown || {}, browser: !!j?.browser };
  } catch (e) { return { read: {}, shown: {}, browser: false }; }
}
const MILESTONES = [100, 60, 30, 14, 7, 3];

function buildAlerts({ data, place, streak, doneCount, msLeft, today }) {
  const out = [];
  if (data) {
    const aqi = data.aq && data.aq.aqi != null ? Math.round(data.aq.aqi) : null;
    if (aqi != null && aqi > 60) out.push({ id: `udara-${today}`, kind: "udara", level: "bad", title: "Kualitas udara buruk", short: "Pakai masker saat keluar rumah.", body: `Udara di ${place} tidak sehat (AQI ${aqi}). Pakai masker saat keluar rumah dan kurangi aktivitas di luar ruangan.` });
    else if (aqi != null && aqi > 40) out.push({ id: `udara-${today}`, kind: "udara", level: "mid", title: "Kualitas udara sedang", short: "Kelompok sensitif sebaiknya pakai masker.", body: `AQI di ${place} ${aqi}. Penderita asma, anak, dan lansia disarankan memakai masker saat di luar ruangan.` });
    if (data.cur.app >= 35 || data.cur.temp >= 32) out.push({ id: `panas-${today}`, kind: "panas", level: "mid", title: "Cuaca terik", short: "Minum cukup air dan hindari siang hari.", body: `Suhu terasa ${Math.round(data.cur.app)}°C di ${place}. Minum cukup air dan hindari aktivitas di luar pada siang hari.` });
    const rain = data.hourly.rain[0] ?? 0;
    if (rain >= 60) out.push({ id: `hujan-${today}`, kind: "hujan", level: "mid", title: "Kemungkinan hujan", short: "Bawa payung atau jas hujan.", body: `Peluang hujan ${Math.round(rain)}% di ${place}. Bawa payung atau jas hujan, dan tampung airnya untuk menyiram tanaman.` });
  }
  if (doneCount > 0) {
    if (MILESTONES.includes(streak)) out.push({ id: `runtun-capai-${streak}`, kind: "runtun", level: "ok", title: `Runtunan ${streak} hari tercapai`, short: "Pertahankan terus.", body: `Kamu menyelesaikan misi ${streak} hari berturut-turut. Pertahankan, ya.` });
    else out.push({ id: `runtun-jaga-${today}`, kind: "runtun", level: "ok", title: `Runtunan ${streak} hari terjaga`, short: "Satu misi hari ini sudah beres.", body: "Satu misi hari ini sudah beres. Lanjutkan besok untuk menambah runtunanmu." });
  } else if (streak > 0) {
    out.push({ id: `runtun-risiko-${today}`, kind: "runtun", level: "bad", title: `Runtunan ${streak} hari terancam putus`, short: "Selesaikan satu misi hari ini.", body: `Selesaikan satu misi hari ini agar runtunanmu tidak putus. Sisa waktu ${fmtLeft(msLeft)}.` });
  } else {
    out.push({ id: `runtun-mulai-${today}`, kind: "runtun", level: "mid", title: "Mulai runtunanmu", short: "Selesaikan satu misi hari ini.", body: "Selesaikan satu misi hari ini untuk memulai runtunan harianmu." });
  }
  const rank = { bad: 0, mid: 1, ok: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

const ALERT_ICON = { udara: [ShieldCheck, "#0EA5E9"], panas: [Thermometer, "#F97316"], hujan: [CloudRain, "#2563EB"], runtun: [Flame, "#EA580C"] };
const LEVEL_PILL = { bad: ["Penting", "bg-rose-100 text-rose-700"], mid: ["Perhatian", "bg-amber-100 text-amber-700"], ok: ["Info", "bg-emerald-100 text-emerald-700"] };

function NotifSheet({ items, read, browser, perm, onToggleBrowser, onReadAll, onTest, onClose }) {
  const unsupported = typeof Notification === "undefined";
  return (
    <div className="fixed inset-0 z-[60] flex items-end bg-black/40" onClick={() => onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Notifikasi" onClick={(e) => e.stopPropagation()}
        className="mx-auto max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-white p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">Notifikasi</h2>
          <button onClick={onReadAll} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600">Tandai semua dibaca</button>
        </div>
        <div className="mt-4 space-y-2.5">
          {items.map((a) => {
            const [Icon, c] = ALERT_ICON[a.kind], [lt, lc] = LEVEL_PILL[a.level], unread = !read[a.id];
            return (
              <div key={a.id} className="flex gap-3 rounded-[1.5rem] bg-slate-50 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: c + "26" }}><Icon size={18} color={c} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-extrabold text-slate-900">{a.title}</p>
                    {unread && <span aria-label="belum dibaca" className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">{a.body}</p>
                  <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${lc}`}>{lt}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-5 rounded-[1.5rem] border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-extrabold text-slate-900">Notifikasi di peramban</p>
              <p className="text-xs text-slate-500">
                {unsupported ? "Peramban ini belum mendukung notifikasi sistem. Pemberitahuan tetap tampil di sini."
                  : perm === "denied" ? "Izin diblokir. Ubah di pengaturan situs pada peramban."
                  : "Muncul sebagai pemberitahuan sistem saat MyWORLD terbuka."}
              </p>
            </div>
            <button role="switch" aria-checked={browser} aria-label="Notifikasi di peramban" disabled={unsupported || perm === "denied"} onClick={onToggleBrowser}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${browser ? "" : "bg-slate-300"}`} style={browser ? { background: EMERALD } : undefined}>
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${browser ? "left-[1.4rem]" : "left-0.5"}`} />
            </button>
          </div>
          <button onClick={onTest} className="mt-3 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700">Coba notifikasi</button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Semua dihitung di perangkatmu dari data cuaca dan catatan misi. Tanpa server, tanpa akun.</p>
        <button onClick={() => onClose()} className="mt-4 w-full rounded-full py-3.5 text-base font-extrabold text-white" style={{ background: EMERALD }}>Tutup</button>
      </div>
    </div>
  );
}

const AppHeader = memo(function AppHeader({ title, grams, pct, unread, onBell }) {
  return (
    <header className="mb-5 flex items-center justify-between">
      <div className="flex min-w-0 items-center gap-2.5">
        <Logo size={40} />
        <div className="min-w-0">
          <h1 className="flex items-end leading-none" aria-label="MyWORLD">
            <span className="bg-gradient-to-r from-emerald-600 to-cyan-500 bg-clip-text pb-1 pr-1 text-[0.95rem] font-normal tracking-normal text-transparent"
              style={{ fontFamily: "'Pacifico', 'Dancing Script', cursive" }}>MyWORLD</span>
            <span aria-hidden="true" className="mb-[0.45rem] ml-0.5 h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: "radial-gradient(circle at 35% 35%, #FFD84D, #FB923C)" }} />
          </h1>
          <p className="text-xs font-medium text-slate-500">{title}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <span className="rounded-full bg-emerald-100 px-2.5 py-1.5 text-[11px] font-bold" style={{ color: EMERALD }}>
          {grams} g hemat
        </span>
        <span className="rounded-full bg-amber-100 px-2.5 py-1.5 text-[11px] font-bold text-amber-800">
          {pct}% misi
        </span>
        <button onClick={onBell} aria-label={`Notifikasi, ${unread} belum dibaca`}
          className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-700 shadow-[0_4px_14px_rgba(16,24,40,0.08)] transition-transform active:scale-95">
          <Bell size={17} />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">{unread}</span>
          )}
        </button>
      </div>
    </header>
  );
});

const TabBar = memo(function TabBar({ tab, onChange }) {
  return (
      <nav className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-full border border-white/70 bg-white/70 p-2 shadow-[0_12px_40px_rgba(16,24,40,0.14)] backdrop-blur-xl">
        <div className="grid grid-cols-4 gap-1">
          {TABS.map(({ key, label, icon: Icon, color }, i) => {
            const on = tab === key;
            return (
              <button key={key} onClick={() => onChange(key)} aria-current={on ? "page" : undefined} title={`${label} (tekan ${i + 1})`} aria-keyshortcuts={String(i + 1)}
                className="flex flex-col items-center gap-1 rounded-full py-2.5 transition-all"
                style={{ background: on ? color : "transparent", boxShadow: on ? `0 6px 16px ${color}55` : "none" }}>
                <Icon size={21} color={on ? "#fff" : "#667085"} strokeWidth={on ? 2.4 : 2} />
                <span className={`text-[11px] font-bold ${on ? "text-white" : "text-slate-500"}`}>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
  );
});

function AboutSheet({ onClose }) {
  return (
        <div className="fixed inset-0 z-[60] flex items-end bg-black/40" onClick={() => onClose()}>
          <div role="dialog" aria-modal="true" aria-label="Tentang MyWORLD" onClick={(e) => e.stopPropagation()}
            className="mx-auto max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-white p-6 text-sm leading-relaxed text-slate-600">
            <h2 className="text-lg font-extrabold text-slate-900">Tentang MyWORLD</h2>
            <p className="mt-1">Aplikasi kecil untuk merawat bumi lewat kebiasaan harian, dari udara yang kita hirup sampai meja makan.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Privasi</h3>
            <p>Tidak ada login dan tidak ada akses ke data pribadimu. Semua perhitungan berjalan di browser. Tidak ada server MyWORLD yang menyimpan datamu. Misi, poin, dan statistik hanya tersimpan di browser perangkat ini, dan hilang bila data browser dihapus.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Sumber dan batas angka</h3>
            <p>Semua angka adalah estimasi edukatif untuk menumbuhkan kesadaran, bukan audit karbon. Faktor emisi memakai rata-rata yang lazim dipakai: kisaran emisi listrik dan transportasi dari rujukan umum seperti IPCC dan IEA. Hasil nyata berbeda untuk tiap orang.</p>
            <p className="mt-2">Data cuaca dan kualitas udara berasal dari Open-Meteo.com (lisensi CC BY 4.0). Angkanya hasil model, bukan sensor resmi. Nama tempat berasal dari OpenStreetMap (Nominatim), © kontributor OpenStreetMap. Koordinat lokasimu dikirim ke Open-Meteo dan OpenStreetMap hanya untuk cuaca dan nama tempat.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Pemrosesan Lokal</h3>
            <p>Skor risiko kesehatan dihitung di perangkatmu dari data Open-Meteo. Skornya indikatif untuk edukasi, bukan diagnosis medis.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Peta Ekologi</h3>
            <p>Lokasi hutan, air, dan limbah pada peta berasal dari data nyata OpenStreetMap (Overpass API), dan titik udara dari perkiraan model Open-Meteo. Kondisi atau kualitas hutan, air, dan limbah belum diukur oleh MyWORLD, jadi tidak diberi status. Batas area peta yang sedang kamu lihat dikirim ke Overpass API dan Open-Meteo untuk memuat titik, tanpa data pribadi lain.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Notifikasi</h3>
            <p>Peringatan cuaca, kualitas udara, dan runtunan misi dihitung di perangkatmu dari data Open-Meteo dan catatan misi. Notifikasi peramban hanya aktif bila kamu mengizinkannya dan hanya muncul saat MyWORLD terbuka.</p>
            <h3 className="mt-4 font-extrabold text-slate-900">Pintasan</h3>
            <p>Tekan 1 sampai 4 untuk pindah tab, dan Esc untuk menutup jendela ini.</p>
            <button onClick={() => onClose()} className="mt-5 w-full rounded-full py-3.5 text-base font-extrabold text-white" style={{ background: EMERALD }}>Tutup</button>
          </div>
        </div>
  );
}

export default function App() {
  // Tab aktif disimpan di URL hash, jadi saat halaman di-refresh tetap di tab yang sama
  const [tab, setTabState] = useState(() => {
    const h = window.location.hash.replace("#", "");
    return TABS.some((t) => t.key === h) ? h : "home";
  });
  const setTab = useCallback((k) => {
    setTabState(k);
    try { window.history.replaceState(null, "", `#${k}`); } catch (e) { /* abaikan */ }
  }, []);
  const [days, setDays] = useState(loadDays);
  const { today, msLeft } = useClock();
  const [userPos, setUserPos] = useState(null);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setUserPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => { /* ditolak atau gagal: tetap memakai koordinat bawaan */ },
      { timeout: 10000, maximumAge: 300000 }
    );
  }, []);
  const [about, setAbout] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const notify = useCallback((msg, undo) => setToast({ msg, undo }), []);
  const closeToast = useCallback(() => setToast(null), []);
  // Pintasan keyboard: 1 sampai 4 pindah tab, Esc menutup jendela
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const i = Number(e.key);
      if (i >= 1 && i <= TABS.length) setTab(TABS[i - 1].key);
      else if (e.key === "Escape") { setAbout(false); setNotifOpen(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTab]);
  // Muat font Nunito dari Google Fonts
  useEffect(() => {
    if (document.getElementById("nunito-font")) return;
    const link = document.createElement("link");
    link.id = "nunito-font";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Pacifico&family=Dancing+Script:wght@600;700&display=swap";
    document.head.appendChild(link);
  }, []);
  useEffect(() => {
    try { localStorage.setItem(DAYS_KEY, JSON.stringify(days)); } catch (e) { /* abaikan */ }
  }, [days]);

  const { pct, missionG, streak, doneCount } = useMemo(() => {
    const done = new Set(days[today] || []);
    const total = MISSIONS.reduce((a, m) => a + m.p, 0);
    const got = MISSIONS.filter((m) => done.has(m.id)).reduce((a, m) => a + m.p, 0);
    const st = stats(days);
    return { pct: Math.round((got / total) * 100), missionG: st.g, streak: st.streak, doneCount: done.size };
  }, [days, today]);

  const geo = useGeoData(userPos);
  const place = DEMO_WEATHER ? DEMO_WEATHER.place : userPos ? "lokasimu" : "Tarutung";
  const alerts = useMemo(() => buildAlerts({ data: geo.data, place, streak, doneCount, msLeft, today }), [geo.data, place, streak, doneCount, msLeft, today]);
  const [np, setNp] = useState(loadNotif);
  const npRef = useRef(np);
  npRef.current = np;
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "denied");
  useEffect(() => {
    try { localStorage.setItem(NOTIF_KEY, JSON.stringify(np)); } catch (e) { /* abaikan */ }
  }, [np]);
  const unread = alerts.filter((a) => !np.read[a.id]).length;
  const sysNotify = useCallback((title, body, tag) => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    try { new Notification(title, { body, tag }); } catch (e) { /* abaikan */ }
  }, []);
  // Umumkan peringatan baru satu kali: pemberitahuan singkat di layar, dan notifikasi sistem bila diizinkan
  useEffect(() => {
    const fresh = alerts.filter((a) => a.level !== "ok" && !npRef.current.shown[a.id]);
    if (!fresh.length) return;
    setNp((p) => ({ ...p, shown: { ...Object.fromEntries(Object.entries(p.shown).slice(-60)), ...Object.fromEntries(fresh.map((a) => [a.id, 1])) } }));
    const top = fresh.find((a) => a.level === "bad") || fresh[0];
    notify(`${top.title}. ${top.short}`);
    if (npRef.current.browser) fresh.forEach((a) => sysNotify(a.title, a.body, a.id));
  }, [alerts, notify, sysNotify]);
  const readAll = useCallback(() => setNp((p) => ({ ...p, read: { ...p.read, ...Object.fromEntries(alerts.map((a) => [a.id, 1])) } })), [alerts]);
  const openBell = useCallback(() => { setNotifOpen(true); setAbout(false); }, []);
  const toggleBrowser = useCallback(() => {
    if (npRef.current.browser) { setNp((p) => ({ ...p, browser: false })); return; }
    if (typeof Notification === "undefined") return;
    Notification.requestPermission().then((r) => { setPerm(r); setNp((p) => ({ ...p, browser: r === "granted" })); });
  }, []);
  const testNotif = useCallback(() => {
    notify("Kualitas udara buruk. Contoh notifikasi: pakai masker saat keluar rumah.");
    if (npRef.current.browser) sysNotify("Kualitas udara buruk", "Contoh notifikasi: pakai masker saat beraktivitas di luar ruangan.", "uji");
  }, [notify, sysNotify]);

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-slate-900" style={{ fontFamily: "'Nunito', sans-serif", backgroundImage: "radial-gradient(32rem 24rem at 0% 0%, rgba(125,211,252,0.35), transparent), radial-gradient(28rem 22rem at 100% 12%, rgba(253,224,71,0.22), transparent), radial-gradient(32rem 26rem at 50% 100%, rgba(196,181,253,0.30), transparent)" }}>

      <div className="mx-auto max-w-md px-4 pb-36 pt-6">
        <AppHeader title={TITLES[tab]} grams={missionG} pct={pct} unread={unread} onBell={openBell} />

        <main>
          <div hidden={tab !== "home"} className="space-y-4">
            <TodayStrip grams={missionG} streak={streak} doneCount={doneCount} total={MISSIONS.length} onNavigate={setTab} />
            <WeatherCard pos={userPos} onNavigate={setTab} />
            <GeoTab geo={geo} pos={userPos} />
          </div>
          <div hidden={tab !== "sim"}><SimulatorTab /></div>
          <div hidden={tab !== "map"}><MapTab active={tab === "map"} userPos={userPos} /></div>
          <div hidden={tab !== "missions"}><MissionsTab days={days} setDays={setDays} today={today} msLeft={msLeft} onToast={notify} /></div>
        </main>
        <button onClick={() => setAbout(true)} className="mx-auto mt-6 flex items-center gap-1.5 text-xs font-bold text-slate-500">
          <Info size={13} /> Tentang, privasi, dan sumber angka
        </button>
      </div>

      <Toast toast={toast} onClose={closeToast} />
      <TabBar tab={tab} onChange={setTab} />
      {about && <AboutSheet onClose={() => setAbout(false)} />}
      {notifOpen && <NotifSheet items={alerts} read={np.read} browser={np.browser} perm={perm} onToggleBrowser={toggleBrowser} onReadAll={readAll} onTest={testNotif} onClose={() => setNotifOpen(false)} />}
    </div>
  );
}
