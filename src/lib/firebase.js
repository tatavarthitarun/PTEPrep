import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { firebaseConfig } from './firebase-config.js';

export const RECAPTCHA_SITE_KEY = '6Lefa0EuAAAAAHfLHgtvYu5xXh4YSay9JUkkhmxl';

export const app = initializeApp(firebaseConfig);
// App Check guards AI Logic (enforced). In dev, Firebase prints a debug token to the console:
// register it once under App Check → Apps → Manage debug tokens.
if (import.meta.env.DEV) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
export const appCheck = initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
  isTokenAutoRefreshEnabled: true,
});
export const auth = getAuth(app);
export const db = getFirestore(app);

const provider = new GoogleAuthProvider();
const REDIRECT_CODES = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'];

/** Popup first; fall back to redirect when the browser blocks popups (common in installed PWAs). */
export async function signIn() {
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (REDIRECT_CODES.includes(e.code)) return signInWithRedirect(auth, provider);
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return;
    throw e;
  }
}

export const finishRedirect = () => getRedirectResult(auth).catch(() => null);
export const onUser = (fn) => onAuthStateChanged(auth, fn);
export const logOut = () => signOut(auth);
