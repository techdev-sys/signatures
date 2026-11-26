import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import { CheckoutProvider } from './src/context/CheckoutContext';
import { FavouritesProvider } from './src/context/FavouritesContext';
import { MenuProvider } from './src/context/MenuContext';
import { OrderProvider } from './src/context/OrderContext';
import { AppNavigator } from './src/navigation/AppNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <OrderProvider>
          <MenuProvider>
            <FavouritesProvider>
              <CartProvider>
                <CheckoutProvider>
                  <StatusBar style="dark" />
                  <AppNavigator />
                </CheckoutProvider>
              </CartProvider>
            </FavouritesProvider>
          </MenuProvider>
        </OrderProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
