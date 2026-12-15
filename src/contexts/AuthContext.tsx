import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import {
  deductUserCredits,
  ensureUserProfile,
  getPlatformConfig,
} from '../lib/firestoreService.ts';
import { DEFAULT_PLATFORM_CONFIG } from '../data/platformConfig.ts';
import type { PlatformConfig, UserProfileDoc } from '../types/canonical.ts';

interface AuthContextValue {
  user: User | null;
  profile: UserProfileDoc | null;
  authReady: boolean;
  isAdmin: boolean;
  platformConfig: PlatformConfig;
  refreshProfile: () => Promise<void>;
  refreshPlatformConfig: () => Promise<void>;
  spendCredits: (cost: number, operation: string, reason: string) => Promise<boolean>;
  signInGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  authReady: false,
  isAdmin: false,
  platformConfig: DEFAULT_PLATFORM_CONFIG,
  refreshProfile: async () => {},
  refreshPlatformConfig: async () => {},
  spendCredits: async () => false,
  signInGoogle: async () => {},
  signOutUser: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);

  const refreshPlatformConfig = useCallback(async () => {
    const cfg = await getPlatformConfig();
    setPlatformConfig(cfg);
  }, []);

  const loadProfile = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      return;
    }
    try {
      const p = await ensureUserProfile(
        firebaseUser.uid,
        firebaseUser.email || '',
        firebaseUser.displayName || '',
      );
      setProfile(p);
    } catch (error) {
      console.error('Failed to load user profile:', error);
    }
  }, []);

  useEffect(() => {
    void refreshPlatformConfig();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      await loadProfile(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, [loadProfile, refreshPlatformConfig]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(auth.currentUser);
  }, [loadProfile]);

  const spendCredits = useCallback(
    async (cost: number, operation: string, reason: string): Promise<boolean> => {
      if (!user || !profile) return false;
      if (profile.credits < cost) return false;
      const nextBalance = await deductUserCredits(user.uid, profile.credits, cost, operation, reason);
      setProfile((prev) => (prev ? { ...prev, credits: nextBalance } : prev));
      return true;
    },
    [user, profile],
  );

  const signInGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signOutUser = useCallback(async () => {
    await logOut();
    setProfile(null);
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === 'vivek64250@gmail.com' ||
        profile?.role === 'admin' ||
        profile?.role === 'super_admin'),
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        platformConfig,
        refreshProfile,
        refreshPlatformConfig,
        spendCredits,
        signInGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
