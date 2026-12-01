import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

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

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) {
      setProfile(null)
      return
    }

    let active = true
    supabase
      .from('profiles')
      .select('id, name, email, role')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        if (active) setProfile(data)
      })

    return () => {
      active = false
    }
  }, [session])

  const value = useMemo(() => {
    async function signUp({ name, email, password }) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { name: name.trim() } },
      })
      if (error) throw error
      if (data.session) return data
      const signedIn = await supabase.auth.signInWithPassword({ email, password })
      if (signedIn.error || !signedIn.data.session) {
        throw new Error('Sign-up needs email confirmation turned off in this Supabase project. Turn off Confirm email, then try again.')
      }
      return signedIn.data
    }

    async function signIn({ email, password }) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      return data
    }

    async function signOut() {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    }

    return {
      session,
      profile,
      loading,
      configured: Boolean(supabase),
      signUp,
      signIn,
      signOut,
    }
  }, [session, profile, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
