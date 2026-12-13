import type { Logger } from 'homebridge';

/** Optional InfluxDB v2 target that receives every pump status poll. */
export interface InfluxConfig {
  url: string;
  org: string;
  bucket: string;
  token: string;
}

/**
 * Builds one line-protocol point from a device status map: every numeric field is written as a
 * float (InfluxDB rejects a field whose type changes), tagged with the device ID.
 * Returns null when the status has no numeric field.
 */
export function toLine(
  measurement: string,
  deviceId: string,
  status: Record<string, string | number | boolean | null>,
  tsMs: number,
): string | null {
  const fields = Object.entries(status)
    .filter(([k, v]) => /^\w+$/.test(k) && v !== null && typeof v !== 'boolean'
      && String(v).trim() !== '' && Number.isFinite(Number(v)))
    .map(([k, v]) => `${k}=${Number(v)}`);
  if (fields.length === 0) {
    return null;
  }
  return `${measurement},device=${deviceId.replace(/[ ,=\\]/g, '\\$&')} ${fields.join(',')} ${tsMs}`;
}

/** Writes one point. Failures are logged (never the token) and never thrown. */
export async function writeInflux(cfg: InfluxConfig, line: string, log: Logger): Promise<void> {
  const url = `${cfg.url.replace(/\/+$/, '')}/api/v2/write?org=${encodeURIComponent(cfg.org)}`
    + `&bucket=${encodeURIComponent(cfg.bucket)}&precision=ms`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Token ${cfg.token}`, 'Content-Type': 'text/plain; charset=utf-8' },
      body: line,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      log.warn(`InfluxDB write failed: HTTP ${res.status}`);
    }
  } catch (err) {
    log.warn(`InfluxDB write failed: ${(err as Error).message}`);
  }
}
