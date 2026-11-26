import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'signatures.customer.favourites';

/** Favourite ids for the restaurant card. */
export const RESTAURANT_FAVOURITE_ID = 'restaurant:signatures';

type FavouritesContextValue = {
  favourites: string[];
  isFavourite: (id: string) => boolean;
  toggleFavourite: (id: string) => void;
};

const FavouritesContext =
  createContext<FavouritesContextValue | undefined>(undefined);

/** Favourite dishes, kept on this phone (works for guests too). */
export function FavouritesProvider({ children }: { children: ReactNode }) {
  const [favourites, setFavourites] = useState<string[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!stored) return;
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setFavourites(parsed.filter((id) => typeof id === 'string'));
        }
      })
      .catch((error) => console.warn('Could not load favourites:', error));
  }, []);

  const toggleFavourite = (id: string) => {
    setFavourites((current) => {
      const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(
        (error) => console.warn('Could not save favourites:', error),
      );
      return next;
    });
  };

  return (
    <FavouritesContext.Provider
      value={{
        favourites,
        isFavourite: (id) => favourites.includes(id),
        toggleFavourite,
      }}
    >
      {children}
    </FavouritesContext.Provider>
  );
}

export function useFavourites() {
  const context = useContext(FavouritesContext);
  if (!context) {
    throw new Error('useFavourites must be used inside FavouritesProvider');
  }
  return context;
}
