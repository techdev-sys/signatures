import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../navigation/AppNavigator';
import { ParamountPressable as Pressable } from '../../../components/ParamountPressable';
import { useCheckout } from '../../../context/CheckoutContext';
import { useCart } from '../../../context/CartContext';
import { getCurrentLocation } from '../../../services/locationService';
import { branchName, formatMinutes, getNearby, nearbyToVenue, type NearbyBranch, type NearbyResult } from '../../../services/venuesApi';
import { colors, fonts } from '../../../theme/theme';

/**
 * "Where can I get this, and how fast?" — finds the branches that have this
 * dish, nearest and quickest first, and lets the customer order from the
 * recommended one in one tap.
 */
export function NearestForDish({ dish, title }: { dish: string; title?: string }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { venue, setVenue, address } = useCheckout();
  const { items } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<NearbyResult | null>(null);

  if (process.env.EXPO_PUBLIC_UI_PREVIEW === '1') return null;

  const find = async () => {
    setLoading(true);
    setError('');
    try {
      // Use the pinned delivery address when there is one, otherwise GPS.
      const here = address?.latitude !== undefined && address?.longitude !== undefined
        ? { latitude: address.latitude, longitude: address.longitude }
        : await getCurrentLocation();
      setResult(await getNearby(here, dish));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not find nearby branches.');
    } finally {
      setLoading(false);
    }
  };

  const choose = (branch: NearbyBranch) => setVenue(nearbyToVenue(branch));

  const stocking = result?.branches.filter(branch =>
    branch.dishStatus === 'available' && branch.isOpen && branch.acceptingOrders && branch.code !== venue?.code) ?? [];
  const best = stocking.find(branch => branch.code === result?.recommendedCode) ?? null;
  const others = stocking.filter(branch => branch !== best).slice(0, 2);
  const switching = Boolean(venue && items.length);

  return <View style={styles.card}>
    <View style={styles.head}>
      <Ionicons name="navigate-circle-outline" size={22} color={colors.primary} />
      <Text style={styles.title}>{title ?? 'Where can I get this?'}</Text>
    </View>

    {!result && <>
      <Text style={styles.body}>We'll find the closest branch with this dish and how long it takes to reach you.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ busy: loading }} disabled={loading} style={styles.primary} onPress={() => void find()}>
        {loading ? <ActivityIndicator color={colors.onDark} /> : <>
          <Ionicons name="locate" size={17} color={colors.onDark} />
          <Text style={styles.primaryText}>Find the nearest branch</Text>
        </>}
      </Pressable>
    </>}

    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

    {result && !best && !others.length && <>
      <Text style={styles.body}>No open branch has this dish right now. Check back soon or see all branches.</Text>
      <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => navigation.navigate('Venue')}>
        <Text style={styles.secondaryText}>See all branches</Text>
      </Pressable>
    </>}

    {best && <View style={styles.best}>
      <View style={styles.badge}><Ionicons name="star" size={11} color={colors.onDark} /><Text style={styles.badgeText}>RECOMMENDED</Text></View>
      <Text style={styles.branch}>{branchName(best.name)}</Text>
      <Text style={styles.facts}>{describe(best, result!.recommendedFor)}</Text>
      {switching && <Text style={styles.warning}>Switching branch empties your cart.</Text>}
      <Pressable accessibilityRole="button" style={styles.primary} onPress={() => choose(best)}>
        <Text style={styles.primaryText}>Order from {branchName(best.name)}</Text>
        <Ionicons name="arrow-forward" size={17} color={colors.onDark} />
      </Pressable>
    </View>}

    {others.length > 0 && <View style={{ gap: 8 }}>
      <Text style={styles.label}>{best ? 'ALSO NEARBY' : 'AVAILABLE AT'}</Text>
      {others.map(branch => <Pressable key={branch.code} accessibilityRole="button" accessibilityLabel={`Order from ${branchName(branch.name)}`} style={styles.other} onPress={() => choose(branch)}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.otherName}>{branchName(branch.name)}</Text>
          <Text style={styles.otherFacts}>{describe(branch, branch.delivers ? 'delivery' : 'pickup')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>)}
    </View>}

    {result && <Text style={styles.note}>Times are estimates based on distance and how busy each kitchen is.</Text>}
  </View>;
}

function describe(branch: NearbyBranch, mode: 'delivery' | 'pickup' | null) {
  const distance = branch.distanceKm !== null ? `${branch.distanceKm < 10 ? branch.distanceKm.toFixed(1) : Math.round(branch.distanceKm)} km away` : '';
  const time = mode === 'delivery' && branch.deliveryMinutes !== null
    ? `about ${formatMinutes(branch.deliveryMinutes)} to your door`
    : `ready to collect in about ${formatMinutes(branch.pickupMinutes)}`;
  return [distance, time].filter(Boolean).join(' · ');
}

const styles = StyleSheet.create({
  card: { marginTop: 22, padding: 16, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.heading, fontSize: 21, color: colors.text },
  body: { fontFamily: fonts.body, fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  primary: { minHeight: 50, borderRadius: 25, paddingHorizontal: 18, backgroundColor: colors.cta, borderWidth: 1, borderColor: colors.ctaBorder, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontFamily: fonts.bold, fontSize: 14, color: colors.onDark },
  secondary: { alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  secondaryText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
  error: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 18, color: colors.error },
  best: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.primary },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.primary },
  badgeText: { fontFamily: fonts.semibold, fontSize: 9, letterSpacing: 1.4, color: colors.onDark },
  branch: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 30, color: colors.text },
  facts: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.text },
  warning: { fontFamily: fonts.medium, fontSize: 12, color: colors.warning },
  label: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 1.6, color: colors.textSecondary, marginTop: 2 },
  other: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 10 },
  otherName: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  otherFacts: { fontFamily: fonts.body, fontSize: 12, color: colors.textSecondary },
  note: { fontFamily: fonts.body, fontSize: 11, lineHeight: 16, color: colors.textSecondary },
});
