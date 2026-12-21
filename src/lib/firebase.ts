import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfigFile from '../../firebase-applet-config.json';

interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
  oAuthClientId?: string;
  firestoreDatabaseId?: string;
}

const fileCfg = firebaseConfigFile as FirebaseAppletConfig;
const env = (typeof import.meta !== 'undefined' && import.meta.env) || ({} as ImportMetaEnv);

const resolvedFirebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || fileCfg.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || fileCfg.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || fileCfg.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || fileCfg.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || fileCfg.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || fileCfg.appId,
  measurementId: fileCfg.measurementId || undefined,
};

export const isUsingEnvFirebaseConfig = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

// Use explicit provisioned Firestore database ID fallback if omitted after OAuth sync
export const firestoreDatabaseId =
  env.VITE_FIREBASE_DATABASE_ID ||
  fileCfg.firestoreDatabaseId ||
  'ai-studio-bb6a36f6-b18d-4d52-99ea-d44a06ecf3aa';

const app = getApps().length ? getApp() : initializeApp(resolvedFirebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firestoreDatabaseId);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/chat.spaces.readonly',
  'https://www.googleapis.com/auth/chat.messages.readonly',
  'https://www.googleapis.com/auth/chat.messages.create',
  'https://www.googleapis.com/auth/contacts.readonly',
];

const provider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

const driveBackupProvider = new GoogleAuthProvider();
driveBackupProvider.addScope('https://www.googleapis.com/auth/drive.file');
driveBackupProvider.addScope('https://www.googleapis.com/auth/drive.readonly');
driveBackupProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory caching for Google Workspace OAuth access token (never localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const initFirebaseAuth = (
  onAuthReady: (user: User | null, accessToken: string | null) => void,
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (!isSigningIn) {
        onAuthReady(user, cachedAccessToken);
      }
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthReady(null, null);
    }
  });
};

export const signInWithGoogleWorkspace = async (): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

/**
 * Requests a fresh Google Drive OAuth access token strictly in-memory for database
 * backup/restore without disrupting an active local/demo admin session.
 */
export const connectGoogleDriveForBackup = async (): Promise<{
  accessToken: string;
  email: string;
}> => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, driveBackupProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken ?? null;
    if (!token) {
      throw new Error(
        'Token akses Google Drive tidak diterima. Pastikan pop-up diizinkan dan domain Netlify sudah terdaftar di Firebase Authorized Domains.',
      );
    }
    cachedAccessToken = token;
    return { accessToken: token, email: result.user.email || 'Akun Google' };
  } finally {
    isSigningIn = false;
  }
};

export const signOutApp = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
