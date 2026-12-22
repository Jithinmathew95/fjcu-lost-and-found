import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  )
}

function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path d="M10.5 10.7a2.75 2.75 0 0 0 3.8 3.8" strokeLinecap="round" />
      <path d="M9.4 5.6A10 10 0 0 1 12 5.2c6 0 9.5 6.8 9.5 6.8a18 18 0 0 1-3.1 4.1" strokeLinecap="round" />
      <path d="M6.2 6.5C3.8 8.2 2.5 12 2.5 12S6 18.8 12 18.8a10 10 0 0 0 3.8-.8" strokeLinecap="round" />
    </svg>
  )
}

function PasswordControl({ id, name, value, onChange, autoComplete, minLength, required }) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!visible) return undefined
    const timer = window.setTimeout(() => setVisible(false), 5000)
    return () => window.clearTimeout(timer)
  }, [visible])

  useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return undefined
    function hide() {
      setVisible(false)
    }
    form.addEventListener('submit', hide)
    return () => form.removeEventListener('submit', hide)
  }, [])

  return (
    <span className="password-field">
      <input
        ref={inputRef}
        id={id}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
        spellCheck="false"
        autoCapitalize="off"
      />
      <button
        className="password-toggle"
        type="button"
        aria-label={visible ? t('hidePassword') : t('showPassword')}
        aria-pressed={visible}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </span>
  )
}

export function PasswordField({ id, label, name, value, onChange, autoComplete, minLength, required = true, hint }) {
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <PasswordControl
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        minLength={minLength}
        required={required}
      />
      {hint && <small className="hint">{hint}</small>}
    </label>
  )
}

export function ConfirmPasswordField({ id, password, value, onChange, minLength = 6 }) {
  const { t } = useI18n()
  const typed = value.length > 0
  const matches = typed && value === password
  return (
    <label className="field" htmlFor={id}>
      <span>{t('confirmPassword')}</span>
      <PasswordControl
        id={id}
        name="confirm-password"
        value={value}
        onChange={onChange}
        autoComplete="new-password"
        minLength={minLength}
        required
      />
      {typed && !matches && <p className="error password-hint" role="alert">{t('passwordMismatch')}</p>}
      {matches && (
        <p className="password-match" role="status">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
            <path d="M5 12.5 9.2 17 19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="sr-only">{t('passwordsMatch')}</span>
        </p>
      )}
    </label>
  )
}
