import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';

import { Pressable } from '../../../components/ui/Pressable';
import type { RootStackParamList } from '../../../navigation/AppNavigator';
import { colors, radius } from '../../../theme/theme';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** Shown to guests on screens that need an account (orders, profile). */
export function SignInPrompt({
  icon,
  title,
  description,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}) {
  const navigation = useNavigation<Navigation>();

  return (
    <View style={styles.container}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>

      <Pressable
        style={styles.primaryButton}
        onPress={() => navigation.navigate('Auth', { mode: 'sign-in' })}
      >
        <Text style={styles.primaryText}>Log in</Text>
      </Pressable>

      <Pressable
        style={styles.secondaryButton}
        onPress={() => navigation.navigate('Auth', { mode: 'sign-up' })}
      >
        <Text style={styles.secondaryText}>Create an account</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: 12,
  },
  icon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 18,
    fontSize: 19,
    fontWeight: '900',
    color: colors.text,
    textAlign: 'center',
  },
  description: {
    marginTop: 8,
    maxWidth: 300,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  primaryButton: {
    marginTop: 24,
    height: 52,
    alignSelf: 'stretch',
    borderRadius: radius.xl,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  secondaryButton: {
    marginTop: 10,
    height: 52,
    alignSelf: 'stretch',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
  },
});
