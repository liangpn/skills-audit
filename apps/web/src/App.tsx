import { useCallback, useMemo, useState } from 'react'
import './App.css'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'sonner'

import AgentsPanel from './components/agents/AgentsPanel'
import CodexAnalyticsPanel from './components/analytics/CodexAnalyticsPanel'
import PromptsPanel from './components/prompts/PromptsPanel'
import ProvidersPanel from './components/providers/ProvidersPanel'
import SkillAuditPanel from './components/audit/SkillAuditPanel'
import WorkRulesPanel from './components/workRules/WorkRulesPanel'
import RefineryPanel from './components/refinery/RefineryPanel'
import { DialogProvider } from './components/common/DialogProvider'
import type { ManagedSkill } from './components/skills/types'
import { invokeRpc } from './lib/invokeRpc'

type TabKey = 'refinery' | 'audit' | 'work_rules' | 'analytics' | 'providers' | 'prompts' | 'agents'

export default function App() {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<TabKey>('refinery')

  const invoke = useCallback(
    <T,>(command: string, args?: Record<string, unknown>) => invokeRpc<T>(command, args),
    [],
  )

  const managedSkills = useMemo<ManagedSkill[]>(() => [], [])

  const body = useMemo(() => {
    switch (tab) {
      case 'refinery':
        return <RefineryPanel isTauri={true} invokeTauri={invoke} managedSkills={managedSkills} t={t} />
      case 'audit':
        return <SkillAuditPanel isTauri={true} invokeTauri={invoke} t={t} />
      case 'work_rules':
        return <WorkRulesPanel isTauri={true} invokeTauri={invoke} t={t} />
      case 'analytics':
        return <CodexAnalyticsPanel invokeTauri={invoke} t={t} />
      case 'providers':
        return <ProvidersPanel isTauri={true} invokeTauri={invoke} t={t} />
      case 'prompts':
        return <PromptsPanel isTauri={true} invokeTauri={invoke} t={t} />
      case 'agents':
        return <AgentsPanel isTauri={true} invokeTauri={invoke} t={t} />
      default:
        return null
    }
  }, [invoke, managedSkills, t, tab])

  return (
    <DialogProvider>
      <div className="skills-app">
        <Toaster richColors />

        <header className="skills-header">
          <div className="brand-area">
            <div className="brand-text-wrap">
              <div className="brand-text">skills-audit</div>
              <div className="brand-subtitle">{t('subtitle')}</div>
            </div>
          </div>
          <div className="header-actions">
            <button
              type="button"
              className="lang-btn"
              onClick={() => {
                const current = (i18n.resolvedLanguage ?? i18n.language ?? 'en').toLowerCase()
                const next = current.startsWith('zh') ? 'en' : 'zh'
                try {
                  window.localStorage.setItem('skills-language', next)
                } catch {
                  // ignore storage failures
                }
                void i18n.changeLanguage(next)
              }}
              aria-label={
                (i18n.resolvedLanguage ?? i18n.language)?.toLowerCase().startsWith('zh')
                  ? t('languageOptions.en')
                  : t('languageOptions.zh')
              }
              title={
                (i18n.resolvedLanguage ?? i18n.language)?.toLowerCase().startsWith('zh')
                  ? t('languageOptions.en')
                  : t('languageOptions.zh')
              }
            >
              {(i18n.resolvedLanguage ?? i18n.language)?.toLowerCase().startsWith('zh')
                ? t('languageShort.en')
                : t('languageShort.zh')}
            </button>
          </div>
        </header>

        <main className="skills-main">
          <div className="top-tabs">
            <button
              type="button"
              className={`top-tab ${tab === 'refinery' ? 'active' : ''}`}
              onClick={() => setTab('refinery')}
            >
              {t('tabs.refinery')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'audit' ? 'active' : ''}`}
              onClick={() => setTab('audit')}
            >
              {t('tabs.audit')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'work_rules' ? 'active' : ''}`}
              onClick={() => setTab('work_rules')}
            >
              {t('tabs.workRules')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'analytics' ? 'active' : ''}`}
              onClick={() => setTab('analytics')}
            >
              {t('tabs.analytics')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'providers' ? 'active' : ''}`}
              onClick={() => setTab('providers')}
            >
              {t('tabs.providers')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'prompts' ? 'active' : ''}`}
              onClick={() => setTab('prompts')}
            >
              {t('tabs.prompts')}
            </button>
            <button
              type="button"
              className={`top-tab ${tab === 'agents' ? 'active' : ''}`}
              onClick={() => setTab('agents')}
            >
              {t('tabs.agents')}
            </button>
          </div>

          {body}
        </main>
      </div>
    </DialogProvider>
  )
}
