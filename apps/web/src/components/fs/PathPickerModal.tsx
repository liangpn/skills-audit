import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { invokeRpc } from '../../lib/invokeRpc'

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
  open: boolean
  title?: string
  initialPath?: string | null
  pickKind: 'dir' | 'file'
  multiple?: boolean
  onClose: () => void
  onPick: (pickedPaths: string[]) => void
}

export default function PathPickerModal({
  open,
  title,
  initialPath,
  pickKind,
  multiple,
  onClose,
  onPick,
}: PathPickerModalProps) {
  const { t } = useTranslation()
  const [loading, setLoading] = useState(false)
  const [cwd, setCwd] = useState<string>('')
  const [entries, setEntries] = useState<DirEntry[]>([])
  const [cwdInput, setCwdInput] = useState('')
  const [pickedPath, setPickedPath] = useState('')
  const [selectedDir, setSelectedDir] = useState<string | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  const PAGE_SIZE = 200

  const load = useCallback(async (dir: string) => {
    setLoading(true)
    try {
      const res = await invokeRpc<FsListDirResponse>('fs_list_dir', { path: dir })
      setCwd(res.path)
      setEntries(res.entries)
      setCwdInput(res.path)
      setPickedPath('')
      setSelectedDir(null)
      setSelectedFiles([])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    void (async () => {
      const start = initialPath?.trim()
        ? initialPath.trim()
        : await invokeRpc<string>('fs_get_home')
      await load(start)
    })()
  }, [initialPath, load, open])

  const parentDir = useMemo(() => {
    if (!cwd) return null
    const idx = cwd.lastIndexOf('/')
    if (idx <= 0) return null
    return cwd.slice(0, idx)
  }, [cwd])

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((e) => e.name.toLowerCase().includes(q) || e.path.toLowerCase().includes(q))
  }, [entries, query])

  const totalPages = useMemo(() => Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE)), [
    PAGE_SIZE,
    filteredEntries.length,
  ])

  useEffect(() => {
    setPage(1)
  }, [cwd, query])

  useEffect(() => {
    setPage((prev) => Math.min(Math.max(1, prev), totalPages))
  }, [totalPages])

  const pagedEntries = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredEntries.slice(start, start + PAGE_SIZE)
  }, [PAGE_SIZE, filteredEntries, page])

  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={() => (loading ? null : onClose())}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">{title ?? t('pathPicker.title')}</div>
          <button
            className="modal-close"
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            disabled={loading}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label className="label">{t('pathPicker.current')}</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                className="input"
                value={cwdInput}
                onChange={(e) => setCwdInput(e.target.value)}
                style={{ flex: 1 }}
              />
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => void load(cwdInput)}
                disabled={loading || !cwdInput.trim()}
              >
                {t('pathPicker.go')}
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => (parentDir ? void load(parentDir) : null)}
                disabled={loading || !parentDir}
              >
                {t('pathPicker.up')}
              </button>
            </div>
          </div>

          {pickKind === 'file' ? (
            <div className="form-group" style={{ marginTop: 12 }}>
              <label className="label">{t('pathPicker.selectedFile')}</label>
              <input
                className="input"
                value={pickedPath}
                onChange={(e) => setPickedPath(e.target.value)}
                placeholder={t('pathPicker.selectedFilePlaceholder')}
                aria-label={t('pathPicker.selectedFile')}
              />
              <div className="helper-text" style={{ marginTop: 6 }}>
                {multiple
                  ? t('pathPicker.selectedFilesCount', { count: selectedFiles.length })
                  : t('pathPicker.selectedFilesCountSingle', { count: selectedFiles.length })}
              </div>
            </div>
          ) : null}

          <div className="form-group" style={{ marginTop: 12 }}>
            <label className="label">{t('pathPicker.search')}</label>
            <input
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('pathPicker.searchPlaceholder')}
              aria-label={t('pathPicker.search')}
            />
          </div>

          <div
            className="analytics-table"
            role="table"
            aria-label={t('pathPicker.ariaEntries')}
            style={{ maxHeight: 520, overflowY: 'auto', overflowX: 'auto' }}
          >
            <div className="analytics-row analytics-row-head" role="row">
              <div className="analytics-cell" role="columnheader">
                {t('pathPicker.colName')}
              </div>
              <div className="analytics-cell" role="columnheader" style={{ textAlign: "right" }}>
                {t('pathPicker.colType')}
              </div>
            </div>
            {pagedEntries.map((e) => (
              <div
                key={e.path}
                className={`analytics-row analytics-row-body${
                  (pickKind === 'dir' && selectedDir === e.path) ||
                  (pickKind === 'file' && selectedFiles.includes(e.path))
                    ? ' selected'
                    : ''
                }`}
                role="row"
                onDoubleClick={() => {
                  if (e.is_dir) void load(e.path)
                }}
                onClick={() => {
                  if (pickKind === 'dir') {
                    if (!e.is_dir) return
                    setSelectedDir(e.path)
                    return
                  }

                  if (!e.is_file) return
                  setPickedPath(e.path)
                  setSelectedFiles((prev) => {
                    const next = new Set(prev)
                    if (next.has(e.path)) {
                      next.delete(e.path)
                    } else {
                      if (!multiple) next.clear()
                      next.add(e.path)
                    }
                    return Array.from(next)
                  })
                }}
                style={{ cursor: e.is_dir ? 'pointer' : 'default' }}
              >
                <div className="analytics-cell" role="cell">
                  <div className="analytics-skill-name">{e.name}</div>
                  <div className="analytics-skill-id">{e.path}</div>
                </div>
                <div className="analytics-cell" role="cell" style={{ textAlign: "right" }}>
                  {e.is_dir
                    ? t('pathPicker.typeDir')
                    : e.is_file
                      ? selectedFiles.includes(e.path)
                        ? t('pathPicker.typeFileSelected')
                        : t('pathPicker.typeFile')
                      : t('pathPicker.typeOther')}
                </div>
              </div>
            ))}
          </div>

          {filteredEntries.length > PAGE_SIZE ? (
            <div className="refinery-pagination" style={{ marginTop: 12 }}>
              <button
                className="icon-btn"
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                title={t('refinery.prevPage')}
                aria-label={t('refinery.prevPage')}
              >
                ‹
              </button>
              <div className="refinery-pagination-label">
                {page} / {totalPages}
              </div>
              <button
                className="icon-btn"
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                title={t('refinery.nextPage')}
                aria-label={t('refinery.nextPage')}
              >
                ›
              </button>
            </div>
          ) : null}

          <div className="helper-text" style={{ marginTop: 12 }}>
            {pickKind === 'dir'
              ? t('pathPicker.tipDir')
              : multiple
                ? t('pathPicker.tipFiles')
                : t('pathPicker.tipFile')}
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>
            {t('cancel')}
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              if (pickKind === 'dir') {
                onPick([selectedDir?.trim() ? selectedDir : cwd])
              } else if (selectedFiles.length > 0) {
                onPick(selectedFiles)
              } else if (pickedPath.trim()) {
                onPick([pickedPath.trim()])
              } else {
                onPick([])
              }
            }}
            disabled={
              loading ||
              (pickKind === 'dir'
                ? !(selectedDir?.trim() || cwd.trim())
                : !(selectedFiles.length > 0 || pickedPath.trim()))
            }
          >
            {t('pathPicker.pick')}
          </button>
        </div>
      </div>
    </div>
  )
}
