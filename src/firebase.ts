import { Capacitor } from '@capacitor/core'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { initializeApp, getApps } from 'firebase/app'

const firebaseConfig = {
  apiKey: 'AIzaSyDSZnBxLfy3SLDvu3mKZZRaTyWsnQbvQqE',
  authDomain: 'new-nottai.firebaseapp.com',
  projectId: 'new-nottai',
  storageBucket: 'new-nottai.firebasestorage.app',
  messagingSenderId: '1018973546184',
  appId: '1:1018973546184:web:cc85716ed0cd41f114a7fd'
}

export function initFirebase() {
  if (!getApps().length) {
    const app = initializeApp(firebaseConfig)
    // Android already persists the native Firestore cache.
    if (!Capacitor.isNativePlatform() && typeof indexedDB !== 'undefined') {
      initializeFirestore(app, {
        localCache: persistentLocalCache({tabManager:persistentMultipleTabManager()})
      })
    }
  }
}
