import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import type { TFunction } from 'i18next'
import { RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type {
  ClearCodexAnalyticsResult,
  CodexAnalyticsConfig,
  CodexSessionDay,
  CodexScanStats,
  SkillUsageLeaderboardRow,
  SkillUsageProjectRow,
} from './types'

type CodexAnalyticsPanelProps = {
  invokeTauri: <T,>(command: string, args?: Record<string, unknown>) => Promise<T>
  t: TFunction
}

const MIN_INTERVAL_SECS = 300

const formatRelative = (t: TFunction, ms: number | null | undefined) => {
  if (!ms) return t('relative.empty')
  const diff = Date.now() - ms
  if (diff < 0) return t('relative.empty')
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return t('relative.justNow')
  if (minutes < 60) {
    return t('relative.minutesAgo', { minutes })
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return t('relative.hoursAgo', { hours })
  }
  const days = Math.floor(hours / 24)
  return t('relative.daysAgo', { days })
}

const CodexAnalyticsPanel = ({ invokeTauri, t }: CodexAnalyticsPanelProps) => {
  const [config, setConfig] = useState<CodexAnalyticsConfig | null>(null)
  const [range, setRange] = useState<'24h' | '7d' | 'all'>('24h')
  const [leaderboard, setLeaderboard] = useState<SkillUsageLeaderboardRow[]>([])
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null)
  const [details, setDetails] = useState<SkillUsageProjectRow[]>([])
  const [scanStats, setScanStats] = useState<CodexScanStats | null>(null)
  const [clearResult, setClearResult] = useState<ClearCodexAnalyticsResult | null>(null)
  const [availableDays, setAvailableDays] = useState<CodexSessionDay[]>([])
  const [selectedDays, setSelectedDays] = useState<Record<string, boolean>>({})
  const [loadingDays, setLoadingDays] = useState(false)
  const [loadingConfig, setLoadingConfig] = useState(false)
  const [loadingScan, setLoadingScan] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sinceMs = useMemo(() => {
    const now = Date.now()
    if (range === '24h') return now - 24 * 60 * 60 * 1000
    if (range === '7d') return now - 7 * 24 * 60 * 60 * 1000
    return null
  }, [range])

  const loadConfig = useCallback(async () => {
    setLoadingConfig(true)
    setError(null)
    try {
      const cfg = await invokeTauri<CodexAnalyticsConfig>('get_codex_analytics_config')
      setConfig(cfg)
      return cfg
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setConfig(null)
      return null
    } finally {
      setLoadingConfig(false)
    }
  }, [invokeTauri])

  const loadLeaderboard = useCallback(async () => {
    setError(null)
    try {
      const rows = await invokeTauri<SkillUsageLeaderboardRow[]>('get_codex_leaderboard', {
        sinceMs: sinceMs ?? undefined,
        limit: 200,
      })
      setLeaderboard(rows)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setLeaderboard([])
    }
  }, [invokeTauri, sinceMs])

  const loadDetails = useCallback(
    async (skillId: string) => {
      setError(null)
      try {
        const rows = await invokeTauri<SkillUsageProjectRow[]>('get_codex_skill_usage_details', {
          skillId,
          sinceMs: sinceMs ?? undefined,
        })
        setDetails(rows)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        setDetails([])
      }
    },
    [invokeTauri, sinceMs],
  )

  const updateConfig = useCallback(
    async (patch: Partial<CodexAnalyticsConfig>) => {
      if (!config) return
      setError(null)
      const next: CodexAnalyticsConfig = { ...config, ...patch }
      try {
        const saved = await invokeTauri<CodexAnalyticsConfig>('set_codex_analytics_config', {
          config: next,
        })
        setConfig(saved)
        return saved
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
        return null
      }
    },
    [config, invokeTauri],
  )

  const scanNow = useCallback(async () => {
    setLoadingScan(true)
    setError(null)
    setClearResult(null)
    try {
      const stats = await invokeTauri<CodexScanStats>('scan_codex_analytics_now')
      setScanStats(stats)
      await loadConfig()
      await loadLeaderboard()
      if (selectedSkillId) {
        await loadDetails(selectedSkillId)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingScan(false)
    }
  }, [invokeTauri, loadConfig, loadDetails, loadLeaderboard, selectedSkillId])

  const loadSessionDays = useCallback(async () => {
    setLoadingDays(true)
    setError(null)
    try {
      const days = await invokeTauri<CodexSessionDay[]>('list_codex_session_days')
      setAvailableDays(days)
      setSelectedDays((prev) => {
        const next: Record<string, boolean> = {}
        days.forEach((d) => {
          if (prev[d.day]) next[d.day] = true
        })
        return next
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setAvailableDays([])
    } finally {
      setLoadingDays(false)
    }
  }, [invokeTauri])

  const selectedDayRows = useMemo(
    () => availableDays.filter((d) => Boolean(selectedDays[d.day])),
    [availableDays, selectedDays],
  )
  const selectedDayCount = selectedDayRows.length
  const selectedFileCount = useMemo(() => selectedDayRows.reduce((sum, d) => sum + d.files, 0), [selectedDayRows])

  const backfillSelectedDays = useCallback(async () => {
    if (!config?.enabled) return
    const days = selectedDayRows.map((d) => d.day)
    if (days.length === 0) {
      setError(t('analytics.backfillSelectHint'))
      toast.error(t('analytics.backfillSelectHint'))
      return
    }
    setLoadingScan(true)
    setError(null)
    setClearResult(null)
    try {
      const stats = await invokeTauri<CodexScanStats>('backfill_codex_analytics', { days })
      setScanStats(stats)
      toast.success(
        t('analytics.scanSummary', {
          files: stats.scanned_files,
          lines: stats.processed_lines,
          events: stats.new_events,
          errors: stats.parse_errors,
        }),
      )
      const missing = stats.missing_skill_dir ?? 0
      if (stats.matched_use_skill > 0 || missing > 0 || stats.skipped_skill_not_found > 0 || stats.duplicate_events > 0) {
        toast.message(
          t('analytics.scanDebug', {
            matched: stats.matched_use_skill,
            missing,
            skipped: stats.skipped_skill_not_found,
            dups: stats.duplicate_events,
          }),
        )
      }
      await loadConfig()
      await loadLeaderboard()
      if (selectedSkillId) {
        await loadDetails(selectedSkillId)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingScan(false)
    }
  }, [config?.enabled, invokeTauri, loadConfig, loadDetails, loadLeaderboard, selectedDayRows, selectedSkillId, t])

  const clearData = useCallback(async () => {
    setLoadingScan(true)
    setError(null)
    setScanStats(null)
    try {
      const result = await invokeTauri<ClearCodexAnalyticsResult>('clear_codex_analytics')
      setClearResult(result)
      setSelectedSkillId(null)
      setDetails([])
      await loadConfig()
      await loadLeaderboard()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingScan(false)
    }
  }, [invokeTauri, loadConfig, loadLeaderboard])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  useEffect(() => {
    void loadLeaderboard()
    if (selectedSkillId) {
      void loadDetails(selectedSkillId)
    }
  }, [loadDetails, loadLeaderboard, selectedSkillId, sinceMs])

  useEffect(() => {
    if (!config?.enabled) return
    const intervalSecs = Math.max(MIN_INTERVAL_SECS, config.interval_secs)
    const handle = window.setInterval(() => {
      void scanNow()
    }, intervalSecs * 1000)
    return () => window.clearInterval(handle)
  }, [config?.enabled, config?.interval_secs, scanNow])

  const minutes = config ? Math.round(config.interval_secs / 60) : 5

  const statusText = useMemo(() => {
    if (loadingConfig) return t('analytics.loading')
    if (!config?.enabled) return t('analytics.disabledHint')
    if (scanStats) {
      return t('analytics.scanSummary', {
        files: scanStats.scanned_files,
        lines: scanStats.processed_lines,
        events: scanStats.new_events,
        errors: scanStats.parse_errors,
      })
    }
    if (clearResult) {
      return t('analytics.clearSummary', { count: clearResult.deleted_events })
    }
    return ''
  }, [clearResult, config?.enabled, loadingConfig, scanStats, t])

  const debugText = useMemo(() => {
    if (!scanStats) return ''
    return t('analytics.scanDebug', {
      matched: scanStats.matched_use_skill,
      missing: scanStats.missing_skill_dir ?? 0,
      skipped: scanStats.skipped_skill_not_found,
      dups: scanStats.duplicate_events,
    })
  }, [scanStats, t])

  const lastScanText = useMemo(() => {
    if (!config?.enabled) return t('analytics.lastScanNever')
    const when = config.last_scan_ms ?? null
    if (!when) return t('analytics.lastScanNever')
    return t('analytics.lastScan', { when: formatRelative(t, when) })
  }, [config?.enabled, config?.last_scan_ms, t])

	  return (
	    <div className="analytics-page">
	      <div className="analytics-grid">
	        <div className="analytics-card">
	          <div className="analytics-card-title">{t('analytics.settingsTitle')}</div>

	          {error ? <div className="analytics-error">{error}</div> : null}

	          <div className="analytics-actions">
	            <button className="btn btn-secondary" type="button" onClick={() => void loadConfig()} disabled={loadingConfig}>
	              {t('refresh')}
	            </button>
	            <button
	              className="btn btn-secondary"
	              type="button"
	              onClick={() => void scanNow()}
	              disabled={loadingScan || !config?.enabled}
	              title={!config?.enabled ? t('analytics.scanDisabled') : undefined}
	            >
	              <RefreshCw size={16} />
	              {loadingScan ? t('analytics.loading') : t('scanNow')}
	            </button>
	            <button className="btn btn-secondary btn-danger" type="button" onClick={() => void clearData()} disabled={loadingScan}>
	              <Trash2 size={16} />
	              {t('analytics.clearData')}
	            </button>
	          </div>

	          <div className="analytics-settings">
	            <div className="analytics-setting">
	              <div className="analytics-setting-title">{t('analytics.enableTitle')}</div>
	              <div className="analytics-setting-desc">{t('analytics.enableDesc')}</div>
	              <label className="toggle">
                <input
                  type="checkbox"
                  checked={Boolean(config?.enabled)}
                  onChange={(e) => void updateConfig({ enabled: e.target.checked })}
                  disabled={loadingConfig}
                />
                <span className="toggle-slider" />
              </label>
            </div>

            <div className="analytics-setting">
              <div className="analytics-setting-title">{t('analytics.intervalTitle')}</div>
              <div className="analytics-setting-desc">{t('analytics.intervalDesc')}</div>
              <div className="analytics-input-row">
                <input
                  className="input"
                  type="number"
                  min={5}
                  max={1440}
                  value={minutes}
                  onChange={(e) => void updateConfig({ interval_secs: Math.max(300, Number(e.target.value) * 60) })}
                  disabled={loadingConfig}
                  style={{ width: 120 }}
                />
                <span className="helper-text">{t('analytics.minutes')}</span>
              </div>
            </div>

            <div className="analytics-setting">
              <div className="analytics-setting-title">{t('analytics.projectModeTitle')}</div>
              <div className="analytics-setting-desc">{t('analytics.projectModeDesc')}</div>
              <select
                className="input"
                value={config?.project_mode ?? 'git_root_or_workdir'}
                onChange={(e) => void updateConfig({ project_mode: e.target.value as CodexAnalyticsConfig['project_mode'] })}
                disabled={loadingConfig}
              >
                <option value="git_root_or_workdir">{t('analytics.projectModeGit')}</option>
                <option value="workdir">{t('analytics.projectModeWorkdir')}</option>
              </select>
            </div>

            <div className="analytics-setting">
              <div className="analytics-setting-title">{t('analytics.retentionTitle')}</div>
              <div className="analytics-setting-desc">{t('analytics.retentionDesc')}</div>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={Boolean(config?.retention_enabled)}
                  onChange={(e) => void updateConfig({ retention_enabled: e.target.checked })}
                  disabled={loadingConfig}
                />
                <span className="toggle-slider" />
              </label>
            </div>

            <div className="analytics-setting">
              <div className="analytics-setting-title">{t('analytics.retentionDaysTitle')}</div>
              <div className="analytics-setting-desc">{t('analytics.retentionDaysDesc')}</div>
              <div className="analytics-input-row">
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={3650}
                  value={config?.retention_days ?? 30}
                  onChange={(e) => void updateConfig({ retention_days: Number(e.target.value) })}
                  disabled={loadingConfig || !config?.retention_enabled}
                  style={{ width: 120 }}
                />
                <span className="helper-text">{t('analytics.days')}</span>
              </div>
            </div>
          </div>

	          {statusText ? <div className="analytics-note">{statusText}</div> : null}
	          {debugText ? <div className="analytics-note">{debugText}</div> : null}
	          <div className="analytics-note">{lastScanText}</div>

	          <div className="analytics-backfill">
	            <div className="analytics-backfill-head">
	              <div className="analytics-backfill-title">{t('analytics.backfillTitle')}</div>
	              <div className="analytics-backfill-actions">
	                <button
	                  className="btn btn-secondary"
	                  type="button"
	                  onClick={() => void loadSessionDays()}
	                  disabled={loadingDays || loadingScan || !config?.enabled}
	                  title={!config?.enabled ? t('analytics.backfillDisabled') : undefined}
	                >
	                  {t('analytics.backfillLoadDays')}
	                </button>
	                <button
	                  className="btn btn-secondary"
	                  type="button"
	                  onClick={() => {
	                    const next: Record<string, boolean> = {}
	                    availableDays.forEach((d) => (next[d.day] = true))
	                    setSelectedDays(next)
	                  }}
	                  disabled={loadingScan || availableDays.length === 0}
	                >
	                  {t('analytics.backfillSelectAll')}
	                </button>
	                <button
	                  className="btn btn-secondary"
	                  type="button"
	                  onClick={() => setSelectedDays({})}
	                  disabled={loadingScan || selectedDayCount === 0}
	                >
	                  {t('analytics.backfillClear')}
	                </button>
	              </div>
	            </div>

	            <div className="helper-text">{t('analytics.backfillDesc')}</div>

	            {!config?.enabled ? (
	              <div className="helper-text">{t('analytics.backfillDisabled')}</div>
	            ) : loadingDays ? (
	              <div className="helper-text">{t('analytics.loading')}</div>
	            ) : availableDays.length === 0 ? (
	              <div className="helper-text">{t('analytics.backfillNoDays')}</div>
	            ) : (
	              <div className="analytics-backfill-days">
	                {availableDays.map((d) => (
	                  <label key={d.day} className="analytics-backfill-day">
	                    <input
	                      type="checkbox"
	                      checked={Boolean(selectedDays[d.day])}
	                      onChange={(e) => setSelectedDays((prev) => ({ ...prev, [d.day]: e.target.checked }))}
	                    />
	                    <span className="analytics-backfill-day-label mono">{d.day}</span>
	                    <span className="analytics-backfill-day-meta mono">{d.files}</span>
	                  </label>
	                ))}
	              </div>
	            )}

	            <div className="analytics-backfill-footer">
	              <div className="helper-text">{t('analytics.backfillSelectedSummary', { days: selectedDayCount, files: selectedFileCount })}</div>
	              <button
	                className="btn btn-primary"
	                type="button"
	                onClick={() => void backfillSelectedDays()}
	                disabled={loadingScan || !config?.enabled || availableDays.length === 0 || selectedDayCount === 0}
	                title={!config?.enabled ? t('analytics.backfillDisabled') : undefined}
	              >
	                {loadingScan ? t('analytics.loading') : t('analytics.backfillRun')}
	              </button>
	            </div>
	          </div>

	          <div className="analytics-note">
	            <div className="analytics-note-title">{t('analytics.howItWorksTitle')}</div>
	            <ul className="analytics-note-list">
	              <li>{t('analytics.howItWorks1')}</li>
	              <li>{t('analytics.howItWorks2')}</li>
	              <li>{t('analytics.howItWorks5')}</li>
	              <li>{t('analytics.howItWorks3')}</li>
	              <li>{t('analytics.howItWorks4')}</li>
	            </ul>
	          </div>
	        </div>

	        <div className="analytics-card">
	          <div className="analytics-card-title">{t('analytics.leaderboardTitle')}</div>

	          <div className="analytics-range-row">
	            <div className="analytics-range-label">{t('analytics.rangeTitle')}</div>
	            <div className="analytics-range-tabs" role="tablist">
	              <button
	                type="button"
	                className={`analytics-range-tab ${range === '24h' ? 'active' : ''}`}
	                aria-selected={range === '24h'}
	                onClick={() => setRange('24h')}
	              >
	                {t('analytics.range24h')}
	              </button>
	              <button
	                type="button"
	                className={`analytics-range-tab ${range === '7d' ? 'active' : ''}`}
	                aria-selected={range === '7d'}
	                onClick={() => setRange('7d')}
	              >
	                {t('analytics.range7d')}
	              </button>
	              <button
	                type="button"
	                className={`analytics-range-tab ${range === 'all' ? 'active' : ''}`}
	                aria-selected={range === 'all'}
	                onClick={() => setRange('all')}
	              >
	                {t('analytics.rangeAll')}
	              </button>
	            </div>
	          </div>

	          <div className="analytics-table" role="table">
	            <div className="analytics-row analytics-row-head" role="row">
	              <div className="analytics-cell" role="columnheader">
	                {t('analytics.colSkill')}
	              </div>
	              <div className="analytics-cell" role="columnheader">
	                {t('analytics.colCalls')}
	              </div>
	              <div className="analytics-cell" role="columnheader">
	                {t('analytics.colProjects')}
	              </div>
	              <div className="analytics-cell" role="columnheader">
	                {t('analytics.colTools')}
	              </div>
	              <div className="analytics-cell" role="columnheader">
	                {t('analytics.colLastUsed')}
	              </div>
	            </div>

	            {leaderboard.length === 0 ? (
	              <div className="analytics-empty">{t('analytics.noData')}</div>
	            ) : (
	              leaderboard.map((row) => (
	                <button
	                  className={`analytics-row analytics-row-body${selectedSkillId === row.skill_id ? ' selected' : ''}`}
	                  type="button"
	                  key={row.skill_id}
	                  onClick={() => {
	                    setSelectedSkillId(row.skill_id)
	                    void loadDetails(row.skill_id)
	                  }}
	                >
	                  <div className="analytics-cell analytics-skill-cell" role="cell">
                    <div className="analytics-skill-name">
                      {row.skill_name}
                      {row.skill_id.startsWith('.system/') ? <span className="analytics-badge">{t('analytics.badgeSystem')}</span> : null}
                      {row.installed === false ? <span className="analytics-badge">{t('analytics.badgeMissing')}</span> : null}
                    </div>
	                    <div className="analytics-skill-id mono">{row.skill_id}</div>
	                  </div>
	                  <div className="analytics-cell mono" role="cell">
	                    {row.calls}
	                  </div>
	                  <div className="analytics-cell mono" role="cell">
	                    {row.projects}
	                  </div>
	                  <div className="analytics-cell mono" role="cell">
	                    {row.tools}
	                  </div>
	                  <div className="analytics-cell" role="cell">
	                    {formatRelative(t, row.last_ts_ms)}
	                  </div>
	                </button>
	              ))
	            )}
	          </div>

	          <div className="analytics-details">
	            <div className="analytics-details-title">{t('analytics.detailsTitle')}</div>
	            {!selectedSkillId ? (
	              <div className="analytics-empty">{t('analytics.noDetails')}</div>
	            ) : details.length === 0 ? (
	              <div className="analytics-empty">{t('analytics.noData')}</div>
	            ) : (
	              <div className="analytics-details-table" role="table">
	                <div className="analytics-details-row analytics-details-head" role="row">
	                  <div className="analytics-details-cell" role="columnheader">
	                    {t('analytics.colProject')}
	                  </div>
	                  <div className="analytics-details-cell" role="columnheader">
	                    {t('analytics.colCalls')}
	                  </div>
	                  <div className="analytics-details-cell" role="columnheader">
	                    {t('analytics.colLastUsed')}
	                  </div>
	                </div>
	                {details.map((row) => (
	                  <div className="analytics-details-row analytics-details-body" role="row" key={row.project_path}>
	                    <div className="analytics-details-cell mono" role="cell">
	                      {row.project_path}
	                    </div>
	                    <div className="analytics-details-cell mono" role="cell">
	                      {row.calls}
	                    </div>
	                    <div className="analytics-details-cell" role="cell">
	                      {formatRelative(t, row.last_ts_ms)}
	                    </div>
	                  </div>
	                ))}
	              </div>
	            )}
	          </div>
	        </div>
	      </div>
	    </div>
	  )
	}

export default memo(CodexAnalyticsPanel)
