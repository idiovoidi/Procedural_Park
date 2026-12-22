/** Only what the online window adds to the shared dialog styles (src/ui/styles/kit.css). */
export const CONNECTION_UI_CSS = `
.mp-button-group { display: flex; gap: 8px; margin-bottom: 14px; }
.mp-button-group .btn { flex: 1; min-height: 44px; }
.mp-flow-container { display: none; }
.mp-flow-container.active { display: block; }
.mp-input-group { display: grid; gap: 5px; margin: 14px 0 10px; font-weight: 700; }
.mp-input-group textarea { min-height: 76px; resize: vertical; font: 13px/1.4 ui-monospace, monospace; }
#host-signal-container, #guest-signal-container { margin-top: 14px; }
.mp-signal-data { display: flex; align-items: flex-start; gap: 10px; }
.mp-signal-data-content {
  flex: 1; max-height: 96px; overflow-y: auto; padding: 8px 10px; border-radius: var(--radius-small);
  background: var(--pine-deep); font: 13px/1.4 ui-monospace, monospace; word-break: break-all;
}
.mp-connected { margin: 0 0 6px; font-size: 18px; font-weight: 700; }
.mp-status-indicator, .mp-notification {
  position: fixed; right: calc(10px + env(safe-area-inset-right)); top: 68px; z-index: 850;
  display: flex; align-items: center; gap: 8px; padding: 6px 13px; border-radius: var(--radius-small);
  background: var(--hud); color: var(--bone); font-size: 14px; font-weight: 600; pointer-events: none;
}
.mp-status-indicator.disconnected { display: none; }
.mp-status-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--marker); }
.mp-status-indicator.connected .mp-status-dot { background: var(--good); }
.mp-status-indicator.error .mp-status-dot { background: var(--bad); }
.mp-notification {
  top: 74px; right: auto; left: 50%; z-index: 1700; transform: translateX(-50%);
  border-left: 4px solid var(--marker); font-size: 16px;
}
`
