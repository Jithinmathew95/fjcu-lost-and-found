import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'

const AuthContext = createContext(null)

const PROFILE_FIELDS = 'id, name, email, role, account_kind, desk_office_id, staff_application_status, staff_application_office_id'

function recoveryLinkPresent() {
  if (typeof window === 'undefined') return false
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  if (hash.get('error') || query.get('error')) return false
  return hash.get('type') === 'recovery'
    || query.get('type') === 'recovery'
    || (window.location.pathname === '/reset-password' && query.has('code'))
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(() => recoveryLinkPresent())

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setPasswordRecovery(false)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function loadProfile(userId) {
    const { data } = await supabase.from('profiles').select(PROFILE_FIELDS).eq('id', userId).single()
    return data
  }

  useEffect(() => {
    if (!supabase || !session?.user) {
      setProfile(null)
      return
    }
    let active = true
    loadProfile(session.user.id).then((data) => {
      if (active) setProfile(data)
    })
    return () => {
      active = false
    }
  }, [session])

  const value = useMemo(() => {
    async function signUp({ name, email, password, confirmPassword, accountKind, deskOfficeId }) {
      if (!password || password !== confirmPassword) {
        const mismatch = new Error('password_mismatch')
        mismatch.code = 'password_mismatch'
        throw mismatch
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name.trim(),
            account_kind: accountKind === 'staff' ? 'staff' : 'student',
            desk_office_id: deskOfficeId ? String(deskOfficeId) : '',
          },
        },
      })
      if (error) throw error
      if (!data.session) {
        throw new Error('Account created. Log in with the same email and password.')
      }
      return data
    }

    async function signIn({ email, password }) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return data
    }

    async function changePassword({ password, confirmPassword }) {
      if (!password || password !== confirmPassword) {
        const mismatch = new Error('password_mismatch')
        mismatch.code = 'password_mismatch'
        throw mismatch
      }
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
    }

    async function signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      setPasswordRecovery(false)
    }

    async function refreshProfile() {
      if (!session?.user) return null
      const data = await loadProfile(session.user.id)
      setProfile(data)
      return data
    }

    const role = profile?.role
    const isStaff = role === 'desk' || role === 'admin' || role === 'super_admin'
    const isAdmin = role === 'admin' || role === 'super_admin'
    const isSuper = role === 'super_admin'

    return {
      session,
      profile,
      loading,
      passwordRecovery,
      configured: Boolean(supabase),
      isStaff,
      isAdmin,
      isSuper,
      signUp,
      signIn,
      changePassword,
      signOut,
      refreshProfile,
    }
  }, [session, profile, loading, passwordRecovery])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
