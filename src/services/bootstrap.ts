import { firestoreService } from './firestore'
import { getDeviceId } from './device'
import type { PriceSettings } from '@/types'

const PROFILE_PATH = (uid: string) => `users/${uid}/meta/profile`
const PRICE_SETTINGS_PATH = (uid: string) => `users/${uid}/settings/price`

const DEFAULT_PRICE_SETTINGS: PriceSettings = {
  standard: 0,
  custom: 0
}

type EnsureOpts = {
  isAnonymous?: boolean
  displayName?: string | null
}

export async function ensureUserInitialized(
  uid: string,
  opts: EnsureOpts = {}
): Promise<void> {
  try {
    const now = Date.now()
    const deviceId = getDeviceId()

    const profileRef = PROFILE_PATH(uid)
    const priceRef = PRICE_SETTINGS_PATH(uid)
    const [existingProfile, existingPrice] = await Promise.all([
      firestoreService.getDoc<any>(profileRef),
      firestoreService.getDoc<PriceSettings>(priceRef)
    ])
    if (!existingProfile) {
      await firestoreService.setDoc(profileRef, {
        schemaVersion: 2,
        createdAt: now,
        updatedAt: now,
        updatedBy: uid,
        deviceId,
        lastLoginAt: now,
        displayName: opts.displayName ?? (opts.isAnonymous ? 'Teste' : null),
        role: 'user',
        isAnonymous: !!opts.isAnonymous
      })
    } else {
      void firestoreService.updateDoc(profileRef, {
        lastLoginAt: now,
        updatedAt: now,
        updatedBy: uid,
        deviceId,
        ...(opts.isAnonymous
          ? {
              isAnonymous: true,
              displayName:
                existingProfile.displayName ?? opts.displayName ?? 'Teste',
              role: existingProfile.role ?? 'user'
            }
          : {})
      }).catch(error => console.warn('Falha ao registrar último acesso', error))
    }

    if (!existingPrice) {
      await firestoreService.setDoc(priceRef, DEFAULT_PRICE_SETTINGS)
    }
  } catch (error) {
    console.error('Erro ao inicializar conta do usuario', error)
    throw error
  }
}
