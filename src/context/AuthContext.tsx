import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db, googleProvider } from '../firebase';
import {
  PlatformSettings,
  UserAccount,
  UserPrivateInfo,
} from '../types/mediaBooster';
import {
  ensureAdminCatalogSeeded,
  ensureUserProvisioned,
  fetchPlatformSettings,
} from '../services/firestoreService';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserAccount | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  settings: PlatformSettings | null;
  authError: string | null;
  signInWithGoogle: (countryCode?: string, referralCode?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingOnboardingRef = useRef<{
    countryCode: string;
    referralCode?: string;
  }>({ countryCode: 'ZM' });

  const loadUserState = useCallback(
    async (user: User, countryCode = 'ZM', referralCode?: string) => {
      try {
        const [{ profile: prof, privateInfo: priv }, adminSnap, platSettings] =
          await Promise.all([
            ensureUserProvisioned(user, countryCode, referralCode),
            getDoc(doc(db, 'admins', user.uid)).catch(() => null),
            fetchPlatformSettings().catch(() => null),
          ]);

        const normalizedEmail = (user.email || '').trim().toLowerCase();
        const adminFlag =
          (normalizedEmail === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified) ||
          Boolean(adminSnap && adminSnap.exists()) ||
          prof.role === 'admin';

        setProfile(prof);
        setPrivateInfo(priv);
        setIsAdmin(adminFlag);
        setSettings(platSettings);
        setAuthError(null);

        if (adminFlag) {
          try {
            await ensureAdminCatalogSeeded();
            const refreshedSettings = await fetchPlatformSettings();
            if (refreshedSettings) setSettings(refreshedSettings);
          } catch {
            // Non-blocking if catalog seed is temporarily unavailable
          }
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load account profile.');
      }
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const { countryCode, referralCode } = pendingOnboardingRef.current;
        await loadUserState(user, countryCode, referralCode);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        try {
          const platSettings = await fetchPlatformSettings();
          setSettings(platSettings);
        } catch {
          // ignore if unseeded
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserState]);

  const signInWithGoogle = async (countryCode = 'ZM', referralCode?: string) => {
    setAuthError(null);
    pendingOnboardingRef.current = { countryCode, referralCode };
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setPrivateInfo(null);
    setIsAdmin(false);
    setAuthError(null);
  };

  const refreshProfile = async () => {
    if (firebaseUser) {
      await loadUserState(firebaseUser);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        privateInfo,
        isAdmin,
        settings,
        authError,
        signInWithGoogle,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
