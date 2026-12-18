"use client";

import { useState } from "react";

/** One series only, so no legend. Hover a bar or point for its exact value. Text stays in ink colours. */
type Point = { label: string; value: number };

const W = 560, H = 200, PAD = { l: 34, r: 12, t: 14, b: 26 };

function niceMax(v: number) {
  if (v <= 4) return 4;
  if (v <= 10) return Math.ceil(v / 2) * 2;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p) * p;
}

function Frame({ max, data, children, unit, hover }: { max: number; data: Point[]; children: React.ReactNode; unit: string; hover: number | null }) {
  const ticks = [0, max / 2, max];
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const step = (W - PAD.l - PAD.r) / data.length;
  const p = hover !== null ? data[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block" role="img">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#2C2F33" strokeWidth={1} />
            <text x={PAD.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10} fill="#A3A7AE" fontFamily="var(--font-mono-family, monospace)">{Math.round(t)}</text>
          </g>
        ))}
        {data.map((d, i) => (i % Math.ceil(data.length / 6) === 0 || i === data.length - 1) && (
          <text key={i} x={PAD.l + step * (i + 0.5)} y={H - 8} textAnchor="middle" fontSize={10} fill="#A3A7AE">{d.label}</text>
        ))}
        {children}
      </svg>
      {p && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full bg-inverse text-white text-xs rounded px-2 py-1 whitespace-nowrap"
          style={{ left: `${((PAD.l + step * (hover! + 0.5)) / W) * 100}%`, top: `${(y(p.value) / H) * 100}%` }}
        >
          Week of {p.label}: <b className="font-mono">{p.value}</b> {unit}
        </div>
      )}
    </div>
  );
}

export function BarChart({ data, unit, color = "#F2A900" }: { data: Point[]; unit: string; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 1));
  const step = (W - PAD.l - PAD.r) / data.length;
  const bw = Math.min(28, step - 2);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const base = H - PAD.b;
  return (
    <Frame max={max} data={data} unit={unit} hover={hover}>
      {data.map((d, i) => {
        const x = PAD.l + step * (i + 0.5) - bw / 2, top = y(d.value), h = base - top, r = Math.min(4, h);
        return (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={PAD.l + step * i} y={PAD.t} width={step} height={base - PAD.t} fill="transparent" />
            {h > 0 && (
              <path
                d={`M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z`}
                fill={color}
                opacity={hover === null || hover === i ? 1 : 0.55}
              />
            )}
          </g>
        );
      })}
    </Frame>
  );
}

export function LineChart({ data, unit, color = "#5FD39A" }: { data: Point[]; unit: string; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 1));
  const step = (W - PAD.l - PAD.r) / data.length;
  const x = (i: number) => PAD.l + step * (i + 0.5);
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.value)}`).join(" ");
  return (
    <Frame max={max} data={data} unit={unit} hover={hover}>
      <path d={`${line} L${x(data.length - 1)},${H - PAD.b} L${x(0)},${H - PAD.b} Z`} fill={color} opacity={0.08} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="#ECEDEF" strokeOpacity={0.25} />}
      {data.map((d, i) => (
        <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
          <rect x={PAD.l + step * i} y={PAD.t} width={step} height={H - PAD.t - PAD.b} fill="transparent" />
          {(hover === i || i === data.length - 1) && <circle cx={x(i)} cy={y(d.value)} r={4.5} fill={color} stroke="#35373C" strokeWidth={2} />}
        </g>
      ))}
    </Frame>
  );
}
