import { Capacitor } from '@capacitor/core'
import { getAuth } from 'firebase/auth'
import { FirebaseAuthentication } from '@capacitor-firebase/authentication'

export type AppUser = {
  uid: string
  email: string | null
  displayName: string | null
  emailVerified: boolean
  isAnonymous: boolean
}

const mapUser = (user: any): AppUser | null => {
  if (!user?.uid) return null
  return {
    uid: user.uid,
    email: user.email ?? null,
    displayName: user.displayName ?? null,
    emailVerified: !!user.emailVerified,
    isAnonymous: !!user.isAnonymous
  }
}

export const authService = {
  async setLanguageToPortuguese(): Promise<void> {
    try {
      await FirebaseAuthentication.setLanguageCode({ languageCode: 'pt-BR' })
    } catch (error) {
      console.warn(
        'N\u00e3o foi poss\u00edvel definir idioma pt-BR para e-mails de auth',
        error
      )
    }
  },

  async getCurrentUser(): Promise<AppUser | null> {
    if (!Capacitor.isNativePlatform()) await getAuth().authStateReady()
    const { user } = await FirebaseAuthentication.getCurrentUser()
    return mapUser(user)
  },

  onAuthStateChange(cb: (user: AppUser | null) => void): () => void {
    let cancelled = false

    const listenerPromise = FirebaseAuthentication.addListener(
      'authStateChange',
      (event) => {
        if (cancelled) return
        const mapped = mapUser(event.user)
        cb(mapped)
      }
    )

    return async () => {
      cancelled = true
      try {
        const handle = await listenerPromise
        await handle.remove()
      } catch (error) {
        console.error('Falha ao remover listener de auth', error)
      }
    }
  },

  async signUp(email: string, password: string): Promise<AppUser> {
    const { user } = await FirebaseAuthentication.createUserWithEmailAndPassword(
      { email, password }
    )
    await FirebaseAuthentication.sendEmailVerification()
    const mapped = mapUser(user)
    if (!mapped) throw new Error('Falha ao criar usuario')
    return mapped
  },

  async signIn(email: string, password: string): Promise<AppUser> {
    const { user } = await FirebaseAuthentication.signInWithEmailAndPassword({
      email,
      password
    })
    const mapped = mapUser(user)
    if (!mapped) throw new Error('Credenciais invalidas')
    return mapped
  },

  async signOut(): Promise<void> {
    await FirebaseAuthentication.signOut()
  },

  async signInAnonymously(): Promise<AppUser> {
    const { user } = await FirebaseAuthentication.signInAnonymously()
    if (user && !user.displayName) {
      try {
        await FirebaseAuthentication.updateProfile({ displayName: 'Teste' })
      } catch (error) {
        console.warn(
          'N\u00e3o foi poss\u00edvel definir displayName para an\u00f4nimo',
          error
        )
      }
    }
    const mapped = mapUser(user)
    if (!mapped) throw new Error('Falha ao entrar como convidado')
    return mapped
  },

  async sendPasswordReset(email: string): Promise<void> {
    await FirebaseAuthentication.sendPasswordResetEmail({ email })
  },

  async sendEmailVerification(): Promise<void> {
    await FirebaseAuthentication.sendEmailVerification()
  },

  async reloadUser(): Promise<AppUser | null> {
    await FirebaseAuthentication.reload()
    const current = await authService.getCurrentUser()
    return current
  },

  async reauthWithPassword(email: string, password: string): Promise<void> {
    await FirebaseAuthentication.signInWithEmailAndPassword({ email, password })
  },

  async updateEmail(newEmail: string): Promise<void> {
    await FirebaseAuthentication.updateEmail({ newEmail })
  },

  async updatePassword(newPassword: string): Promise<void> {
    await FirebaseAuthentication.updatePassword({ newPassword })
  },

  async deleteUser(): Promise<void> {
    await FirebaseAuthentication.deleteUser()
  }
}
