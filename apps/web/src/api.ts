import type {
  BreakdownRow,
  CreateDeviceResponse,
  DesktopStatus,
  DesktopSyncResult,
  DeviceRecord,
  DeviceWithStats,
  HeatmapResponse,
  OverviewResponse,
  PaginatedEventsResponse,
  PairingSessionStatus,
  TimeRangeKey,
  TimeSeriesResponse,
} from '@token-meter/shared';

export interface FilterParams {
  range: TimeRangeKey;
  from?: string;
  to?: string;
  deviceId?: string;
  tool?: string;
  model?: string;
}

function buildQuery(filters: FilterParams, extra?: Record<string, string | number>): string {
  const params = new URLSearchParams();
  params.set('range', filters.range);
  params.set('tzOffset', String(new Date().getTimezoneOffset()));
  if (filters.range === 'custom') {
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
  }
  if (filters.deviceId) params.set('deviceId', filters.deviceId);
  if (filters.tool) params.set('tool', filters.tool);
  if (filters.model) params.set('model', filters.model);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, String(v));
    }
  }
  return params.toString();
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export const api = {
  getOverview(filters: FilterParams): Promise<OverviewResponse> {
    return request(`/api/v1/stats/overview?${buildQuery(filters)}`);
  },

  getTimeSeries(filters: FilterParams): Promise<TimeSeriesResponse> {
    return request(`/api/v1/stats/timeseries?${buildQuery(filters)}`);
  },

  async listDevices(): Promise<DeviceRecord[]> {
    const res = await request<{ devices: DeviceRecord[] }>('/api/v1/devices');
    return res.devices;
  },

  async getDeviceStats(filters: FilterParams): Promise<DeviceWithStats[]> {
    const res = await request<{ devices: DeviceWithStats[] }>(
      `/api/v1/stats/devices?${buildQuery(filters)}`,
    );
    return res.devices;
  },

  async getModels(filters: FilterParams): Promise<BreakdownRow[]> {
    const res = await request<{ models: BreakdownRow[] }>(
      `/api/v1/stats/models?${buildQuery(filters)}`,
    );
    return res.models;
  },

  async getTools(filters: FilterParams): Promise<BreakdownRow[]> {
    const res = await request<{ tools: BreakdownRow[] }>(
      `/api/v1/stats/tools?${buildQuery(filters)}`,
    );
    return res.tools;
  },

  getEvents(filters: FilterParams, page = 1, pageSize = 20): Promise<PaginatedEventsResponse> {
    return request(`/api/v1/stats/events?${buildQuery(filters, { page, pageSize })}`);
  },

  createDevice(payload: {
    name: string;
    hostname?: string;
    os?: string;
  }): Promise<CreateDeviceResponse> {
    return request('/api/v1/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDevice(
    id: string,
    payload: { name?: string; hostname?: string | null; os?: string | null },
  ): Promise<{ device: DeviceRecord }> {
    return request(`/api/v1/devices/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  rotateDeviceKey(id: string): Promise<CreateDeviceResponse> {
    return request(`/api/v1/devices/${encodeURIComponent(id)}/rotate-key`, {
      method: 'POST',
    });
  },

  deleteDevice(id: string): Promise<{ deleted: boolean; id: string }> {
    return request(`/api/v1/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  addManualEvent(
    deviceId: string,
    payload: {
      tool: string;
      model: string;
      inputTokens: number;
      outputTokens: number;
      cacheReadTokens: number;
      cacheWriteTokens: number;
      project?: string;
    },
  ): Promise<{ eventId: string; inserted: number }> {
    return request(`/api/v1/devices/${encodeURIComponent(deviceId)}/manual-events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getDesktopStatus(): Promise<DesktopStatus> {
    return request('/api/v1/desktop/status');
  },

  triggerDesktopSync(): Promise<DesktopSyncResult> {
    return request('/api/v1/desktop/sync-now', { method: 'POST' });
  },

  createPairCode(payload?: {
    deviceId?: string;
    deviceName?: string;
  }): Promise<PairingSessionStatus> {
    return request('/api/v1/agent/pair-codes', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  getPairCodeStatus(code: string): Promise<PairingSessionStatus> {
    return request(`/api/v1/agent/pair-codes/${encodeURIComponent(code)}/status`);
  },

  getHeatmap(filters: {
    days?: number;
    deviceId?: string;
    tool?: string;
    model?: string;
  }): Promise<HeatmapResponse> {
    const params = new URLSearchParams();
    params.set('days', String(filters.days ?? 365));
    params.set('tzOffset', String(new Date().getTimezoneOffset()));
    if (filters.deviceId) params.set('deviceId', filters.deviceId);
    if (filters.tool) params.set('tool', filters.tool);
    if (filters.model) params.set('model', filters.model);
    return request(`/api/v1/stats/heatmap?${params.toString()}`);
  },
};
