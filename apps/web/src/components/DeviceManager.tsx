import { useEffect, useState } from 'react';
import type { CreateDeviceResponse, DeviceWithStats } from '@token-meter/shared';
import {
  Check,
  Copy,
  KeyRound,
  Link2,
  Pencil,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import {
  formatExactUsd,
  formatRelativeTime,
  formatTokens,
  formatUsd,
  osDisplayName,
} from '../format.js';
import { useI18n } from '../i18n.js';
import { ModalDialog } from './ModalDialog.js';

interface DeviceManagerProps {
  devices: DeviceWithStats[];
  lanUrls?: string[];
  onQuickConnect?: (device: DeviceWithStats) => void;
  onChanged: () => Promise<void>;
}

function CopyButton({ text, label }: { text: string; label?: string }) {
  const { m } = useI18n();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <button type="button" onClick={handleCopy} className="btn-secondary text-xs !py-1 !px-2.5">
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" style={{ color: 'var(--cost-accent)' }} aria-hidden="true" />
          <span>{m.deviceManager.copied}</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{label ?? m.deviceManager.copy}</span>
        </>
      )}
    </button>
  );
}

function InstallSnippet({
  serverUrl,
  lanUrls,
  apiKey,
}: {
  serverUrl: string;
  lanUrls?: string[];
  apiKey: string;
}) {
  const { m } = useI18n();
  const nonLocalLan = (lanUrls ?? []).filter(Boolean);
  const candidates =
    nonLocalLan.length > 0
      ? Array.from(new Set(nonLocalLan))
      : Array.from(new Set([serverUrl].filter(Boolean)));
  const [selectedUrl, setSelectedUrl] = useState<string>(candidates[0] || serverUrl);
  const [osTab, setOsTab] = useState<'unix' | 'windows'>('unix');

  useEffect(() => {
    if (candidates.length > 0 && !candidates.includes(selectedUrl)) {
      setSelectedUrl(candidates[0]);
    }
  }, [candidates, selectedUrl]);

  const effectiveUrl = (selectedUrl || serverUrl).replace(/\/+$/, '');

  const unixCmd = `curl -fsSL "${effectiveUrl}/api/v1/agent/install.sh?key=${apiKey}" | bash`;
  const winCmd = `irm "${effectiveUrl}/api/v1/agent/install.ps1?key=${apiKey}" | iex`;

  const code = osTab === 'windows' ? winCmd : unixCmd;

  return (
    <div className="mt-4 space-y-2.5">
      {candidates.length > 1 && (
        <div className="flex items-center gap-2 text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>{m.deviceManager.endpointLabel}</span>
          <select
            aria-label={m.deviceManager.endpointAriaLabel}
            value={effectiveUrl}
            onChange={(e) => setSelectedUrl(e.target.value)}
            className="input-field !w-auto !py-1 text-xs font-mono"
          >
            {candidates.map((u, idx) => (
              <option key={u} value={u}>
                {idx === 0 ? `${m.deviceManager.recommendedPrefix}${u}` : u}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="recessed-well inline-flex p-0.5 gap-0.5">
          <button
            type="button"
            aria-pressed={osTab === 'unix'}
            onClick={() => setOsTab('unix')}
            className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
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
            className="rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer border-0 transition-colors"
            style={{
              backgroundColor: osTab === 'windows' ? 'var(--bg-card)' : 'transparent',
              color: osTab === 'windows' ? 'var(--text-primary)' : 'var(--text-secondary)',
              boxShadow: osTab === 'windows' ? '0 1px 2px rgba(0, 0, 0, 0.08)' : 'none',
            }}
          >
            Windows (PowerShell)
          </button>
        </div>
        <CopyButton text={code} label={m.deviceManager.copyCommandOneClick} />
      </div>

      <pre
        className="m-0 overflow-x-auto rounded-xl p-3 text-xs leading-relaxed font-mono-num break-all whitespace-pre-wrap"
        style={{
          backgroundColor: 'var(--bg-page)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {code}
      </pre>
      <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
        {m.deviceManager.snippetHelp}
      </p>
    </div>
  );
}

export function DeviceManager({
  devices,
  lanUrls,
  onQuickConnect,
  onChanged,
}: DeviceManagerProps) {
  const { locale, m } = useI18n();
  const serverOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3100';

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOs, setNewOs] = useState('win32');
  const [creating, setCreating] = useState(false);
  const [createdResult, setCreatedResult] = useState<CreateDeviceResponse | null>(null);

  const [renameTarget, setRenameTarget] = useState<DeviceWithStats | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const [rotateTarget, setRotateTarget] = useState<DeviceWithStats | null>(null);
  const [rotatedResult, setRotatedResult] = useState<CreateDeviceResponse | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeviceWithStats | null>(null);

  const [manualTarget, setManualTarget] = useState<DeviceWithStats | null>(null);
  const [manualTool, setManualTool] = useState('claude-code');
  const [manualModel, setManualModel] = useState('claude-sonnet-4-20250514');
  const [manualInput, setManualInput] = useState('2500');
  const [manualOutput, setManualOutput] = useState('1200');
  const [manualCacheRead, setManualCacheRead] = useState('18000');
  const [manualCacheWrite, setManualCacheWrite] = useState('0');
  const [manualProject, setManualProject] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await api.createDevice({ name: newName.trim(), os: newOs });
      setCreatedResult(res);
      setNewName('');
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : m.deviceManager.createFailed);
    } finally {
      setCreating(false);
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.updateDevice(renameTarget.id, { name: renameValue.trim() });
      setRenameTarget(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : m.deviceManager.renameFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    if (!rotateTarget) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.rotateDeviceKey(rotateTarget.id);
      setRotatedResult(res);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : m.deviceManager.rotateFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.deleteDevice(deleteTarget.id);
      setDeleteTarget(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : m.deviceManager.deleteFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTarget) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await api.addManualEvent(manualTarget.id, {
        tool: manualTool,
        model: manualModel.trim() || 'custom-model',
        inputTokens: Math.max(0, Number(manualInput) || 0),
        outputTokens: Math.max(0, Number(manualOutput) || 0),
        cacheReadTokens: Math.max(0, Number(manualCacheRead) || 0),
        cacheWriteTokens: Math.max(0, Number(manualCacheWrite) || 0),
        project: manualProject.trim() || undefined,
      });
      setManualTarget(null);
      await onChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : m.deviceManager.manualFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="card-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="m-0 text-base font-semibold">{m.deviceManager.title}</h2>
            <p className="m-0 mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              {m.deviceManager.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreatedResult(null);
              setErrorMsg(null);
              setCreateOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{m.deviceManager.addBtn}</span>
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-3 rounded-lg px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
              border: '1px solid color-mix(in srgb, var(--danger) 28%, transparent)',
            }}
          >
            {errorMsg}
          </div>
        )}

        {devices.length === 0 ? (
          <div
            className="recessed-well mt-4 p-8 text-center text-sm"
            style={{ color: 'var(--text-secondary)' }}
          >
            {m.deviceManager.empty}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {devices.map((dev) => {
              const status = formatRelativeTime(dev.lastSeenAt, locale);
              return (
                <div
                  key={dev.id}
                  className="recessed-well p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{dev.name}</span>
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {osDisplayName(dev.os, locale)}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <span
                          className={`h-2 w-2 rounded-full ${status.online ? 'tm-live-dot' : ''}`}
                          style={{
                            backgroundColor: status.online ? 'var(--cost-accent)' : 'var(--text-muted)',
                          }}
                        />
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {m.deviceManager.lastSyncPrefix} {status.text}
                        </span>
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>
                        {m.deviceManager.keyPrefix} <code className="font-mono-num">{dev.apiKeyPrefix}</code>
                      </span>
                      {dev.hostname && (
                        <span>
                          {m.deviceManager.hostnamePrefix} {dev.hostname}
                        </span>
                      )}
                      <span className="font-mono-num">
                        {m.deviceManager.rangeAccumulated}{' '}
                        <strong>{formatTokens(dev.stats.totalTokens)}</strong> tokens
                        <span
                          className="ml-2 font-medium"
                          style={{ color: 'var(--cost-accent)' }}
                          title={formatExactUsd(dev.stats.estimatedCostUsd)}
                        >
                          ({formatUsd(dev.stats.estimatedCostUsd)})
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onQuickConnect && (
                      <button
                        type="button"
                        onClick={() => onQuickConnect(dev)}
                        className="btn-primary text-xs"
                      >
                        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{m.deviceManager.quickConnect}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setManualTarget(dev);
                      }}
                      className="btn-secondary text-xs"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{m.deviceManager.manualEntry}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setRenameValue(dev.name);
                        setRenameTarget(dev);
                      }}
                      className="btn-secondary text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{m.deviceManager.rename}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setRotatedResult(null);
                        setRotateTarget(dev);
                      }}
                      className="btn-secondary text-xs"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{m.deviceManager.rotateKey}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setDeleteTarget(dev);
                      }}
                      className="btn-danger-ghost text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{m.deviceManager.deleteBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Device Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={createdResult ? m.deviceManager.createdModalTitle : m.deviceManager.addModalTitle}
      >
        {!createdResult ? (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label htmlFor="dev-name" className="block text-xs font-medium mb-1.5">
                {m.deviceManager.deviceNameLabel}
              </label>
              <input
                id="dev-name"
                type="text"
                required
                autoFocus
                placeholder={m.deviceManager.deviceNamePlaceholder}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="dev-os" className="block text-xs font-medium mb-1.5">
                {m.deviceManager.osLabel}
              </label>
              <select
                id="dev-os"
                value={newOs}
                onChange={(e) => setNewOs(e.target.value)}
                className="input-field"
              >
                <option value="win32">Windows</option>
                <option value="darwin">macOS</option>
                <option value="linux">Linux</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="btn-secondary"
              >
                {m.deviceManager.cancel}
              </button>
              <button type="submit" disabled={creating || !newName.trim()} className="btn-primary">
                {creating ? m.deviceManager.creating : m.deviceManager.createAndGenKey}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <div
              className="rounded-xl p-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--cost-soft)',
                color: 'var(--cost-accent)',
                border: '1px solid color-mix(in srgb, var(--cost-accent) 26%, transparent)',
              }}
            >
              {m.deviceManager.keyShownOnce}
            </div>

            <div className="recessed-well mt-3 flex items-center justify-between gap-2 p-3">
              <code className="text-xs font-mono-num break-all">{createdResult.apiKey}</code>
              <CopyButton text={createdResult.apiKey} label={m.deviceManager.copyKey} />
            </div>

            <InstallSnippet
              serverUrl={serverOrigin}
              lanUrls={lanUrls}
              apiKey={createdResult.apiKey}
            />

            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setCreateOpen(false)} className="btn-primary">
                {m.deviceManager.done}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Rename Modal */}
      <ModalDialog
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title={m.deviceManager.renameModalTitle}
      >
        <form onSubmit={handleRename} className="space-y-4">
          <div>
            <label htmlFor="rename-input" className="block text-xs font-medium mb-1.5">
              {m.deviceManager.newNameLabel}
            </label>
            <input
              id="rename-input"
              type="text"
              required
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRenameTarget(null)} className="btn-secondary">
              {m.deviceManager.cancel}
            </button>
            <button type="submit" disabled={busy || !renameValue.trim()} className="btn-primary">
              {m.deviceManager.save}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Rotate Key Modal */}
      <ModalDialog
        open={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        title={rotatedResult ? m.deviceManager.rotateModalTitleDone : m.deviceManager.rotateModalTitleConfirm}
      >
        {!rotatedResult ? (
          <div className="space-y-4">
            <p className="m-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {m.deviceManager.rotateWarnPrefix}
              <strong>{rotateTarget?.name}</strong>
              {m.deviceManager.rotateWarnMid}
              <code>init</code>
              {m.deviceManager.rotateWarnSuffix}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setRotateTarget(null)}
                className="btn-secondary"
              >
                {m.deviceManager.cancel}
              </button>
              <button type="button" disabled={busy} onClick={handleRotate} className="btn-primary">
                {busy ? m.deviceManager.processing : m.deviceManager.confirmRotate}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div
              className="mt-1 flex items-center justify-between gap-2 rounded-xl p-3"
              style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)' }}
            >
              <code className="text-xs font-mono break-all">{rotatedResult.apiKey}</code>
              <CopyButton text={rotatedResult.apiKey} label={m.deviceManager.copyKey} />
            </div>
            <InstallSnippet
              serverUrl={serverOrigin}
              lanUrls={lanUrls}
              apiKey={rotatedResult.apiKey}
            />
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setRotateTarget(null)} className="btn-primary">
                {m.deviceManager.done}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Delete Confirm Modal */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={m.deviceManager.deleteModalTitle}
      >
        <div className="space-y-4">
          <p className="m-0 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {m.deviceManager.deleteWarn(deleteTarget?.name ?? '')}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={() => setDeleteTarget(null)}
              className="btn-secondary"
            >
              {m.deviceManager.keepDevice}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="btn-primary !bg-red-600 !text-white"
            >
              {busy ? m.deviceManager.deleting : m.deviceManager.confirmDelete}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Manual Event Modal */}
      <ModalDialog
        open={Boolean(manualTarget)}
        onClose={() => setManualTarget(null)}
        title={m.deviceManager.manualModalTitle(manualTarget?.name ?? '')}
      >
        <form onSubmit={handleManualSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="m-tool" className="block text-xs font-medium mb-1">
                {m.deviceManager.toolLabel}
              </label>
              <select
                id="m-tool"
                value={manualTool}
                onChange={(e) => setManualTool(e.target.value)}
                className="input-field"
              >
                <option value="claude-code">Claude Code</option>
                <option value="codex">Codex CLI</option>
                <option value="gemini-cli">Gemini CLI</option>
                <option value="cursor">Cursor</option>
                <option value="opencode">OpenCode</option>
                <option value="custom">{m.deviceManager.toolCustom}</option>
              </select>
            </div>
            <div>
              <label htmlFor="m-model" className="block text-xs font-medium mb-1">
                {m.deviceManager.modelNameLabel}
              </label>
              <input
                id="m-model"
                type="text"
                required
                value={manualModel}
                onChange={(e) => setManualModel(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="m-in" className="block text-xs font-medium mb-1">
                Input Tokens
              </label>
              <input
                id="m-in"
                type="number"
                min={0}
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-out" className="block text-xs font-medium mb-1">
                Output Tokens
              </label>
              <input
                id="m-out"
                type="number"
                min={0}
                value={manualOutput}
                onChange={(e) => setManualOutput(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-cr" className="block text-xs font-medium mb-1">
                Cache Read Tokens
              </label>
              <input
                id="m-cr"
                type="number"
                min={0}
                value={manualCacheRead}
                onChange={(e) => setManualCacheRead(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-cw" className="block text-xs font-medium mb-1">
                Cache Write Tokens
              </label>
              <input
                id="m-cw"
                type="number"
                min={0}
                value={manualCacheWrite}
                onChange={(e) => setManualCacheWrite(e.target.value)}
                className="input-field tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="m-proj" className="block text-xs font-medium mb-1">
              {m.deviceManager.projectOptionalLabel}
            </label>
            <input
              id="m-proj"
              type="text"
              placeholder={m.deviceManager.projectPlaceholder}
              value={manualProject}
              onChange={(e) => setManualProject(e.target.value)}
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setManualTarget(null)} className="btn-secondary">
              {m.deviceManager.cancel}
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? m.deviceManager.submitting : m.deviceManager.saveRecord}
            </button>
          </div>
        </form>
      </ModalDialog>
    </section>
  );
}
