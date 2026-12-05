"use client";

import { useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  ReferenceLine,
  YAxis,
} from "recharts";

import type { AnalyticsSummary } from "@/lib/analytics-summary";
import { prefersReducedMotion } from "@/src/shared/hooks/useAnimations";

// ── Theme-aware chart palette ──────────────────────────────────────────────
const PALETTE = [
  { stroke: "var(--c-blue)", fill: "var(--c-blue-soft)" },
  { stroke: "var(--c-teal)", fill: "var(--c-teal-soft)" },
  { stroke: "var(--c-violet)", fill: "var(--c-violet-soft)" },
  { stroke: "var(--c-amber)", fill: "var(--c-amber-soft)" },
  { stroke: "var(--c-red)", fill: "var(--c-red-soft)" },
];

/**
 * How long each kind of chart takes to draw. A line wipes across a week,
 * so it gets the longest; bars only grow a short way.
 */
const DRAW_MS = { line: 550, pie: 500, bars: 420 } as const;
/** The right-hand card of a row starts this much after the left one. */
const PAIR_OFFSET_MS = 70;

// Recharts Pie types are strict with activeShape; use relaxed alias
const PieAny = Pie as any;

/** The hovered slice grows a little; no shadow filter (costly on every hover). */
function ExplodeSector(props: any) {
  return <Sector {...props} outerRadius={props.outerRadius + 6} />;
}

/** Legend labels in body ink: coloured text is hard to read; the dot carries the colour. */
const legendText = (value: string) => <span style={{ color: "var(--c-text)" }}>{value}</span>;

/** Props for {@link AnalyticsCharts}. */
export interface AnalyticsChartsProps {
  summary: AnalyticsSummary;
}

type Anim = { isAnimationActive: boolean; animationBegin: number; animationDuration: number; animationEasing: "ease-out" };

/**
 * Draws a chart once it is on screen, so a chart below the fold draws when
 * you scroll to it instead of finishing unseen. Its box keeps its size while
 * it waits, so nothing moves. With reduced motion every chart is simply there.
 *
 * `column` is the card's place in its row: the right-hand card starts a beat
 * after the left one, so a row reads left to right like the page.
 */
function Reveal({ kind, column, motion, children }: {
  kind: keyof typeof DRAW_MS;
  column: number;
  motion: boolean;
  children: (anim: Anim) => React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(() => !motion || typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (seen || !el) return;
    // A third of the chart in view: enough to watch it draw, not so much
    // that you look at an empty box first.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  const anim: Anim = {
    isAnimationActive: motion,
    animationBegin: column * PAIR_OFFSET_MS,
    animationDuration: DRAW_MS[kind],
    animationEasing: "ease-out",
  };
  return (
    <div ref={ref} className="h-full w-full">
      {seen ? children(anim) : null}
    </div>
  );
}

// ── Reusable chart card wrapper ────────────────────────────────────────────

function ChartCard({ title, hint, children, className = "" }: { title: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-panel border border-c-border bg-c-surface p-4 ${className}`}>
      <h3 className="text-[13px] font-semibold text-c-text">{title}</h3>
      {hint && <p className="mt-0.5 text-[12px] text-c-muted">{hint}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

/** Placeholder shown when a chart has no data yet. */
function ChartPlaceholder({ hint }: { hint?: string }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-c-border bg-c-surface-2 px-4 text-center">
      <svg className="mb-3 h-10 w-10 text-c-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
      </svg>
      <p className="text-[12px] text-c-muted">Aún no hay suficientes datos</p>
      {hint && <p className="mt-1 text-[12px] text-c-muted">{hint}</p>}
    </div>
  );
}

/**
 * Lazy-loaded Recharts panel — renders all analytics charts.
 */
export function AnalyticsCharts({ summary }: AnalyticsChartsProps) {
  const [motion] = useState(() => !prefersReducedMotion());
  const { sessionsByDay, sessionsByCourse, recentQuizAttempts, repeatedConcepts, quizByCourse, totalSessions } = summary;

  if (totalSessions === 0) {
    return (
      <ChartCard title="Actividad">
        <ChartPlaceholder hint="Subí clases y completá quizzes para ver tus estadísticas." />
      </ChartCard>
    );
  }

  const cards: React.ReactNode[] = [];

  cards.push(
    <ChartCard key="week" title="Clases y repasos · últimos 7 días">
      <div className="h-56 sm:h-64" role="img" aria-label="Gráfico de clases y repasos en los últimos 7 días">
        {sessionsByDay.some((d) => d.sesiones > 0 || d.repasos > 0) ? (
          <Reveal kind="line" column={0} motion={motion}>
            {(a) => <SessionsTrendChart data={sessionsByDay} anim={a} />}
          </Reveal>
        ) : (
          <ChartPlaceholder hint="Subí clases para ver tu actividad semanal." />
        )}
      </div>
    </ChartCard>,
  );

  cards.push(
    <ChartCard key="courses" title="Distribución por materia">
      <div className="h-56 sm:h-64" role="img" aria-label="Gráfico circular de distribución de clases por materia">
        <div className="relative h-full w-full">
          <Reveal kind="pie" column={1} motion={motion}>
          {(a) => (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <PieAny
                data={sessionsByCourse}
                cx="50%" cy="50%"
                innerRadius={52}
                outerRadius={84}
                paddingAngle={2}
                dataKey="value"
                {...a}
                stroke="var(--c-surface)"
                strokeWidth={2}
                activeShape={ExplodeSector}
              >
                {sessionsByCourse.map((_, index) => (
                  <Cell key={`course-${index}`} fill={PALETTE[index % PALETTE.length].stroke} />
                ))}
              </PieAny>
              <Tooltip content={<ChartTooltip />} />
              <Legend verticalAlign="bottom" iconType="circle" iconSize={8} formatter={legendText} wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          )}
          </Reveal>
          {/* Center label as HTML overlay to avoid SVG clipping */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ marginTop: "-12px" }}>
            <div className="flex flex-col items-center">
              <span className="text-[24px] font-bold leading-none tabular-nums text-c-text">{totalSessions}</span>
              <span className="mt-1 text-[11px] leading-tight text-c-muted">{totalSessions === 1 ? "clase" : "clases"}</span>
            </div>
          </div>
        </div>
      </div>
    </ChartCard>,
  );

  if (recentQuizAttempts.length > 0) {
    cards.push(
      <ChartCard key="quiz" title="Evolución de quiz" hint={`Tus últimos ${recentQuizAttempts.length === 1 ? "intento" : `${recentQuizAttempts.length} intentos`}; la línea punteada es el promedio.`}>
        <div className="h-56 sm:h-64" role="img" aria-label="Gráfico de evolución de resultados en quizzes">
          <Reveal kind="line" column={0} motion={motion}>
            {(a) => <QuizTrendChart data={recentQuizAttempts} anim={a} />}
          </Reveal>
        </div>
      </ChartCard>,
    );
  }

  if (quizByCourse.length > 0) {
    cards.push(
      <ChartCard key="quiz-course" title="Quiz por materia" hint="Promedio de tus quizzes; arriba, la materia que más te cuesta.">
        <div style={{ height: Math.max(120, quizByCourse.length * 40 + 24) }} role="img" aria-label="Promedio de quiz por materia">
          <Reveal kind="bars" column={1} motion={motion}>
          {(a) => (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={quizByCourse} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
              <XAxis type="number" domain={[0, 100]} hide />
              <YAxis dataKey="course" type="category" {...AXIS} width={140} />
              <Tooltip
                cursor={{ fill: "var(--c-surface-2)" }}
                content={({ active, payload }: any) =>
                  active && payload?.length ? (
                    <ChartTooltip
                      active
                      label={payload[0].payload.course}
                      payload={[{ name: "Promedio", value: `${payload[0].value}% en ${payload[0].payload.attempts} ${payload[0].payload.attempts === 1 ? "intento" : "intentos"}` }]}
                    />
                  ) : null
                }
              />
              <Bar dataKey="score" fill="var(--c-violet)" radius={[0, 4, 4, 0]} maxBarSize={18} {...a}>
                <LabelList className={a.isAnimationActive ? "chart-land" : undefined} dataKey="score" position="right" formatter={(v: any) => `${v}%`} style={{ fontSize: 12, fill: "var(--c-text)" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          )}
          </Reveal>
        </div>
      </ChartCard>,
    );
  }

  if (repeatedConcepts.length > 0) {
    cards.push(
      <ChartCard key="concepts" title="Conceptos que se repiten" hint="Aparecen en más de una clase: conviene tenerlos claros.">
        <div style={{ height: Math.max(120, repeatedConcepts.length * 32 + 24) }} role="img" aria-label="Conceptos que aparecen en más de una clase">
          <Reveal kind="bars" column={0} motion={motion}>
          {(a) => (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={repeatedConcepts} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
              <XAxis type="number" hide allowDecimals={false} />
              <YAxis dataKey="term" type="category" {...AXIS} width={140} />
              <Tooltip
                cursor={{ fill: "var(--c-surface-2)" }}
                content={({ active, payload }: any) =>
                  active && payload?.length ? (
                    <ChartTooltip active label={payload[0].payload.term} payload={[{ name: "Clases", value: payload[0].value }]} />
                  ) : null
                }
              />
              <Bar dataKey="count" fill="var(--c-teal)" radius={[0, 4, 4, 0]} maxBarSize={16} {...a}>
                <LabelList className={a.isAnimationActive ? "chart-land" : undefined} dataKey="count" position="right" formatter={(v: any) => `${v} clases`} style={{ fontSize: 12, fill: "var(--c-muted)" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          )}
          </Reveal>
        </div>
      </ChartCard>,
    );
  }

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      {cards.map((card, i) =>
        // An odd last card spans both columns instead of leaving a hole.
        i === cards.length - 1 && cards.length % 2 === 1 ? (
          <div key={i} className="xl:col-span-2">{card}</div>
        ) : (
          card
        ),
      )}
    </div>
  );
}

// ── Shared custom tooltip (for bar/pie charts) ─────────────────────────────

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "var(--c-surface)",
        border: "1px solid var(--c-border)",
        borderRadius: 10,
        padding: "10px 14px",
        boxShadow: "0 8px 32px rgba(0,0,0,0.12)",
        fontSize: 12,
      }}
    >
      <p style={{ margin: 0, fontWeight: 600, color: "var(--c-text)", marginBottom: 4 }}>
        {label}
      </p>
      {payload.map((entry: any, i: number) => (
        <p key={i} style={{ margin: 0, color: entry.color || "var(--c-muted)", lineHeight: 1.5 }}>
          {entry.name}: <strong>{entry.value}</strong>
        </p>
      ))}
    </div>
  );
}

const AXIS = { stroke: "var(--c-muted)", tick: { fontSize: 11 }, tickLine: false, axisLine: false } as const;
const CURSOR = { stroke: "var(--c-muted)", strokeDasharray: "4 4", strokeOpacity: 0.5 };

/** Sessions and reviews per day: two lines with a soft area under each. */
function SessionsTrendChart({ data, anim }: { data: { date: string; sesiones: number; repasos: number }[]; anim: Anim }) {
  const series = [
    { key: "sesiones", name: "Clases", color: "var(--c-blue)", fill: "var(--c-blue-soft)" },
    { key: "repasos", name: "Repasos", color: "var(--c-teal)", fill: "var(--c-teal-soft)" },
  ];
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" vertical={false} />
        <XAxis dataKey="date" {...AXIS} />
        <YAxis {...AXIS} allowDecimals={false} />
        <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
        <Legend iconType="circle" iconSize={8} formatter={legendText} wrapperStyle={{ fontSize: 12 }} />
        {series.map((s) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={s.color}
            strokeWidth={2.5}
            fill={s.fill}
            fillOpacity={0.6}
            dot={false}
            activeDot={{ r: 4 }}
            {...anim}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

/**
 * Quiz score per attempt. Straight segments with a dot per attempt: a
 * smoothed curve over a few attempts invents dips and peaks that never happened.
 */
function QuizTrendChart({ data, anim }: { data: { intento: number; porcentaje: number }[]; anim: Anim }) {
  // The dots and the average line wait for the line: drawn first, they float
  // on their own while the line is still growing towards them.
  // (A timer, not onAnimationEnd: Recharts can report the end early, from
  // the zero-width first layout.)
  const [drawn, setDrawn] = useState(!anim.isAnimationActive);
  useEffect(() => {
    if (drawn) return;
    const id = window.setTimeout(() => setDrawn(true), anim.animationBegin + anim.animationDuration);
    return () => window.clearTimeout(id);
  }, [drawn, anim.animationBegin, anim.animationDuration]);
  if (data.length === 0) return null;
  // The average line and the dots land together as the line arrives, with a
  // short fade, not a pop. Nothing to fade in when the chart never animated.
  const landing = anim.isAnimationActive ? "chart-land" : undefined;
  const average = Math.round(data.reduce((sum, d) => sum + d.porcentaje, 0) / data.length);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--c-border)" vertical={false} />
        <XAxis dataKey="intento" {...AXIS} tickFormatter={(v) => `#${v}`} />
        <YAxis {...AXIS} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} />
        <Tooltip
          cursor={CURSOR}
          content={({ active, payload, label }: any) =>
            active && payload?.length ? (
              <ChartTooltip active payload={[{ ...payload[0], name: "Resultado", value: `${payload[0].value}%` }]} label={`Intento #${label}`} />
            ) : null
          }
        />
        {drawn && (
        <ReferenceLine
          className={landing}
          y={average}
          stroke="var(--c-muted)"
          strokeDasharray="4 4"
          label={{ value: `Promedio ${average}%`, position: "insideTopRight", fontSize: 11, fill: "var(--c-muted)", className: landing }}
        />
        )}
        <Area
          type="linear"
          dataKey="porcentaje"
          name="Resultado"
          stroke="var(--c-violet)"
          strokeWidth={2.5}
          fill="var(--c-violet-soft)"
          fillOpacity={0.6}
          dot={drawn ? { r: 3, fill: "var(--c-violet)", strokeWidth: 0, className: landing } : false}
          activeDot={{ r: 5 }}
          {...anim}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
