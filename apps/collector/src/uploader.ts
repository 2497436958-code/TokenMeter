import os from 'node:os';
import type { IngestEventPayload, IngestResponse } from '@token-meter/shared';

export interface UploadResult {
  uploaded: number;
  inserted: number;
  updated: number;
  remaining: IngestEventPayload[];
  deviceName?: string;
  error?: string;
}

const BATCH_SIZE = 200;

export async function uploadEvents(
  serverUrl: string,
  apiKey: string,
  events: IngestEventPayload[],
): Promise<UploadResult> {
  const endpoint = `${serverUrl.replace(/\/+$/, '')}/api/v1/ingest`;
  const hostname = os.hostname();
  const platform = process.platform;

  if (events.length === 0) {
    // Still send heartbeat so server knows device is online
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ hostname, os: platform, events: [] }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const errBody = await res.text();
        return {
          uploaded: 0,
          inserted: 0,
          updated: 0,
          remaining: [],
          error: `HTTP ${res.status}: ${errBody}`,
        };
      }
      const data = (await res.json()) as IngestResponse;
      return {
        uploaded: 0,
        inserted: 0,
        updated: 0,
        remaining: [],
        deviceName: data.deviceName,
      };
    } catch (err) {
      return {
        uploaded: 0,
        inserted: 0,
        updated: 0,
        remaining: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  let uploaded = 0;
  let inserted = 0;
  let updated = 0;
  let deviceName: string | undefined;

  for (let i = 0; i < events.length; i += BATCH_SIZE) {
    const batch = events.slice(i, i + BATCH_SIZE);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          hostname,
          os: platform,
          events: batch,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (!res.ok) {
        const errBody = await res.text();
        return {
          uploaded,
          inserted,
          updated,
          remaining: events.slice(i),
          deviceName,
          error: `HTTP ${res.status}: ${errBody}`,
        };
      }

      const data = (await res.json()) as IngestResponse;
      deviceName = data.deviceName;
      uploaded += data.received;
      inserted += data.inserted;
      updated += data.updated;
    } catch (err) {
      return {
        uploaded,
        inserted,
        updated,
        remaining: events.slice(i),
        deviceName,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  return {
    uploaded,
    inserted,
    updated,
    remaining: [],
    deviceName,
  };
}
