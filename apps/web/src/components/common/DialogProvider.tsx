import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

type ConfirmOptions = {
  title: string
  body?: ReactNode
  confirmText?: string
  cancelText?: string
  destructive?: boolean
}

type PromptOptions = {
  title: string
  body?: ReactNode
  defaultValue?: string
  placeholder?: string
  confirmText?: string
  cancelText?: string
  monospace?: boolean
}

type DialogApi = {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  prompt: (options: PromptOptions) => Promise<string | null>
}

type DialogState =
  | {
      kind: 'confirm'
      options: ConfirmOptions
    }
  | {
      kind: 'prompt'
      options: PromptOptions
      draft: string
    }
  | null

const DialogContext = createContext<DialogApi | null>(null)

export function useDialog(): DialogApi {
  const ctx = useContext(DialogContext)
  if (!ctx) throw new Error('useDialog must be used within DialogProvider')
  return ctx
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const resolverRef = useRef<((value: boolean | string | null) => void) | null>(null)
  const [state, setState] = useState<DialogState>(null)

  const isDestructive = state?.kind === 'confirm' && state.options.destructive

  const close = useCallback((value: boolean | string | null) => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setState(null)
    resolve?.(value)
  }, [])

  const confirm = useCallback(
    async (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolverRef.current = resolve as (value: boolean | string | null) => void
        setState({ kind: 'confirm', options })
      }),
    [],
  )

  const prompt = useCallback(
    async (options: PromptOptions) =>
      new Promise<string | null>((resolve) => {
        resolverRef.current = resolve as (value: boolean | string | null) => void
        setState({
          kind: 'prompt',
          options,
          draft: options.defaultValue ?? '',
        })
      }),
    [],
  )

  const api = useMemo<DialogApi>(() => ({ confirm, prompt }), [confirm, prompt])

  return (
    <DialogContext.Provider value={api}>
      {children}
      {state ? (
        <div className="modal-backdrop" onClick={() => close(state.kind === 'confirm' ? false : null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">{state.options.title}</div>
              <button
                className="modal-close"
                type="button"
                onClick={() => close(state.kind === 'confirm' ? false : null)}
                aria-label={t('close')}
              >
                ✕
              </button>
            </div>

            <div className="modal-body">
              {state.options.body ? <div style={{ whiteSpace: 'pre-wrap' }}>{state.options.body}</div> : null}

              {state.kind === 'prompt' ? (
                <div style={{ marginTop: 12 }}>
                  <input
                    className={`input ${state.options.monospace ? 'input-mono' : ''}`}
                    value={state.draft}
                    onChange={(e) =>
                      setState((prev) =>
                        prev && prev.kind === 'prompt' ? { ...prev, draft: e.target.value } : prev,
                      )
                    }
                    placeholder={state.options.placeholder}
                    autoFocus
                  />
                </div>
              ) : null}
            </div>

            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => close(state.kind === 'confirm' ? false : null)}
              >
                {state.options.cancelText ?? t('cancel')}
              </button>
              <button
                className={`btn ${isDestructive ? 'btn-danger' : 'btn-primary'}`}
                type="button"
                onClick={() => close(state.kind === 'confirm' ? true : state.kind === 'prompt' ? state.draft : null)}
              >
                {state.options.confirmText ??
                  (state.kind === 'confirm'
                    ? isDestructive
                      ? t('common.delete')
                      : t('common.confirm')
                    : t('common.ok'))}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DialogContext.Provider>
  )
}
