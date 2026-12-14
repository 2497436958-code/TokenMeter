/// <reference types="vite/client" />

import type { DesktopStatus, DesktopSyncResult } from '@token-meter/shared';

export interface TokenMeterDesktopBridge {
  isDesktop: boolean;
  platform: string;
  openDataFolder: () => Promise<string>;
  syncNow: () => Promise<DesktopSyncResult>;
  getStatus: () => Promise<DesktopStatus>;
  setLocale?: (locale: 'zh' | 'en') => Promise<void>;
  onSynced: (callback: (payload: DesktopSyncResult) => void) => () => void;
}

declare global {
  interface Window {
    tokenMeterDesktop?: TokenMeterDesktopBridge;
  }
}
