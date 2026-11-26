import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  NavigationContainer,
  type NavigatorScreenParams,
} from '@react-navigation/native';

import type { MenuCategory } from '../features/menu/menuHelpers';
import { AuthScreen } from '../features/auth/screens/AuthScreen';
import { HomeScreen } from '../features/home/screens/HomeScreen';
import { SearchScreen } from '../features/search/screens/SearchScreen';
import { OrdersScreen } from '../features/orders/screens/OrdersScreen';
import { ProfileScreen } from '../features/profile/screens/ProfileScreen';

import { RestaurantScreen } from '../features/restaurant/screens/RestaurantScreen';
import { FoodDetailsScreen } from '../features/food/screens/FoodDetailsScreen';
import { CartScreen } from '../features/cart/screens/CartScreen';
import { CheckoutScreen } from '../features/checkout/screens/CheckoutScreen';

import { AddressScreen } from '../features/address/screens/AddressScreen';
import { PaymentScreen } from '../features/payment/screens/PaymentScreen';
import { OrderConfirmationScreen } from '../features/order-confirmation/screens/OrderConfirmationScreen';
import { OrderTrackingScreen } from '../features/order-tracking/screens/OrderTrackingScreen';

import { colors } from '../theme/theme';

export type MainTabParamList = {
  Home: undefined;
  /** Optional starting filters (e.g. from the Home search box or categories). */
  Search:
    | {
        query?: string;
        category?: MenuCategory;
        favouritesOnly?: boolean;
        /** Changes on every navigation so repeated taps re-apply filters. */
        requestId?: number;
      }
    | undefined;
  Orders: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  /** Login / sign-up modal; `next` is where to continue after signing in. */
  Auth:
    | {
        mode?: 'sign-in' | 'sign-up';
        next?: 'Checkout';
      }
    | undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Restaurant: { category?: MenuCategory } | undefined;
  FoodDetails: {
    id: string;
    name: string;
    price: string;
    image: string;
    description: string;
  };
  Cart: undefined;
  Checkout: undefined;
  Address: undefined;
  Payment: undefined;
  OrderConfirmation: {
    orderId: string;
  };
  OrderTracking: {
    orderId: string;
  };
};

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,

        tabBarActiveTintColor: '#FFFFFF',
        tabBarInactiveTintColor: '#9B9BA1',

        tabBarStyle: {
          position: 'absolute',
          left: 18,
          right: 18,
          bottom: 14,
          height: 72,
          borderRadius: 26,
          backgroundColor: colors.black,
          borderTopWidth: 0,
          elevation: 8,
        },

        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          marginBottom: 8,
        },

        tabBarItemStyle: {
          paddingTop: 8,
        },

        tabBarIcon: ({ color, focused, size }) => {
          let iconName:
            | 'home'
            | 'home-outline'
            | 'search'
            | 'search-outline'
            | 'receipt'
            | 'receipt-outline'
            | 'person'
            | 'person-outline';

          if (route.name === 'Home') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Search') {
            iconName = focused ? 'search' : 'search-outline';
          } else if (route.name === 'Orders') {
            iconName = focused ? 'receipt' : 'receipt-outline';
          } else {
            iconName = focused ? 'person' : 'person-outline';
          }

          return (
            <Ionicons
              name={iconName}
              size={focused ? 22 : size}
              color={focused ? colors.primary : color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Search" component={SearchScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  // Guests can browse the menu and build a cart without an account. Sign-in is
  // only requested at checkout and on the Orders / Profile tabs (Auth modal).
  return (
    <NavigationContainer>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="Restaurant" component={RestaurantScreen} />
        <Stack.Screen name="FoodDetails" component={FoodDetailsScreen} />
        <Stack.Screen name="Cart" component={CartScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen
          name="OrderConfirmation"
          component={OrderConfirmationScreen}
        />
        <Stack.Screen
          name="OrderTracking"
          component={OrderTrackingScreen}
        />
        <Stack.Screen name="Address" component={AddressScreen} />
        <Stack.Screen name="Payment" component={PaymentScreen} />
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom',
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}






