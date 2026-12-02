import { createContext, useContext, useState, useCallback } from 'react';
import { apiFetch } from '../api';

const AuthContext = createContext(null);

function readStored() {
  try {
    return {
      token: localStorage.getItem('token') || null,
      user: JSON.parse(localStorage.getItem('user') || 'null'),
    };
  } catch {
    return { token: null, user: null };
  }
}

export function AuthProvider({ children }) {
  const [{ token, user }, setAuth] = useState(readStored);

  const persist = (next) => {
    if (next.token) localStorage.setItem('token', next.token);
    else localStorage.removeItem('token');
    if (next.user) localStorage.setItem('user', JSON.stringify(next.user));
    else localStorage.removeItem('user');
    setAuth(next);
  };

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/auth/login', { method: 'POST', body: { email, password } });
    persist({ token: data.token, user: data.user });
  }, []);

  const register = useCallback(async (email, password) => {
    const data = await apiFetch('/auth/register', { method: 'POST', body: { email, password } });
    persist({ token: data.token, user: data.user });
  }, []);

  const logout = useCallback(() => persist({ token: null, user: null }), []);

  return (
    <AuthContext.Provider value={{ token, user, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
