import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import {
  restoreDriverSession,
  signInDriver,
  signOutDriver,
  type AuthenticatedDriver,
} from '../services/driverAuthApi';

type DriverAuthValue = {
  account: AuthenticatedDriver | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const DriverAuthContext = createContext<DriverAuthValue | undefined>(undefined);

export function DriverAuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AuthenticatedDriver | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void restoreDriverSession()
      .then((value) => {
        if (!cancelled) setAccount(value);
      })
      .catch((error) => console.error('Failed to restore driver session:', error))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DriverAuthContext.Provider
      value={{
        account,
        loading,
        signIn: async (email, password) => setAccount(await signInDriver(email, password)),
        signOut: async () => {
          await signOutDriver();
          setAccount(null);
        },
      }}
    >
      {children}
    </DriverAuthContext.Provider>
  );
}

export function useDriverAuth() {
  const context = useContext(DriverAuthContext);
  if (!context) throw new Error('useDriverAuth must be used inside DriverAuthProvider');
  return context;
}
