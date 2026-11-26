import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useDriverAuth } from '../../../context/DriverAuthContext';

export function DriverLoginScreen() {
  const { signIn } = useDriverAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.card}>
        <Text style={styles.brand}>SIGNATURES DRIVER</Text>
        <Text style={styles.title}>Driver sign in</Text>
        <Text style={styles.description}>Use the account assigned to your driver profile.</Text>
        <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" keyboardType="email-address" />
        <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry />
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={styles.button} onPress={submit} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#FFF" /> : <Text style={styles.buttonText}>Sign in securely</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#F7F7F8' },
  card: { padding: 24, borderRadius: 24, backgroundColor: '#FFF' },
  brand: { color: '#FF5A1F', fontSize: 12, fontWeight: '900', letterSpacing: 1.4 },
  title: { marginTop: 8, color: '#0B0B0F', fontSize: 30, fontWeight: '900' },
  description: { marginTop: 8, marginBottom: 22, color: '#6E6E73', lineHeight: 20 },
  input: { height: 52, marginBottom: 12, paddingHorizontal: 15, borderWidth: 1, borderColor: '#E0E0E4', borderRadius: 14 },
  error: { marginBottom: 12, color: '#D92D20' },
  button: { height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: '#0B0B0F' },
  buttonText: { color: '#FFF', fontWeight: '900' },
});
