// Firebase Cloud Messaging web push (docs: firebase.google.com/docs/cloud-messaging/js/client).
// Permission is asked ONLY from enablePush(), which the "Let Arjun message you" button calls.
// Messages are data-only; public/sw.js shows the notification (title/body/icon/click target).
import { getMessaging, getToken, deleteToken, isSupported } from 'firebase/messaging';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { app, auth, db } from './firebase.js';
import { DEFAULT_TZ } from './progress.js';

// TODO(console step): Firebase console > Project settings > Cloud Messaging > Web Push certificates >
// Generate key pair, then paste the PUBLIC key here. Until then the button says reminders are not set up.
export const VAPID_KEY = 'BGaOEUD1Pd1xC35eEcjUjPaglY0EAzQZ_TB5kp6ofoax9UKDwtgnNAYDX8BspWacYQKeMvIwbzABKJvq0COwD94';

/** 'unsupported' | 'unconfigured' | 'denied' | 'granted' | 'default' */
export async function pushStatus() {
  if (typeof Notification === 'undefined' || !('serviceWorker' in navigator) || !(await isSupported().catch(() => false))) return 'unsupported';
  if (!VAPID_KEY) return 'unconfigured';
  return Notification.permission; // granted | denied | default
}

async function saveToken() {
  const user = auth.currentUser;
  if (!user) return { ok: false, reason: 'signed-out' };
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  if (!reg) return { ok: false, reason: 'no-service-worker' };
  const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
  if (!token) return { ok: false, reason: 'no-token' };
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ;
  await setDoc(doc(db, 'users', user.uid, 'devices', token), { tz, updatedAt: Date.now() }, { merge: true });
  return { ok: true };
}

/** Call from a button tap. Resolves {ok} or {ok:false, reason}. */
export async function enablePush() {
  try {
    const status = await pushStatus();
    if (status !== 'default' && status !== 'granted') return { ok: false, reason: status };
    if (status === 'default' && (await Notification.requestPermission()) !== 'granted') return { ok: false, reason: 'denied' };
    return await saveToken();
  } catch (e) {
    console.warn('push setup failed', e);
    return { ok: false, reason: 'error' };
  }
}

/** On app start: if already allowed, keep the saved token and timezone fresh (tokens rotate). */
export async function refreshPushToken() {
  try { if ((await pushStatus()) === 'granted') await saveToken(); } catch (e) { console.warn('push refresh failed', e); }
}

/**
 * Call BEFORE signing out: removes this device's token doc (users/{uid}/devices/{token}) and the FCM token itself,
 * so the next person on this phone never gets this learner's reminders. Never throws.
 */
export async function unregisterPush() {
  try {
    if ((await pushStatus()) !== 'granted') return;
    const user = auth.currentUser;
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    if (!reg) return;
    const messaging = getMessaging(app);
    const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (token && user) await deleteDoc(doc(db, 'users', user.uid, 'devices', token));
    await deleteToken(messaging);
  } catch (e) { console.warn('push cleanup failed', e); }
}
