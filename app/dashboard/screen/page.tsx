"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BarChart3,
  Boxes,
  CircleCheckBig,
  Clock3,
  Cpu,
  DatabaseZap,
  Gauge,
  KeyRound,
  LineChart,
  ListOrdered,
  Loader2,
  RadioTower,
  RefreshCw,
  Route,
  Send,
  ServerCrash,
  ShieldAlert,
  Signal,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useAuthProfile } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { authedFetch, clearSession, getCachedProfile, getOrFetchProfile } from "@/lib/client-auth";
import { cn, formatNumber, formatTokenCount } from "@/lib/utils";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

type Scope = {
  type: "global" | "user";
  role: "admin" | "user";
  username: string;
};

type RealtimeData = {
  generated_at: string;
  scope: Scope;
  overview: {
    total_requests: number;
    total_tokens: number;
    failed_requests: number;
    rate_limited_requests: number;
    retry_requests: number;
    success_rate: number;
    avg_latency_ms: number;
    avg_output_tps: number;
    active_users: number;
    total_keys: number;
  };
  realtime: {
    requests_1m: number;
    tokens_1m: number;
    failed_1m: number;
    rpm: number;
    tpm: number;
    requests_5m: number;
    tokens_5m: number;
    failed_5m: number;
    rate_limited_5m: number;
    retry_requests_5m: number;
    estimated_peak_concurrency: number;
    estimated_avg_concurrency: number;
  };
  trends: {
    requests_30m: Array<{ minute: string; requests: number; tokens: number; failed_requests: number }>;
    tokens_24h: Array<{ hour: string; requests: number; tokens: number }>;
  };
  top_models: Array<{ model_name: string; request_count: number; total_tokens: number }>;
  top_channels: Array<{ channel_name: string; request_count: number; total_tokens: number }>;
  recent_logs: Array<{
    id: number;
    username: string | null;
    channel_name: string | null;
    model_name: string;
    status_code: number | null;
    total_tokens: number | null;
    latency_ms: number | null;
    route_attempts: number | null;
    error_message: string | null;
    created_at: string;
  }>;
};

type Tone = "cyan" | "emerald" | "amber" | "rose" | "violet" | "blue" | "zinc";
type StreamState = "connecting" | "live" | "reconnecting" | "error";
type MetricKey =
  | "total_requests"
  | "total_tokens"
  | "rpm"
  | "tpm"
  | "success_rate"
  | "peak_concurrency"
  | "failed_5m"
  | "rate_limited_5m"
  | "retry_requests_5m"
  | "requests_5m"
  | "tokens_5m";

const toneClasses: Record<Tone, { border: string; bg: string; text: string; icon: string; glow: string; gradient: string }> = {
  cyan: {
    border: "border-cyan-300/25",
    bg: "bg-cyan-300/8",
    text: "text-cyan-100",
    icon: "border-cyan-300/25 bg-cyan-300/12 text-cyan-100",
    glow: "shadow-[0_0_36px_rgba(34,211,238,0.16)]",
    gradient: "from-cyan-300 via-sky-400 to-blue-500",
  },
  emerald: {
    border: "border-emerald-300/25",
    bg: "bg-emerald-300/8",
    text: "text-emerald-100",
    icon: "border-emerald-300/25 bg-emerald-300/12 text-emerald-100",
    glow: "shadow-[0_0_36px_rgba(16,185,129,0.14)]",
    gradient: "from-emerald-300 via-teal-300 to-cyan-400",
  },
  amber: {
    border: "border-amber-300/25",
    bg: "bg-amber-300/8",
    text: "text-amber-100",
    icon: "border-amber-300/25 bg-amber-300/12 text-amber-100",
    glow: "shadow-[0_0_36px_rgba(245,158,11,0.14)]",
    gradient: "from-amber-300 via-orange-400 to-rose-400",
  },
  rose: {
    border: "border-rose-300/25",
    bg: "bg-rose-300/8",
    text: "text-rose-100",
    icon: "border-rose-300/25 bg-rose-300/12 text-rose-100",
    glow: "shadow-[0_0_36px_rgba(244,63,94,0.14)]",
    gradient: "from-rose-300 via-red-400 to-orange-400",
  },
  violet: {
    border: "border-violet-300/25",
    bg: "bg-violet-300/8",
    text: "text-violet-100",
    icon: "border-violet-300/25 bg-violet-300/12 text-violet-100",
    glow: "shadow-[0_0_36px_rgba(139,92,246,0.14)]",
    gradient: "from-violet-300 via-fuchsia-400 to-cyan-300",
  },
  blue: {
    border: "border-blue-300/25",
    bg: "bg-blue-300/8",
    text: "text-blue-100",
    icon: "border-blue-300/25 bg-blue-300/12 text-blue-100",
    glow: "shadow-[0_0_36px_rgba(59,130,246,0.14)]",
    gradient: "from-blue-300 via-cyan-300 to-emerald-300",
  },
  zinc: {
    border: "border-white/10",
    bg: "bg-white/5",
    text: "text-zinc-50",
    icon: "border-white/10 bg-white/6 text-zinc-200",
    glow: "shadow-[0_0_28px_rgba(148,163,184,0.08)]",
    gradient: "from-zinc-200 via-slate-300 to-zinc-500",
  },
};

function formatDuration(ms: number | null | undefined) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) return "-";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(2)} s`;
  const min = sec / 60;
  if (min < 60) return `${min.toFixed(2)} m`;
  return `${(min / 60).toFixed(2)} h`;
}

function formatDateTime(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatBucketLabel(value: string) {
  const text = String(value);
  if (text.length >= 16) return text.slice(11, 16);
  return text;
}

function formatUtcBucketLabel(value: string) {
  const date = new Date(`${value}Z`);
  if (Number.isNaN(date.getTime())) return formatBucketLabel(value);
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function EmptyBlock({ label = "暂无数据" }: { label?: string }) {
  return (
    <div className="screen-grid flex min-h-40 items-center justify-center rounded-lg border border-dashed border-cyan-200/12 bg-white/[0.03] text-sm text-zinc-500">
      {label}
    </div>
  );
}

function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("screen-panel screen-flow-border min-w-0 rounded-xl border border-white/10 bg-[#08111d]/88 shadow-[0_22px_70px_rgba(0,0,0,0.34)]", className)}>
      {children}
    </section>
  );
}

function PanelTitle({ title, meta, icon: Icon }: { title: string; meta?: string; icon?: LucideIcon }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 px-4 pt-4">
      <div className="flex min-w-0 items-center gap-2">
        {Icon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-cyan-200/15 bg-cyan-300/8 text-cyan-100">
            <Icon className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <h2 className="truncate text-sm font-semibold text-zinc-100">{title}</h2>
      </div>
      {meta ? <span className="shrink-0 font-mono text-[11px] uppercase text-zinc-500">{meta}</span> : null}
    </div>
  );
}

function MeasuredChartFrame({
  children,
  emptyLabel = "图表初始化中",
}: {
  children: (size: { width: number; height: number }) => ReactNode;
  emptyLabel?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const updateSize = (width: number, height: number) => {
      const next = {
        width: Math.max(0, Math.floor(width)),
        height: Math.max(0, Math.floor(height)),
      };
      setSize((current) => (
        current.width === next.width && current.height === next.height ? current : next
      ));
    };

    const measure = () => {
      const rect = element.getBoundingClientRect();
      updateSize(rect.width, rect.height);
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      updateSize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  const ready = size.width > 0 && size.height > 0;

  return (
    <div ref={ref} className="h-full min-h-0 min-w-0">
      {ready ? children(size) : <EmptyBlock label={emptyLabel} />}
    </div>
  );
}

function RollingNumber({
  value,
  changed,
  size,
}: {
  value: string;
  changed: boolean;
  size: "primary" | "secondary" | "inline";
}) {
  return (
    <span className={cn("screen-rolling-number", `screen-rolling-${size}`, changed ? "screen-digit-glow" : "")} aria-label={value}>
      {Array.from(value).map((char, index) => {
        if (/\d/.test(char)) {
          return (
            <span key={index} className="screen-digit-window" aria-hidden="true">
              <span className="screen-digit-strip" style={{ transform: `translateY(-${Number(char)}em)` }}>
                {DIGITS.map((digit) => (
                  <span key={digit} className="screen-digit-cell">{digit}</span>
                ))}
              </span>
            </span>
          );
        }

        return (
          <span key={index} className="screen-digit-symbol" aria-hidden="true">
            {char}
          </span>
        );
      })}
    </span>
  );
}

function PrimaryMetric({
  label,
  value,
  raw,
  unit,
  icon: Icon,
  tone,
  changed,
  online = true,
}: {
  label: string;
  value: string;
  raw: string;
  unit: string;
  icon: LucideIcon;
  tone: Tone;
  changed: boolean;
  online?: boolean;
}) {
  const classes = toneClasses[tone];

  return (
    <div className={cn("screen-panel screen-flow-border relative min-h-[220px] overflow-hidden rounded-xl border p-5 sm:p-6", classes.border, classes.bg, classes.glow)}>
      <div className={cn("absolute inset-x-0 top-0 h-px bg-gradient-to-r", classes.gradient)} />
      <div className={cn("absolute -right-20 -top-20 h-56 w-56 rounded-full blur-3xl", tone === "cyan" ? "bg-cyan-400/12" : "bg-violet-400/12")} />
      <div className="relative flex h-full min-w-0 flex-col justify-between gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase tracking-[0.22em] text-zinc-400">{label}</p>
            <p className="mt-1 text-xs text-zinc-500">{raw}</p>
          </div>
          <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border", classes.icon)}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="min-w-0">
          <div className={cn("break-words font-mono text-5xl font-semibold leading-none tracking-normal sm:text-6xl 2xl:text-7xl", classes.text, changed ? "screen-value-pulse" : "")}>
            <RollingNumber value={value} changed={changed} size="primary" />
          </div>
          <div className={cn(
            "mt-3 inline-flex min-h-6 items-center gap-2 rounded-full border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.2em]",
            changed
              ? "border-cyan-200/15 bg-cyan-300/8 text-cyan-100"
              : online
                ? "border-emerald-200/15 bg-emerald-300/8 text-emerald-100"
                : "border-white/10 bg-white/5 text-zinc-500",
          )}>
            <span className={cn(
              "screen-status-dot h-1.5 w-1.5 rounded-full",
              changed
                ? "screen-status-dot-cyan bg-cyan-300"
                : online
                  ? "screen-status-dot-emerald bg-emerald-300"
                  : "screen-status-dot-muted bg-zinc-500",
            )} />
            {changed ? "Updated" : online ? "Live" : "Standby"}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <div className={cn("h-1 flex-1 rounded-full bg-gradient-to-r", classes.gradient)} />
            <span className="shrink-0 font-mono text-xs uppercase text-zinc-500">{unit}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function SecondaryMetric({
  label,
  value,
  hint,
  icon: Icon,
  tone = "zinc",
  changed = false,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  changed?: boolean;
}) {
  const classes = toneClasses[tone];

  return (
    <div className={cn("screen-panel relative min-h-[104px] overflow-hidden rounded-xl border p-4", classes.border, classes.bg)}>
      <div className={cn("absolute inset-x-0 top-0 h-px bg-gradient-to-r", classes.gradient)} />
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs text-zinc-400">{label}</p>
          <div className={cn("mt-2 break-words font-mono text-2xl font-semibold tracking-normal", classes.text, changed ? "screen-value-pulse" : "")}>
            <RollingNumber value={value} changed={changed} size="secondary" />
          </div>
          {hint ? <p className="mt-1 truncate text-xs text-zinc-500">{hint}</p> : null}
        </div>
        <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border", classes.icon)}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function RankList({
  title,
  rows,
  nameKey,
  icon,
}: {
  title: string;
  rows: Array<{ model_name?: string; channel_name?: string; request_count: number; total_tokens: number }>;
  nameKey: "model_name" | "channel_name";
  icon: LucideIcon;
}) {
  const maxTokens = Math.max(1, ...rows.map((row) => Number(row.total_tokens) || 0));

  return (
    <Panel className="min-h-[300px]">
      <PanelTitle title={title} meta="24H" icon={icon} />
      <div className="space-y-3 p-4">
        {rows.length > 0 ? rows.map((row, index) => {
          const name = String(row[nameKey] ?? "-");
          const percent = Math.max(4, Math.round(((Number(row.total_tokens) || 0) / maxTokens) * 100));
          return (
            <div key={`${name}-${index}`} className="group space-y-1.5 rounded-lg border border-white/[0.06] bg-white/[0.025] px-3 py-2.5 transition-colors hover:border-cyan-200/18 hover:bg-cyan-300/[0.04]">
              <div className="flex items-center gap-3">
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold", index === 0 ? "bg-cyan-300/15 text-cyan-100" : "bg-white/6 text-zinc-300")}>
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-zinc-100" title={name}>{name}</span>
                <span className="shrink-0 font-mono text-xs text-zinc-400">{formatTokenCount(Number(row.total_tokens) || 0)}</span>
              </div>
              <div className="ml-9 h-1.5 overflow-hidden rounded-full bg-white/6">
                <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-emerald-300 to-amber-300 transition-all duration-500" style={{ width: `${percent}%` }} />
              </div>
              <p className="ml-9 font-mono text-[11px] text-zinc-500">{formatNumber(Number(row.request_count) || 0)} requests</p>
            </div>
          );
        }) : (
          <EmptyBlock />
        )}
      </div>
    </Panel>
  );
}

function InlineRollingValue({
  value,
  changed = false,
  className,
}: {
  value: string;
  changed?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("font-mono tabular-nums", className)}>
      <RollingNumber value={value} changed={changed} size="inline" />
    </span>
  );
}

function HealthPanel({ data, changedMetrics }: { data: RealtimeData | null; changedMetrics: Set<MetricKey> }) {
  const failed = data?.realtime.failed_5m ?? 0;
  const limited = data?.realtime.rate_limited_5m ?? 0;
  const retry = data?.realtime.retry_requests_5m ?? 0;
  const statusTone: Tone = failed > 0 || limited > 0 ? "rose" : retry > 0 ? "amber" : "emerald";
  const classes = toneClasses[statusTone];
  const HealthIcon = failed > 0 ? ServerCrash : limited > 0 || retry > 0 ? ShieldAlert : CircleCheckBig;
  const healthItems: Array<{ label: string; value: number; tone: Tone; key: MetricKey }> = [
    { label: "失败", value: failed, tone: "rose", key: "failed_5m" },
    { label: "限流", value: limited, tone: "amber", key: "rate_limited_5m" },
    { label: "重试", value: retry, tone: "cyan", key: "retry_requests_5m" },
  ];

  return (
    <Panel className="min-h-[300px]">
      <PanelTitle title="异常监测" meta="5MIN" icon={ShieldAlert} />
      <div className="space-y-4 p-4">
        <div className={cn("rounded-xl border p-4", classes.border, classes.bg)}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">Gateway Health</p>
              <p className={cn("mt-2 text-3xl font-semibold", classes.text)}>
                {failed > 0 || limited > 0 ? "需关注" : retry > 0 ? "有重试" : "稳定"}
              </p>
            </div>
            <div className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border", classes.icon)}>
              <HealthIcon className="h-5 w-5" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {healthItems.map(({ label, value, tone, key }) => (
            <div key={label} className={cn("rounded-lg border p-3 text-center", toneClasses[tone].border, toneClasses[tone].bg)}>
              <p className="text-xs text-zinc-400">{label}</p>
              <div className={cn("mt-1 font-mono text-2xl font-semibold", toneClasses[tone].text)}>
                <RollingNumber value={formatNumber(value)} changed={changedMetrics.has(key)} size="secondary" />
              </div>
            </div>
          ))}
        </div>

        <div className="screen-grid rounded-lg border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-300">近 5 分钟请求</span>
            <InlineRollingValue value={formatNumber(data?.realtime.requests_5m)} changed={changedMetrics.has("requests_5m")} className="text-sm text-zinc-100" />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-sm text-zinc-300">近 5 分钟 Token</span>
            <InlineRollingValue value={formatTokenCount(data?.realtime.tokens_5m)} changed={changedMetrics.has("tokens_5m")} className="text-sm text-zinc-100" />
          </div>
        </div>
      </div>
    </Panel>
  );
}

export default function DashboardScreenPage() {
  const router = useRouter();
  const initialProfile = useAuthProfile();
  const [role, setRole] = useState<"admin" | "user">(() => initialProfile?.role ?? getCachedProfile()?.role ?? "user");
  const [data, setData] = useState<RealtimeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [streamState, setStreamState] = useState<StreamState>("connecting");
  const [error, setError] = useState("");
  const [changedMetrics, setChangedMetrics] = useState<Set<MetricKey>>(new Set());
  const dataRef = useRef<RealtimeData | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectStreamRef = useRef<() => void>(() => {});
  const streamSeqRef = useRef(0);

  const applyRealtimeData = useCallback((next: RealtimeData) => {
    const previous = dataRef.current;
    const changed = new Set<MetricKey>();
    if (previous) {
      if (previous.overview.total_requests !== next.overview.total_requests) changed.add("total_requests");
      if (previous.overview.total_tokens !== next.overview.total_tokens) changed.add("total_tokens");
      if (previous.realtime.rpm !== next.realtime.rpm) changed.add("rpm");
      if (previous.realtime.tpm !== next.realtime.tpm) changed.add("tpm");
      if (previous.overview.success_rate !== next.overview.success_rate) changed.add("success_rate");
      if (previous.realtime.estimated_peak_concurrency !== next.realtime.estimated_peak_concurrency) changed.add("peak_concurrency");
      if (previous.realtime.failed_5m !== next.realtime.failed_5m) changed.add("failed_5m");
      if (previous.realtime.rate_limited_5m !== next.realtime.rate_limited_5m) changed.add("rate_limited_5m");
      if (previous.realtime.retry_requests_5m !== next.realtime.retry_requests_5m) changed.add("retry_requests_5m");
      if (previous.realtime.requests_5m !== next.realtime.requests_5m) changed.add("requests_5m");
      if (previous.realtime.tokens_5m !== next.realtime.tokens_5m) changed.add("tokens_5m");
    }

    dataRef.current = next;
    setData(next);
    setLoading(false);
    setError("");
    if (pulseTimeoutRef.current) window.clearTimeout(pulseTimeoutRef.current);
    setChangedMetrics(changed);
    if (changed.size > 0) {
      pulseTimeoutRef.current = window.setTimeout(() => setChangedMetrics(new Set()), 1100);
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    const response = await authedFetch("/api/dashboard/realtime", { cache: "no-store" });
    if (!response.ok) throw new Error(`snapshot ${response.status}`);
    applyRealtimeData(await response.json() as RealtimeData);
  }, [applyRealtimeData]);

  const connectStream = useCallback(async () => {
    const seq = streamSeqRef.current + 1;
    streamSeqRef.current = seq;
    streamAbortRef.current?.abort();
    if (reconnectTimeoutRef.current) {
      window.clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const controller = new AbortController();
    streamAbortRef.current = controller;
    setStreamState(dataRef.current ? "reconnecting" : "connecting");
    setError("");
    if (!dataRef.current) setLoading(true);

    try {
      const profile = await getOrFetchProfile();
      if (!profile) {
        clearSession();
        router.replace("/login");
        return;
      }
      setRole(profile.role);

      const response = await authedFetch("/api/dashboard/realtime/stream", {
        cache: "no-store",
        headers: { accept: "text/event-stream" },
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`stream ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) throw new Error("stream closed");
        if (seq !== streamSeqRef.current || controller.signal.aborted) return;
        buffer += decoder.decode(value, { stream: true });

        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const rawEvent = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const dataLines = rawEvent
            .split(/\r?\n/)
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart());

          if (dataLines.length > 0) {
            applyRealtimeData(JSON.parse(dataLines.join("\n")) as RealtimeData);
            setStreamState("live");
          }

          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch {
      if (seq !== streamSeqRef.current || controller.signal.aborted) return;
      setStreamState("error");
      setError("实时连接异常，正在重连");
      if (!dataRef.current) {
        await loadSnapshot().catch(() => {
          setLoading(false);
        });
      }
      reconnectTimeoutRef.current = window.setTimeout(() => {
        reconnectStreamRef.current();
      }, 2000);
    }
  }, [applyRealtimeData, loadSnapshot, router]);

  useEffect(() => {
    reconnectStreamRef.current = () => {
      void connectStream();
    };
  }, [connectStream]);

  useEffect(() => {
    void connectStream();
    return () => {
      streamSeqRef.current += 1;
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [connectStream]);

  useEffect(() => () => {
    if (pulseTimeoutRef.current) window.clearTimeout(pulseTimeoutRef.current);
  }, []);

  const scope = data?.scope.type === "global" || role === "admin" ? "全局视图" : "个人视图";
  const successRate = data?.overview.success_rate ?? 0;
  const streamConnecting = streamState === "connecting" || streamState === "reconnecting";
  const latestStatus = error
    ? "连接异常"
    : streamState === "connecting"
      ? "连接中"
      : streamState === "reconnecting"
        ? "重连中"
        : "实时在线";
  const headerPillBase = "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md border px-3.5 text-sm font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_18px_rgba(34,211,238,0.05)] transition-colors";
  const streamPillTone = error
    ? "border-rose-400/30 bg-rose-400/10 text-rose-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_22px_rgba(244,63,94,0.08)]"
    : streamConnecting
      ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_22px_rgba(34,211,238,0.08)]"
      : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_22px_rgba(52,211,153,0.08)]";
  const reconnectPillTone = error
    ? "border-rose-400/30 bg-rose-400/10 text-rose-200 hover:border-rose-300/45 hover:bg-rose-400/[0.16] hover:text-rose-50"
    : streamConnecting
      ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-100 hover:border-cyan-300/45 hover:bg-cyan-400/[0.16] hover:text-cyan-50"
      : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200 hover:border-emerald-300/35 hover:bg-emerald-400/[0.14] hover:text-emerald-50";
  const returnPillTone = "border-emerald-400/20 bg-emerald-400/10 text-emerald-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_18px_rgba(52,211,153,0.08)] hover:border-emerald-300/35 hover:bg-emerald-400/[0.14] hover:text-emerald-50";
  const systemLoad = useMemo(() => {
    const rpm = data?.realtime.rpm ?? 0;
    const requests5m = data?.realtime.requests_5m ?? 0;
    return Math.min(100, Math.round((rpm * 3 + requests5m) / 4));
  }, [data]);

  return (
    <main className="screen-grid relative min-h-screen overflow-hidden bg-[#030712] text-zinc-100">
      <div className="screen-scanline pointer-events-none absolute inset-0 z-0" />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-96 bg-[radial-gradient(circle_at_18%_0%,rgba(34,211,238,0.18),transparent_34%),radial-gradient(circle_at_82%_10%,rgba(139,92,246,0.14),transparent_30%)]" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-[1840px] flex-col gap-4 px-3 py-3 sm:px-5 lg:px-6">
        <header className="screen-panel screen-flow-border rounded-xl border border-white/10 bg-[#08111d]/90 px-4 py-3 shadow-[0_22px_70px_rgba(0,0,0,0.34)]">
          <div className="flex flex-col gap-3 xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-cyan-300/25 bg-cyan-300/12 text-cyan-100 shadow-[0_0_28px_rgba(34,211,238,0.16)]">
                <BarChart3 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold tracking-normal text-zinc-50 sm:text-2xl">ModelGate 智慧大屏</h1>
                  <Badge variant={data?.scope.type === "global" ? "default" : "secondary"}>{scope}</Badge>
                </div>
                <p className="mt-1 truncate font-mono text-xs text-zinc-500">
                  {data?.scope.username ?? initialProfile?.username ?? "control"} / {formatDateTime(data?.generated_at)}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center justify-start gap-2 sm:w-auto sm:justify-end">
              <div className={cn(headerPillBase, "min-w-[104px]", streamPillTone)}>
                {error ? (
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                ) : streamConnecting ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <span className="screen-status-dot screen-status-dot-emerald h-2.5 w-2.5 rounded-full bg-emerald-300" />
                )}
                <span>{latestStatus}</span>
              </div>
              <Button
                variant="outline"
                className={cn(headerPillBase, "min-w-[88px]", reconnectPillTone)}
                onClick={() => {
                  void connectStream();
                }}
              >
                <RefreshCw className={cn("h-4 w-4", streamConnecting ? "animate-spin" : "")} />
                重连
              </Button>
              <Button className={cn(headerPillBase, "min-w-[124px]", returnPillTone)} variant="outline" onClick={() => router.push("/dashboard")}>
                <ArrowLeft className="h-4 w-4" />
                返回控制台
              </Button>
            </div>
          </div>
          {error ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}
        </header>

        <section className="grid gap-4 xl:grid-cols-[minmax(0,1.28fr)_minmax(360px,0.72fr)]">
          <div className="grid gap-4 lg:grid-cols-2">
            <PrimaryMetric
              label="累计请求"
              value={loading ? "-" : formatNumber(data?.overview.total_requests)}
              raw="Total Requests"
              unit="requests"
              icon={Send}
              tone="cyan"
              changed={changedMetrics.has("total_requests")}
              online={!error}
            />
            <PrimaryMetric
              label="累计 Token"
              value={loading ? "-" : formatTokenCount(data?.overview.total_tokens)}
              raw="Token Consumption"
              unit="tokens"
              icon={DatabaseZap}
              tone="violet"
              changed={changedMetrics.has("total_tokens")}
              online={!error}
            />
          </div>

          <Panel className="min-h-[220px] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500">Realtime Core</p>
                <p className="mt-1 text-lg font-semibold text-zinc-100">实时态势</p>
              </div>
              <Signal className="h-5 w-5 text-cyan-200" />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <SecondaryMetric label="实时 RPM" value={loading ? "-" : formatNumber(data?.realtime.rpm)} hint="近 1 分钟" icon={Gauge} tone="cyan" changed={changedMetrics.has("rpm")} />
              <SecondaryMetric label="实时 TPM" value={loading ? "-" : formatTokenCount(data?.realtime.tpm)} hint="近 1 分钟" icon={Zap} tone="amber" changed={changedMetrics.has("tpm")} />
              <SecondaryMetric label="成功率" value={loading ? "-" : `${successRate.toFixed(2)}%`} hint={`${formatNumber(data?.overview.failed_requests)} 次失败`} icon={CircleCheckBig} tone={successRate >= 99 || !data ? "emerald" : "amber"} changed={changedMetrics.has("success_rate")} />
              <SecondaryMetric label="峰值并发" value={loading ? "-" : formatNumber(data?.realtime.estimated_peak_concurrency)} hint="近 24 小时" icon={RadioTower} tone="blue" changed={changedMetrics.has("peak_concurrency")} />
            </div>
          </Panel>
        </section>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SecondaryMetric label={data?.scope.type === "global" ? "活跃用户" : "API Key"} value={loading ? "-" : formatNumber(data?.scope.type === "global" ? data?.overview.active_users : data?.overview.total_keys)} hint={data?.scope.type === "global" ? "近 24 小时" : "当前账号"} icon={data?.scope.type === "global" ? Users : KeyRound} tone="emerald" />
          <SecondaryMetric label="平均延迟" value={loading ? "-" : formatDuration(data?.overview.avg_latency_ms)} hint={`${(data?.overview.avg_output_tps ?? 0).toFixed(2)} token/s`} icon={Clock3} tone="zinc" />
          <SecondaryMetric label="限流请求" value={loading ? "-" : formatNumber(data?.overview.rate_limited_requests)} hint="累计 429" icon={Ban} tone="rose" />
          <SecondaryMetric label="系统负载" value={loading ? "-" : `${systemLoad}%`} hint="基于实时请求估算" icon={Cpu} tone={systemLoad > 75 ? "amber" : "cyan"} />
        </section>

        <section className="grid min-h-[360px] gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Panel>
            <PanelTitle title="近 30 分钟请求趋势" meta="REQUESTS / FAILURES" icon={LineChart} />
            <div className="h-[330px] p-4">
              <MeasuredChartFrame>
                {({ width, height }) => (
                  <AreaChart width={width} height={height} data={data?.trends.requests_30m ?? []} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="requestFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.38} />
                        <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="minute" tickFormatter={formatUtcBucketLabel} tickLine={false} axisLine={false} minTickGap={24} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(value: number) => formatNumber(value)} />
                    <Tooltip
                      contentStyle={{ background: "rgba(8,17,29,0.96)", border: "1px solid rgba(103,232,249,0.18)", borderRadius: 8 }}
                      labelFormatter={(label) => formatUtcBucketLabel(String(label))}
                      formatter={(value, name) => [formatNumber(Number(value)), name === "failed_requests" ? "失败" : "请求"]}
                    />
                    <Area type="monotone" dataKey="requests" stroke="#22d3ee" fill="url(#requestFill)" strokeWidth={2.4} />
                    <Line type="monotone" dataKey="failed_requests" stroke="#fb7185" strokeWidth={2} dot={false} />
                  </AreaChart>
                )}
              </MeasuredChartFrame>
            </div>
          </Panel>

          <Panel>
            <PanelTitle title="近 24 小时 Token 趋势" meta="HOURLY TOKENS" icon={BarChart3} />
            <div className="h-[330px] p-4">
              <MeasuredChartFrame>
                {({ width, height }) => (
                  <BarChart width={width} height={height} data={data?.trends.tokens_24h ?? []} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="hour" tickFormatter={formatBucketLabel} tickLine={false} axisLine={false} minTickGap={20} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: "#94a3b8", fontSize: 11 }} tickFormatter={(value: number) => formatTokenCount(value)} />
                    <Tooltip
                      contentStyle={{ background: "rgba(8,17,29,0.96)", border: "1px solid rgba(167,139,250,0.18)", borderRadius: 8 }}
                      labelFormatter={(label) => String(label).replace("T", " ")}
                      formatter={(value) => [formatTokenCount(Number(value)), "Token"]}
                    />
                    <Bar dataKey="tokens" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </MeasuredChartFrame>
            </div>
          </Panel>
        </section>

        <section className="grid gap-4 xl:grid-cols-[minmax(260px,0.85fr)_minmax(260px,0.85fr)_minmax(360px,1.25fr)_minmax(280px,0.8fr)]">
          <RankList title="TOP 模型" rows={data?.top_models ?? []} nameKey="model_name" icon={Boxes} />
          <RankList title="TOP 渠道" rows={data?.top_channels ?? []} nameKey="channel_name" icon={Route} />

          <Panel className="min-h-[300px]">
            <PanelTitle title="最新请求" meta="LATEST 12" icon={ListOrdered} />
            <div className="max-h-[366px] space-y-2 overflow-y-auto p-4 pr-2">
              {(data?.recent_logs.length ?? 0) > 0 ? data?.recent_logs.map((log, index) => {
                const failed = (log.status_code ?? 0) >= 400;
                return (
                  <div
                    key={log.id}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg border px-3 py-2 transition-colors",
                      failed ? "border-rose-300/20 bg-rose-300/8" : "border-white/[0.06] bg-white/[0.03] hover:border-cyan-200/18 hover:bg-cyan-300/[0.04]",
                    )}
                    style={{ animationDelay: `${index * 45}ms` }}
                  >
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant={failed ? "secondary" : "default"}>{log.status_code ?? "-"}</Badge>
                        {failed ? (
                          <ServerCrash className="h-3.5 w-3.5 shrink-0 text-rose-300" />
                        ) : (
                          <CircleCheckBig className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                        )}
                        <span className="truncate text-sm text-zinc-100" title={log.model_name}>{log.model_name}</span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-zinc-500">
                        {log.channel_name ?? "网关"} / {formatDateTime(log.created_at)}
                      </p>
                      {failed && log.error_message ? <p className="mt-1 truncate text-xs text-rose-300" title={log.error_message}>{log.error_message}</p> : null}
                    </div>
                    <div className="text-right font-mono text-xs text-zinc-400">
                      <p>{formatTokenCount(log.total_tokens ?? 0)}</p>
                      <p className="mt-1">{formatDuration(log.latency_ms)}</p>
                    </div>
                  </div>
                );
              }) : (
                <EmptyBlock label="暂无请求" />
              )}
            </div>
          </Panel>

          <HealthPanel data={data} changedMetrics={changedMetrics} />
        </section>
      </div>
    </main>
  );
}
