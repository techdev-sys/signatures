import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  getAvailableMenu,
  type AvailableMenuItem,
} from '../services/menuApi';

type MenuContextValue = {
  items: AvailableMenuItem[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

const MenuContext = createContext<MenuContextValue | undefined>(undefined);

const REFRESH_MS = 30_000;

/** One live copy of the public menu shared by Home, Search and Restaurant. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<AvailableMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoaded = useRef(false);

  const load = useCallback(async (silent: boolean) => {
    try {
      if (!silent) setLoading(true);
      const menu = await getAvailableMenu();
      setItems(menu);
      setError(null);
      hasLoaded.current = true;
    } catch (loadError) {
      // Keep showing the last good menu during a background refresh.
      if (!silent || !hasLoaded.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Could not load the menu.',
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    const timer = setInterval(() => void load(true), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const reload = useCallback(() => load(false), [load]);

  return (
    <MenuContext.Provider value={{ items, loading, error, reload }}>
      {children}
    </MenuContext.Provider>
  );
}

export function useMenu() {
  const context = useContext(MenuContext);
  if (!context) {
    throw new Error('useMenu must be used inside MenuProvider');
  }
  return context;
}
