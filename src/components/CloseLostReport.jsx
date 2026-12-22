import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'
import { supabase } from '../lib/supabase'

const REASONS = [
  ['found_it', 'foundIt'],
  ['no_longer_needed', 'noLongerNeeded'],
]

export default function CloseLostReport({ itemId, onClosed }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  async function closeReport(event) {
    event.preventDefault()
    if (!reason) return
    setSaving(true)
    setError('')
    const { error: rpcError } = await supabase.rpc('close_own_lost_report', {
      p_item_id: itemId,
      p_reason: reason,
    })
    setSaving(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    setOpen(false)
    setReason('')
    onClosed?.()
  }

  return (
    <>
      <button className="ghost" type="button" onClick={() => { setError(''); setOpen(true) }}>{t('closeMyReport')}</button>
      {open && createPortal(
        <div className="editor-backdrop" onClick={() => setOpen(false)}>
          <form
            className="stack panel editor-dialog"
            onSubmit={closeReport}
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`close-lost-${itemId}`}
          >
            <h2 id={`close-lost-${itemId}`}>{t('whyCloseReport')}</h2>
            {REASONS.map(([value, key]) => (
              <label className="check" key={value}>
                <input
                  type="radio"
                  name={`close-reason-${itemId}`}
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                />
                <span>{t(key)}</span>
              </label>
            ))}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row-actions">
              <button className="ghost" type="button" onClick={() => setOpen(false)}>{t('cancel')}</button>
              <button className="ghost" type="submit" disabled={!reason || saving}>{t('closeReport')}</button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </>
  )
}
