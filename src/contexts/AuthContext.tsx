import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserProfile, UserRole } from '../types/document';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  getIdToken: () => Promise<string>;
  updateProfilePrefs: (
    patch: Partial<Pick<UserProfile, 'displayName' | 'department' | 'position' | 'preferredLanguage' | 'themeMode' | 'accentColor'>>
  ) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const { setLanguage, setThemeMode, setAccentColor } = useTheme();

  const resolveServerSessionRole = async (firebaseUser: User): Promise<UserRole | null> => {
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/auth/session', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { role?: UserRole };
      return data.role || null;
    } catch {
      return null;
    }
  };

  const ensureUserProfile = async (firebaseUser: User): Promise<UserProfile> => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const dirRef = doc(db, 'userDirectory', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const existing = snap.data() as UserProfile;
        setLanguage(existing.preferredLanguage || 'lo');
        setThemeMode(existing.themeMode || 'light');
        if (existing.accentColor) setAccentColor(existing.accentColor);
        const serverRole = await resolveServerSessionRole(firebaseUser);
        if (serverRole && serverRole !== existing.role) {
          return { ...existing, role: serverRole };
        }
        return existing;
      }

      const displayName = (
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'LHSE Officer'
      ).slice(0, 120);
      const department = 'ພະແນກການລົງທຶນ ແລະ ໂຄງການພະລັງງານ';
      const position = 'Document Officer';
      const photoUrl = firebaseUser.photoURL || '/src/assets/images/avatar_officer_1796628508784.jpg';

      // Always register new client profiles with least-privilege 'staff' role;
      // server BOOTSTRAP_ADMIN_EMAILS or existing admins/{uid} governs admin elevation.
      const newProfile: Record<string, unknown> = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || `${firebaseUser.uid}@lhse.la`,
        displayName,
        role: 'staff',
        department,
        position,
        preferredLanguage: 'lo',
        themeMode: 'light',
        accentColor: '#087C60',
        photoUrl: photoUrl.slice(0, 500),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, newProfile);
      await setDoc(dirRef, {
        uid: firebaseUser.uid,
        displayName,
        role: 'staff',
        department,
        position,
        active: true,
        updatedAt: serverTimestamp(),
      });

      const resolvedRole = (await resolveServerSessionRole(firebaseUser)) || 'staff';

      return {
        uid: firebaseUser.uid,
        email: String(newProfile.email),
        displayName,
        role: resolvedRole,
        department,
        position,
        preferredLanguage: 'lo',
        themeMode: 'light',
        accentColor: '#087C60',
        photoUrl: String(newProfile.photoUrl),
        active: true,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const loaded = await ensureUserProfile(firebaseUser);
          setProfile(loaded);
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
          setProfile(null);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setProfile(null);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) throw new Error('Not authenticated');
    return auth.currentUser.getIdToken();
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    const loaded = await ensureUserProfile(auth.currentUser);
    setProfile(loaded);
  };

  const updateProfilePrefs = async (
    patch: Partial<Pick<UserProfile, 'displayName' | 'department' | 'position' | 'preferredLanguage' | 'themeMode' | 'accentColor'>>
  ) => {
    if (!user || !profile) return;
    const userPath = `users/${user.uid}`;
    try {
      const sanitizedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.displayName !== undefined) sanitizedPatch.displayName = patch.displayName.slice(0, 120);
      if (patch.department !== undefined) sanitizedPatch.department = patch.department.slice(0, 120);
      if (patch.position !== undefined) sanitizedPatch.position = patch.position.slice(0, 120);
      if (patch.preferredLanguage !== undefined) sanitizedPatch.preferredLanguage = patch.preferredLanguage;
      if (patch.themeMode !== undefined) sanitizedPatch.themeMode = patch.themeMode;
      if (patch.accentColor !== undefined) sanitizedPatch.accentColor = patch.accentColor.slice(0, 20);

      await updateDoc(doc(db, 'users', user.uid), sanitizedPatch);

      if (patch.displayName !== undefined || patch.department !== undefined || patch.position !== undefined) {
        const dirPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.displayName !== undefined) dirPatch.displayName = patch.displayName.slice(0, 120);
        if (patch.department !== undefined) dirPatch.department = patch.department.slice(0, 120);
        if (patch.position !== undefined) dirPatch.position = patch.position.slice(0, 120);
        await updateDoc(doc(db, 'userDirectory', user.uid), dirPatch);
      }

      setProfile({ ...profile, ...patch });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      signingIn,
      signInWithGoogle,
      signOut,
      getIdToken,
      updateProfilePrefs,
      refreshProfile,
    }),
    [user, profile, authReady, signingIn]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
