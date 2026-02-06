import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { invokeRpc } from "../../lib/invokeRpc";

type DirEntry = {
  name: string;
  path: string;
  is_dir: boolean;
  is_file: boolean;
};

type FsListDirResponse = {
  path: string;
  entries: DirEntry[];
};

type PathPickerModalProps = {
  open: boolean;
  title?: string;
  initialPath?: string | null;
  pickKind: "dir" | "file";
  multiple?: boolean;
  onClose: () => void;
  onPick: (pickedPaths: string[]) => void;
};

export default function PathPickerModal({
  open,
  title,
  initialPath,
  pickKind,
  multiple,
  onClose,
  onPick,
}: PathPickerModalProps) {
  const [loading, setLoading] = useState(false);
  const [cwd, setCwd] = useState<string>("");
  const [entries, setEntries] = useState<DirEntry[]>([]);
  const [manualPath, setManualPath] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);

  const load = useCallback(async (dir: string) => {
    setLoading(true);
    try {
      const res = await invokeRpc<FsListDirResponse>("fs_list_dir", { path: dir });
      setCwd(res.path);
      setEntries(res.entries);
      setManualPath(res.path);
      setSelectedFiles([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const start = initialPath?.trim()
        ? initialPath.trim()
        : await invokeRpc<string>("fs_get_home");
      await load(start);
    })();
  }, [initialPath, load, open]);

  const parentDir = useMemo(() => {
    if (!cwd) return null;
    const idx = cwd.lastIndexOf("/");
    if (idx <= 0) return null;
    return cwd.slice(0, idx);
  }, [cwd]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => (loading ? null : onClose())}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">{title ?? "Pick a path"}</div>
          <button
            className="modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close"
            disabled={loading}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label className="label">Current</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => void load(manualPath)}
                disabled={loading || !manualPath.trim()}
              >
                Go
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => (parentDir ? void load(parentDir) : null)}
                disabled={loading || !parentDir}
              >
                Up
              </button>
            </div>
          </div>

          <div className="analytics-table" role="table" aria-label="Directory entries">
            <div className="analytics-row analytics-row-head" role="row">
              <div className="analytics-cell" role="columnheader">
                Name
              </div>
              <div className="analytics-cell" role="columnheader" style={{ textAlign: "right" }}>
                Type
              </div>
            </div>
            {entries.map((e) => (
              <div
                key={e.path}
                className="analytics-row analytics-row-body"
                role="row"
                onDoubleClick={() => {
                  if (e.is_dir) void load(e.path);
                }}
                onClick={() => {
                  if (pickKind !== "file" || !e.is_file) return;
                  setSelectedFiles((prev) => {
                    const next = new Set(prev);
                    if (next.has(e.path)) {
                      next.delete(e.path);
                    } else {
                      if (!multiple) next.clear();
                      next.add(e.path);
                    }
                    return Array.from(next);
                  });
                }}
                style={{ cursor: e.is_dir ? "pointer" : "default" }}
              >
                <div className="analytics-cell" role="cell">
                  <div className="analytics-skill-name">{e.name}</div>
                  <div className="analytics-skill-id">{e.path}</div>
                </div>
                <div className="analytics-cell" role="cell" style={{ textAlign: "right" }}>
                  {e.is_dir ? "dir" : e.is_file ? (selectedFiles.includes(e.path) ? "file (selected)" : "file") : "other"}
                </div>
              </div>
            ))}
          </div>

          <div className="helper-text" style={{ marginTop: 12 }}>
            Tip: double click a directory to enter.
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              if (pickKind === "dir") {
                onPick([cwd]);
              } else if (selectedFiles.length > 0) {
                onPick(selectedFiles);
              } else if (manualPath.trim()) {
                onPick([manualPath.trim()]);
              } else {
                onPick([]);
              }
            }}
            disabled={
              loading ||
              (pickKind === "dir"
                ? !cwd.trim()
                : !(selectedFiles.length > 0 || manualPath.trim()))
            }
          >
            Pick
          </button>
        </div>
      </div>
    </div>
  );
}
