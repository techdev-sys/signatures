import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DeliveryProvider } from './src/context/DeliveryContext';
import { DriverAuthProvider, useDriverAuth } from './src/context/DriverAuthContext';
import { DriverLoginScreen } from './src/features/auth/screens/DriverLoginScreen';
import { AppNavigator } from './src/navigation/AppNavigator';

function DriverAppContent() {
  const { account, loading } = useDriverAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#FF5A1F" />
      </View>
    );
  }

  if (!account) {
    return <DriverLoginScreen />;
  }

  return (
    <DeliveryProvider>
      <StatusBar style="dark" />
      <AppNavigator />
    </DeliveryProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <DriverAuthProvider>
        <DriverAppContent />
      </DriverAuthProvider>
    </SafeAreaProvider>
  );
}
