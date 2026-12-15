import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LanInterfaceInfo, PairingSessionStatus } from '@token-meter/shared';
import { Check, CheckCircle2, Copy, Loader2, RefreshCw, Terminal } from 'lucide-react';
import { api } from '../api.js';
import { useI18n } from '../i18n.js';
import { ModalDialog } from './ModalDialog.js';

interface QuickConnectModalProps {
  open: boolean;
  onClose: () => void;
  targetDevice?: { id: string; name: string } | null;
  lanInterfaces: LanInterfaceInfo[];
  fallbackUrl: string;
  onConnected: () => Promise<void>;
}

export function QuickConnectModal({
  open,
  onClose,
  targetDevice,
  lanInterfaces,
  fallbackUrl,
  onConnected,
}: QuickConnectModalProps) {
  const { m } = useI18n();
  const kindBadge: Record<LanInterfaceInfo['kind'], string> = {
    lan: m.quickConnect.kindLan,
    vpn: m.quickConnect.kindVpn,
    virtual: m.quickConnect.kindVirtual,
  };
  const [osTab, setOsTab] = useState<'unix' | 'windows'>('unix');
  const [selectedUrl, setSelectedUrl] = useState<string>('');
  const [customUrlMode, setCustomUrlMode] = useState(false);
  const [customUrl, setCustomUrl] = useState('');
  const [session, setSession] = useState<PairingSessionStatus | null>(null);
  const [loadingCode, setLoadingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const defaultUrl = useMemo(() => {
    const rec = lanInterfaces.find((i) => i.recommended);
    return rec?.url || lanInterfaces[0]?.url || fallbackUrl;
  }, [lanInterfaces, fallbackUrl]);

  useEffect(() => {
    if (open) {
      setSelectedUrl(defaultUrl);
      setCustomUrl(defaultUrl);
      setCustomUrlMode(false);
      setCopied(false);
    }
  }, [open, defaultUrl]);

  const generateNewCode = useCallback(async () => {
    setLoadingCode(true);
    setError(null);
    try {
      const res = await api.createPairCode(
        targetDevice ? { deviceId: targetDevice.id, deviceName: targetDevice.name } : {},
      );
      setSession(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : m.quickConnect.generateFailed);
    } finally {
      setLoadingCode(false);
    }
  }, [targetDevice, m]);

  useEffect(() => {
    if (!open) {
      setSession(null);
      return;
    }
    void generateNewCode();
  }, [open, generateNewCode]);

  useEffect(() => {
    if (!open || !session || session.status !== 'pending') return;

    const timer = setInterval(async () => {
      try {
        const next = await api.getPairCodeStatus(session.code);
        setSession(next);
        if (next.status === 'claimed') {
          await onConnected();
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [open, session, onConnected]);

  const effectiveUrl = (customUrlMode ? customUrl.trim() : selectedUrl || defaultUrl).replace(
    /\/+$/,
    '',
  );
  const code = session?.code ?? '------';

  const command =
    osTab === 'unix'
      ? `curl -fsSL "${effectiveUrl}/api/v1/agent/install.sh?code=${code}" | bash`
      : `irm "${effectiveUrl}/api/v1/agent/install.ps1?code=${code}" | iex`;

  const handleCopy = async () => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const title = targetDevice
    ? m.quickConnect.titleTarget(targetDevice.name)
    : m.quickConnect.titleNew;

  return (
    <ModalDialog open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {m.quickConnect.description}
        </p>

        {/* Network Interface Picker */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{m.quickConnect.hostAddressLabel}</span>
            <button
              type="button"
              onClick={() => setCustomUrlMode((v) => !v)}
              className="bg-transparent border-0 p-0 text-xs cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              {customUrlMode ? m.quickConnect.pickLocalInterface : m.quickConnect.enterCustomUrl}
            </button>
          </div>

          {!customUrlMode && lanInterfaces.length > 0 ? (
            <select
              aria-label={m.quickConnect.selectInterfaceAria}
              value={selectedUrl || defaultUrl}
              onChange={(e) => setSelectedUrl(e.target.value)}
              className="input-field text-xs font-mono"
            >
              {lanInterfaces.map((iface) => (
                <option key={iface.url} value={iface.url}>
                  {iface.recommended ? m.quickConnect.recommendedPrefix : ''}
                  {iface.name} ({kindBadge[iface.kind]}) — {iface.url}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="http://192.168.1.10:3100"
              className="input-field text-xs font-mono"
            />
          )}
        </div>

        {/* OS Tabs + Command Box */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="recessed-well inline-flex p-0.5 gap-0.5">
              <button
                type="button"
                aria-pressed={osTab === 'unix'}
                onClick={() => setOsTab('unix')}
                className="rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: osTab === 'unix' ? 'var(--bg-card)' : 'transparent',
                  color: osTab === 'unix' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: osTab === 'unix' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                }}
              >
                macOS / Linux
              </button>
              <button
                type="button"
                aria-pressed={osTab === 'windows'}
                onClick={() => setOsTab('windows')}
                className="rounded-md px-3 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
                style={{
                  backgroundColor: osTab === 'windows' ? 'var(--bg-card)' : 'transparent',
                  color: osTab === 'windows' ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: osTab === 'windows' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
                }}
              >
                Windows (PowerShell)
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!session || loadingCode}
              className="btn-primary text-xs !py-1.5 !px-3"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{m.quickConnect.copiedCommand}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{m.quickConnect.copyCommand}</span>
                </>
              )}
            </button>
          </div>

          <div
            className="rounded-xl p-3 flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--bg-page)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <Terminal
              className="h-4 w-4 shrink-0 mt-0.5"
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
            <code className="text-xs font-mono-num break-all select-all leading-relaxed">
              {loadingCode ? m.quickConnect.generatingCommand : command}
            </code>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
            }}
          >
            {error}
          </div>
        )}

        {/* Live Pairing Status */}
        {session?.status === 'claimed' ? (
          <div
            className="rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs font-medium"
            style={{
              backgroundColor: 'var(--cost-soft)',
              color: 'var(--cost-accent)',
              border: '1px solid color-mix(in srgb, var(--cost-accent) 28%, transparent)',
            }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {m.quickConnect.connectedMsg(session.claimedDevice?.name ?? session.deviceName ?? '')}
            </span>
          </div>
        ) : (
          <div
            className="recessed-well px-4 py-3 flex items-center justify-between gap-3 text-xs"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span className="inline-flex items-center gap-2 font-mono-num">
              <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <span>{m.quickConnect.waitingMsg(code)}</span>
            </span>
            <button
              type="button"
              onClick={() => void generateNewCode()}
              disabled={loadingCode}
              className="btn-secondary !py-1 !px-2 text-xs shrink-0"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>{m.quickConnect.refresh}</span>
            </button>
          </div>
        )}

        <p className="m-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {m.quickConnect.prerequisite(effectiveUrl.split(':').pop() || '3100')}
        </p>
      </div>
    </ModalDialog>
  );
}
