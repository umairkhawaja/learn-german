// ── Sync and backup panel ─────────────────────────────────────
import { useState, useEffect, useRef } from "react";
import { COLORS } from "../config/theme";
import { storage } from "../storage";
import { buildBackup, parseBackup, shareOrDownloadBackup, copyBackup } from "../backup";
import * as drive from "../driveSync";
import { Button, Icon, Panel } from "./ui";

export function BackupPanel({ progress, replaceProgress, cloud, driveSync }) {
  const { cloudStatus, syncNow } = cloud;
  const { driveStatus, setDriveStatus, preloadGis, syncDrive } = driveSync;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState(null);
  const [lastBackup, setLastBackup] = useState(null);
  const fileRef = useRef(null);
  // Fetch Google Identity Services when the panel opens, so the Connect click
  // can open its popup with no awaits before it, as iOS Safari requires.
  useEffect(() => { if (open) preloadGis(); }, [open, preloadGis]);
  useEffect(() => { storage.get("dm-last-backup").then((r) => { if (r && r.value) setLastBackup(Number(r.value)); }).catch(() => { }); }, []);

  const count = Object.keys(progress).length;
  const daysSince = lastBackup ? Math.floor((Date.now() - lastBackup) / 86400000) : null;
  const say = (ok, t) => setMsg({ ok, t });
  const markBackup = () => { const t = Date.now(); setLastBackup(t); storage.set("dm-last-backup", String(t)); };

  const download = async () => {
    try { say(true, (await shareOrDownloadBackup(progress)) === "shared" ? "Backup shared." : "Backup downloaded."); markBackup(); }
    catch { say(false, "Your browser blocked the export. Use Copy instead."); }
  };
  const copy = async () => {
    try { await copyBackup(progress); markBackup(); say(true, "Copied."); }
    catch { setText(buildBackup(progress)); say(false, "Your browser blocked copying. The backup is in the box below; copy it from there."); }
  };
  const restore = (raw) => {
    try {
      const incoming = parseBackup(raw);
      replaceProgress(drive.mergeProgress(progress, incoming));
      say(true, `Restored ${Object.keys(incoming).length} words.`);
      setText("");
    } catch { say(false, "That is not a Learn German backup. Choose the .json file you exported."); }
  };
  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    f.text().then(restore).catch(() => say(false, "That file could not be read."));
    e.target.value = "";
  };

  // drive.connect() must run synchronously in the click, before any await, or
  // iOS Safari silently blocks the popup.
  const driveConnect = () => {
    const connecting = drive.connect({ interactive: true });
    setDriveStatus((s) => ({ ...s, busy: true, error: null }));
    connecting.then(async (ok) => {
      if (!ok) { setDriveStatus((s) => ({ ...s, busy: false })); return; }
      if (await syncDrive()) { say(true, "Imported from Google Drive."); syncNow(); }
    }).catch((e) => setDriveStatus((s) => ({ ...s, busy: false, error: e.message })));
  };
  const driveDisconnect = async () => {
    await drive.disconnect();
    setDriveStatus({ connected: false, busy: false, lastSync: null, error: null });
  };

  return (
    <Panel>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", border: 0, padding: 0, color: "inherit", cursor: "pointer", textAlign: "left" }}>
        <span>
          <span className="h">Sync and backup</span>
          <span className="note" style={{ display: "block", marginTop: 4 }}>
            {cloudStatus.error ? "Cloud sync is not working right now" : cloudStatus.configured
              ? cloudStatus.busy ? "Syncing" : cloudStatus.lastSync ? `Synced ${new Date(cloudStatus.lastSync).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Cloud sync is on"
              : "Save your progress to a file, or restore it"}
          </span>
        </span>
        <span style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .15s", color: COLORS.mute }}><Icon name="chevron" /></span>
      </button>

      {open && (
        <div className="dm-reveal" style={{ display: "grid", gap: 16, marginTop: 16 }}>
          {cloudStatus.configured && (
            <div>
              <Button block disabled={cloudStatus.busy} onClick={syncNow}>{cloudStatus.busy ? "Syncing" : "Sync now"}</Button>
              {cloudStatus.error
                ? <p style={{ color: COLORS.dangerText, margin: "8px 0 0" }}>{cloudStatus.error}</p>
                : <p className="note" style={{ margin: "8px 0 0" }}>Runs by itself whenever you open or leave the app.</p>}
            </div>
          )}
          <div>
            <div className="row">
              <Button style={{ flex: 1 }} disabled={!count} onClick={download}>Export backup</Button>
              <Button style={{ flex: 1 }} disabled={!count} onClick={copy}>Copy</Button>
              <Button style={{ flex: 1 }} onClick={() => fileRef.current?.click()}>Restore file</Button>
            </div>
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} style={{ display: "none" }} />
            <p className="note" style={{ margin: "8px 0 0" }}>
              Progress on {count.toLocaleString()} words. {daysSince === null ? "No backup yet." : daysSince === 0 ? "Backed up today." : `Last backup ${daysSince} ${daysSince === 1 ? "day" : "days"} ago.`} Restoring adds to what you have and never lowers it.
            </p>
          </div>
          <div>
            <label className="note" htmlFor="backup-text">Or paste a backup</label>
            <textarea id="backup-text" className="field" value={text} onChange={(e) => setText(e.target.value)}
              style={{ width: "100%", minHeight: 74, padding: 10, marginTop: 6, resize: "vertical", display: "block" }} />
            {text.trim() && <Button small style={{ marginTop: 8 }} onClick={() => restore(text)}>Restore pasted backup</Button>}
          </div>
          {msg && <p role="status" style={{ margin: 0, color: msg.ok ? COLORS.successText : COLORS.dangerText }}>{msg.t}</p>}
          <div style={{ borderTop: `1px solid ${COLORS.border}`, paddingTop: 16 }}>
            {!driveStatus.connected
              ? <Button block disabled={driveStatus.busy} onClick={driveConnect}>{driveStatus.busy ? "Connecting" : "Import from Google Drive"}</Button>
              : <div className="row">
                <Button style={{ flex: 1 }} disabled={driveStatus.busy} onClick={syncDrive}>{driveStatus.busy ? "Syncing" : "Sync Google Drive"}</Button>
                <Button style={{ flex: 1 }} onClick={driveDisconnect}>Disconnect</Button>
              </div>}
            <p className="note" style={{ margin: "8px 0 0" }}>
              {cloudStatus.configured ? "Only needed once, to bring in an old Drive copy." : "Keeps your progress in a hidden app folder of your Google Drive."}
            </p>
            {driveStatus.error && <p style={{ color: COLORS.dangerText, margin: "8px 0 0" }}>{driveStatus.error}</p>}
          </div>
        </div>
      )}
    </Panel>
  );
}
