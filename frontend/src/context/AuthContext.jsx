import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api/index.js';
import { setAuthToken, setUnauthorizedHandler } from '../api/client.js';

const STORAGE_KEY = 'eventful.session';
const AuthContext = createContext(null);

function loadSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    const saved = loadSession();
    setAuthToken(saved?.token ?? null);
    return saved;
  });
  // While a saved token is being re-checked with the server, the app shows a loading screen.
  const [checking, setChecking] = useState(Boolean(session));

  const persist = useCallback((next) => {
    setSession(next);
    setAuthToken(next?.token ?? null);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // storage can be unavailable (private mode); the session then lasts until the tab closes
    }
  }, []);

  const logout = useCallback(() => persist(null), [persist]);

  // An expired or revoked token anywhere in the app logs the user out.
  useEffect(() => {
    setUnauthorizedHandler(() => persist(null));
  }, [persist]);

  // On startup, confirm the saved token still works and refresh the user details.
  useEffect(() => {
    if (!session) {
      setChecking(false);
      return undefined;
    }
    let cancelled = false;
    authApi
      .me()
      .then(({ user }) => {
        if (!cancelled) persist({ token: session.token, user });
      })
      .catch((error) => {
        if (!cancelled && error.status === 401) persist(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
    // Runs once on startup on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email, password, { admin = false } = {}) => {
      const data = await (admin ? authApi.adminLogin(email, password) : authApi.login(email, password));
      persist({ token: data.token, user: data.user });
      return data.user;
    },
    [persist],
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      await authApi.register({ name, email, password });
      return login(email, password);
    },
    [login],
  );

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: Boolean(session),
      isAdmin: session?.user?.role === 'admin',
      checking,
      login,
      register,
      logout,
    }),
    [session, checking, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}