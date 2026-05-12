import { type AuthContext } from "@/lib/auth";
import { gatewayDb } from "@/lib/db";

type TrendBucket = {
  requests: number;
  tokens: number;
  failed_requests: number;
};

function estimateConcurrency(rows: Array<{ end_ms: number; latency_ms: number }>) {
  const now = Date.now();
  const windowStart = now - 24 * 60 * 60 * 1000;
  const events: Array<{ ts: number; delta: number }> = [];

  for (const row of rows) {
    if (!Number.isFinite(row.end_ms) || !Number.isFinite(row.latency_ms) || row.latency_ms <= 0) continue;
    const end = Math.min(now, row.end_ms);
    const start = Math.max(windowStart, end - row.latency_ms);
    if (end <= start) continue;
    events.push({ ts: start, delta: 1 });
    events.push({ ts: end, delta: -1 });
  }

  if (events.length === 0) {
    return { estimated_peak_concurrency: 0, estimated_avg_concurrency: 0 };
  }

  events.sort((a, b) => (a.ts === b.ts ? a.delta - b.delta : a.ts - b.ts));

  let active = 0;
  let peak = 0;
  let weightedTotal = 0;
  let previousTs = windowStart;

  for (const event of events) {
    if (event.ts > previousTs) {
      weightedTotal += active * (event.ts - previousTs);
      previousTs = event.ts;
    }
    active += event.delta;
    if (active > peak) peak = active;
  }

  if (previousTs < now) {
    weightedTotal += active * (now - previousTs);
  }

  return {
    estimated_peak_concurrency: peak,
    estimated_avg_concurrency: Number((weightedTotal / (24 * 60 * 60 * 1000)).toFixed(2)),
  };
}

function utcBucket(date: Date, granularity: "minute" | "hour") {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = granularity === "minute" ? String(date.getUTCMinutes()).padStart(2, "0") : "00";
  return `${year}-${month}-${day}T${hour}:${minute}:00`;
}

export function getDashboardRealtimeData(auth: AuthContext) {
  const isAdmin = auth.user.role === "admin";
  const scopedWhereSql = isAdmin ? "" : "WHERE user_id = ?";
  const scopedWhereArgs = isAdmin ? [] : [auth.user.id];
  const scopedAliasWhereSql = isAdmin ? "" : "WHERE l.user_id = ?";
  const scopedAliasWhereArgs = isAdmin ? [] : [auth.user.id];

  const withTimeCondition = (whereSql: string, condition: string) => (
    whereSql ? `${whereSql} AND ${condition}` : `WHERE ${condition}`
  );

  const overview = gatewayDb
    .prepare(
      `SELECT
         COUNT(*) AS total_requests,
         COALESCE(SUM(total_tokens), 0) AS total_tokens,
         COALESCE(SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END), 0) AS failed_requests,
         COALESCE(SUM(CASE WHEN status_code = 429 THEN 1 ELSE 0 END), 0) AS rate_limited_requests,
         COALESCE(AVG(CASE WHEN status_code < 400 THEN latency_ms END), 0) AS avg_latency_ms,
         COALESCE(AVG(CASE WHEN status_code < 400 THEN output_tps END), 0) AS avg_output_tps,
         COALESCE(SUM(CASE WHEN COALESCE(route_attempts, 1) > 1 THEN 1 ELSE 0 END), 0) AS retry_requests
       FROM logs
       ${scopedWhereSql}`,
    )
    .get(...scopedWhereArgs) as {
    total_requests: number;
    total_tokens: number;
    failed_requests: number;
    rate_limited_requests: number;
    avg_latency_ms: number;
    avg_output_tps: number;
    retry_requests: number;
  };

  const activeUsers = isAdmin
    ? ((gatewayDb
        .prepare(
          `SELECT COUNT(DISTINCT user_id) AS active_users
           FROM logs
           WHERE created_at >= datetime('now', '-24 hours')`,
        )
        .get() as { active_users: number }).active_users ?? 0)
    : 1;

  const keyQuery = isAdmin
    ? gatewayDb.prepare("SELECT COUNT(*) AS total_keys FROM keys WHERE deleted_at IS NULL")
    : gatewayDb.prepare("SELECT COUNT(*) AS total_keys FROM keys WHERE user_id = ? AND deleted_at IS NULL");
  const keyData = (isAdmin ? keyQuery.get() : keyQuery.get(auth.user.id)) as { total_keys: number };

  const window1m = gatewayDb
    .prepare(
      `SELECT
         COUNT(*) AS requests,
         COALESCE(SUM(total_tokens), 0) AS tokens,
         COALESCE(SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END), 0) AS failed_requests,
         COALESCE(SUM(CASE WHEN status_code = 429 THEN 1 ELSE 0 END), 0) AS rate_limited_requests,
         COALESCE(SUM(CASE WHEN COALESCE(route_attempts, 1) > 1 THEN 1 ELSE 0 END), 0) AS retry_requests
       FROM logs
       ${withTimeCondition(scopedWhereSql, "created_at >= datetime('now', '-1 minute')")}`,
    )
    .get(...scopedWhereArgs) as {
    requests: number;
    tokens: number;
    failed_requests: number;
    rate_limited_requests: number;
    retry_requests: number;
  };

  const window5m = gatewayDb
    .prepare(
      `SELECT
         COUNT(*) AS requests,
         COALESCE(SUM(total_tokens), 0) AS tokens,
         COALESCE(SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END), 0) AS failed_requests,
         COALESCE(SUM(CASE WHEN status_code = 429 THEN 1 ELSE 0 END), 0) AS rate_limited_requests,
         COALESCE(SUM(CASE WHEN COALESCE(route_attempts, 1) > 1 THEN 1 ELSE 0 END), 0) AS retry_requests
       FROM logs
       ${withTimeCondition(scopedWhereSql, "created_at >= datetime('now', '-5 minutes')")}`,
    )
    .get(...scopedWhereArgs) as {
    requests: number;
    tokens: number;
    failed_requests: number;
    rate_limited_requests: number;
    retry_requests: number;
  };

  const minuteRows = gatewayDb
    .prepare(
      `SELECT
         strftime('%Y-%m-%dT%H:%M:00', created_at) AS minute_bucket,
         COUNT(*) AS requests,
         COALESCE(SUM(total_tokens), 0) AS tokens,
         COALESCE(SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END), 0) AS failed_requests
       FROM logs
       ${withTimeCondition(scopedWhereSql, "created_at >= datetime('now', '-29 minutes')")}
       GROUP BY minute_bucket
       ORDER BY minute_bucket ASC`,
    )
    .all(...scopedWhereArgs) as Array<{ minute_bucket: string } & TrendBucket>;
  const minuteMap = new Map(minuteRows.map((row) => [row.minute_bucket, row]));
  const requestTrend = Array.from({ length: 30 }, (_, index) => {
    const bucket = utcBucket(new Date(Date.now() - (29 - index) * 60 * 1000), "minute");
    const row = minuteMap.get(bucket);
    return {
      minute: bucket,
      requests: row?.requests ?? 0,
      tokens: row?.tokens ?? 0,
      failed_requests: row?.failed_requests ?? 0,
    };
  });

  const hourlyRows = gatewayDb
    .prepare(
      `SELECT
         strftime('%Y-%m-%dT%H:00:00', created_at) AS hour_bucket,
         COUNT(*) AS requests,
         COALESCE(SUM(total_tokens), 0) AS tokens
       FROM logs
       ${withTimeCondition(scopedWhereSql, "created_at >= datetime('now', '-23 hours')")}
       GROUP BY hour_bucket
       ORDER BY hour_bucket ASC`,
    )
    .all(...scopedWhereArgs) as Array<{ hour_bucket: string; requests: number; tokens: number }>;
  const hourlyMap = new Map(hourlyRows.map((row) => [row.hour_bucket, row]));
  const tokenTrend = Array.from({ length: 24 }, (_, index) => {
    const bucket = utcBucket(new Date(Date.now() - (23 - index) * 60 * 60 * 1000), "hour");
    const row = hourlyMap.get(bucket);
    return {
      hour: bucket,
      requests: row?.requests ?? 0,
      tokens: row?.tokens ?? 0,
    };
  });

  const topModels = gatewayDb
    .prepare(
      `SELECT
         COALESCE(model_alias, real_model, '-') AS model_name,
         COUNT(*) AS request_count,
         COALESCE(SUM(total_tokens), 0) AS total_tokens
       FROM logs
       ${withTimeCondition(scopedWhereSql, "created_at >= datetime('now', '-24 hours')")}
       GROUP BY model_name
       ORDER BY total_tokens DESC, request_count DESC
       LIMIT 6`,
    )
    .all(...scopedWhereArgs);

  const topChannelWhereSql = isAdmin
    ? "WHERE l.created_at >= datetime('now', '-24 hours') AND l.status_code < 400 AND l.channel_id IS NOT NULL"
    : "WHERE l.user_id = ? AND l.created_at >= datetime('now', '-24 hours') AND l.status_code < 400 AND l.channel_id IS NOT NULL";
  const topChannels = gatewayDb
    .prepare(
      `SELECT
         COALESCE(c.name, '-') AS channel_name,
         COUNT(*) AS request_count,
         COALESCE(SUM(l.total_tokens), 0) AS total_tokens
       FROM logs l
       LEFT JOIN channels c ON c.id = l.channel_id
       ${topChannelWhereSql}
       GROUP BY channel_name
       ORDER BY total_tokens DESC, request_count DESC
       LIMIT 6`,
    )
    .all(...scopedAliasWhereArgs);

  const recentLogs = gatewayDb
    .prepare(
      `SELECT
         l.id,
         u.username,
         c.name AS channel_name,
         COALESCE(l.model_alias, l.real_model, '-') AS model_name,
         l.status_code,
         l.total_tokens,
         l.latency_ms,
         l.route_attempts,
         l.error_message,
         l.created_at
       FROM logs l
       LEFT JOIN users u ON u.id = l.user_id
       LEFT JOIN channels c ON c.id = l.channel_id
       ${scopedAliasWhereSql}
       ORDER BY l.id DESC
       LIMIT 12`,
    )
    .all(...scopedAliasWhereArgs);

  const concurrencyRows = gatewayDb
    .prepare(
      `SELECT
         CAST(unixepoch(created_at) * 1000 AS INTEGER) AS end_ms,
         latency_ms
       FROM logs
       ${withTimeCondition(scopedWhereSql, "channel_id IS NOT NULL AND latency_ms IS NOT NULL AND latency_ms > 0 AND created_at >= datetime('now', '-24 hours')")}`,
    )
    .all(...scopedWhereArgs) as Array<{ end_ms: number; latency_ms: number }>;
  const concurrency = estimateConcurrency(concurrencyRows);

  const successRateBase = Math.max(0, (overview.total_requests ?? 0) - (overview.rate_limited_requests ?? 0));
  const successCount = Math.max(0, successRateBase - ((overview.failed_requests ?? 0) - (overview.rate_limited_requests ?? 0)));

  return {
    generated_at: new Date().toISOString(),
    scope: {
      type: isAdmin ? "global" : "user",
      role: auth.user.role,
      username: auth.user.username,
    },
    overview: {
      total_requests: overview.total_requests ?? 0,
      total_tokens: overview.total_tokens ?? 0,
      failed_requests: overview.failed_requests ?? 0,
      rate_limited_requests: overview.rate_limited_requests ?? 0,
      retry_requests: overview.retry_requests ?? 0,
      success_rate: successRateBase > 0 ? Number(((successCount / successRateBase) * 100).toFixed(2)) : 0,
      avg_latency_ms: overview.avg_latency_ms ?? 0,
      avg_output_tps: overview.avg_output_tps ?? 0,
      active_users: activeUsers,
      total_keys: keyData.total_keys ?? 0,
    },
    realtime: {
      requests_1m: window1m.requests ?? 0,
      tokens_1m: window1m.tokens ?? 0,
      failed_1m: window1m.failed_requests ?? 0,
      rpm: window1m.requests ?? 0,
      tpm: window1m.tokens ?? 0,
      requests_5m: window5m.requests ?? 0,
      tokens_5m: window5m.tokens ?? 0,
      failed_5m: window5m.failed_requests ?? 0,
      rate_limited_5m: window5m.rate_limited_requests ?? 0,
      retry_requests_5m: window5m.retry_requests ?? 0,
      estimated_peak_concurrency: concurrency.estimated_peak_concurrency,
      estimated_avg_concurrency: concurrency.estimated_avg_concurrency,
    },
    trends: {
      requests_30m: requestTrend,
      tokens_24h: tokenTrend,
    },
    top_models: topModels,
    top_channels: topChannels,
    recent_logs: recentLogs,
  };
}
