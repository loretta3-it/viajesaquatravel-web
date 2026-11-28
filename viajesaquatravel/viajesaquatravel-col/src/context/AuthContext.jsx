import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { auth } from '../config/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const evaluateClaims = useCallback(async (user, forceRefresh = false) => {
    if (!user) {
      setIsAdmin(false);
      return false;
    }
    try {
      const tokenResult = await user.getIdTokenResult(forceRefresh);
      const hasAdminClaim = tokenResult.claims?.admin === true;
      setIsAdmin(hasAdminClaim);
      return hasAdminClaim;
    } catch {
      setIsAdmin(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setLoading(true);
      setCurrentUser(user);
      await evaluateClaims(user, false);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [evaluateClaims]);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      setCurrentUser(credential.user);
      const hasAdminClaim = await evaluateClaims(credential.user, true);
      return { user: credential.user, isAdmin: hasAdminClaim };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await signOut(auth);
      setCurrentUser(null);
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  };

  const refreshClaims = async () => {
    if (!auth.currentUser) return false;
    return evaluateClaims(auth.currentUser, true);
  };

  const value = {
    currentUser,
    isAdmin,
    loading,
    login,
    logout,
    refreshClaims,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }
  return context;
}