import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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

  // Contador de evaluaciones: SOLO la más reciente puede escribir estado.
  // Evita la condición de carrera en la que onAuthStateChanged (token en caché)
  // terminaba DESPUÉS del login (token refrescado) y pisaba isAdmin con `false`.
  const evaluationRef = useRef(0);

  const evaluateClaims = useCallback(async (user, { forceRefresh = false } = {}) => {
    const evaluationId = ++evaluationRef.current;
    const commit = (adminValue) => {
      if (evaluationId !== evaluationRef.current) return; // resultado obsoleto: se descarta
      setIsAdmin(adminValue);
      setLoading(false);
    };

    if (!user) {
      commit(false);
      return false;
    }

    try {
      let tokenResult = await user.getIdTokenResult(forceRefresh);
      let hasAdminClaim = tokenResult.claims?.admin === true;

      // Un token en caché puede ser anterior a la asignación del claim (hasta 1 h de vida).
      // Antes de negar acceso, se confirma una vez contra el servidor.
      if (!hasAdminClaim && !forceRefresh) {
        tokenResult = await user.getIdTokenResult(true);
        hasAdminClaim = tokenResult.claims?.admin === true;
      }

      commit(hasAdminClaim);
      return hasAdminClaim;
    } catch (error) {
      console.error('[Auth] No se pudieron evaluar los claims:', error);
      commit(false);
      return false;
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user) setLoading(true);
      evaluateClaims(user);
    });

    return () => unsubscribe();
  }, [evaluateClaims]);

  // No toca `loading` global: la UI del login usa su propio estado `submitting`,
  // así ProtectedRoute no parpadea ni desmonta rutas durante el inicio de sesión.
  const login = useCallback(
    async (email, password) => {
      const credential = await signInWithEmailAndPassword(auth, email, password);
      setCurrentUser(credential.user);
      const hasAdminClaim = await evaluateClaims(credential.user, { forceRefresh: true });
      return { user: credential.user, isAdmin: hasAdminClaim };
    },
    [evaluateClaims]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setCurrentUser(null);
    await evaluateClaims(null);
  }, [evaluateClaims]);

  const refreshClaims = useCallback(async () => {
    if (!auth.currentUser) return false;
    setLoading(true);
    return evaluateClaims(auth.currentUser, { forceRefresh: true });
  }, [evaluateClaims]);

  const value = useMemo(
    () => ({ currentUser, isAdmin, loading, login, logout, refreshClaims }),
    [currentUser, isAdmin, loading, login, logout, refreshClaims]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }
  return context;
}
