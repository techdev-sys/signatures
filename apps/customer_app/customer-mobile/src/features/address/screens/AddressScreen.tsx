import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/ui/Pressable';
import {
  DeliveryAddress,
  useCheckout,
} from '../../../context/CheckoutContext';

import {
  getCurrentLocation,
  type CurrentLocation,
} from '../../../services/locationService';
import { colors, radius, spacing } from '../../../theme/theme';

const STORAGE_KEY = 'signatures.customer.addresses';

const defaultAddresses: DeliveryAddress[] = [
  {
    id: 'home',
    label: 'Home',
    address: 'Chikwanha, Chitungwiza',
    latitude: -17.99625,
    longitude: 31.0745,
  },
  {
    id: 'work',
    label: 'Work',
    address: 'Harare CBD, Zimbabwe',
    latitude: -17.82917,
    longitude: 31.05222,
  },
];

/**
 * Delivery areas we serve. A new address uses the phone's GPS position when
 * available ("My location"), otherwise its area's coordinates, so the nearest
 * branch can be recommended at checkout.
 */
const areas = [
  { id: 'chitungwiza', label: 'Chitungwiza', latitude: -17.99625, longitude: 31.0745 },
  { id: 'harare-cbd', label: 'Harare CBD', latitude: -17.82917, longitude: 31.05222 },
] as const;

type AreaChoice = (typeof areas)[number]['id'] | 'gps';

function locationErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Could not get your location. Please try again.';
}

export function AddressScreen() {
  const navigation = useNavigation();
  const { address, setAddress } = useCheckout();
  const [saved, setSaved] = useState<DeliveryAddress[]>([]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [street, setStreet] = useState('');
  const [areaId, setAreaId] = useState<AreaChoice>(areas[0].id);
  const [gpsFix, setGpsFix] = useState<CurrentLocation | null>(null);
  const [locating, setLocating] = useState<'current' | 'form' | null>(null);

  /**
   * Find the phone's position, then open the form pre-filled so the customer
   * can check / correct the street text before it's used for delivery.
   */
  const useCurrentLocation = async () => {
    try {
      setLocating('current');
      const here = await getCurrentLocation();
      setGpsFix(here);
      setAreaId('gps');
      setStreet(here.description);
      setAdding(true);
    } catch (error) {
      Alert.alert('Location unavailable', locationErrorMessage(error));
    } finally {
      setLocating(null);
    }
  };

  /** "My location" chip in the new-address form. */
  const chooseGpsArea = async () => {
    try {
      setLocating('form');
      const here = await getCurrentLocation();
      setGpsFix(here);
      setAreaId('gps');
      setStreet(here.description);
    } catch (error) {
      Alert.alert('Location unavailable', locationErrorMessage(error));
    } finally {
      setLocating(null);
    }
  };

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored) setSaved(JSON.parse(stored) as DeliveryAddress[]);
      })
      .catch((error) => console.warn('Could not load addresses:', error));
  }, []);

  const persist = (next: DeliveryAddress[]) => {
    setSaved(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error) =>
      console.warn('Could not save addresses:', error),
    );
  };

  const selectAddress = (item: DeliveryAddress) => {
    setAddress(item);
    navigation.goBack();
  };

  const saveNewAddress = () => {
    if (street.trim().length < 5) {
      Alert.alert(
        'Address needed',
        'Enter your street address or a nearby landmark (at least 5 characters).',
      );
      return;
    }

    const area = areas.find((item) => item.id === areaId);
    const point =
      areaId === 'gps' && gpsFix ? gpsFix : (area ?? areas[0]);
    const newAddress: DeliveryAddress = {
      id: `custom-${Date.now()}`,
      label: label.trim() || (areaId === 'gps' ? 'My location' : 'Other'),
      address: area ? `${street.trim()}, ${area.label}` : street.trim(),
      latitude: point.latitude,
      longitude: point.longitude,
    };

    persist([...saved, newAddress]);
    setLabel('');
    setStreet('');
    setGpsFix(null);
    setAreaId(areas[0].id);
    setAdding(false);
    selectAddress(newAddress);
  };

  const removeAddress = (item: DeliveryAddress) => {
    Alert.alert('Remove address?', item.address, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => persist(saved.filter((a) => a.id !== item.id)),
      },
    ]);
  };

  const addresses = [
    ...defaultAddresses,
    ...saved,
    // Keep a GPS pick visible as selected when coming back to this screen.
    ...(address?.id === 'gps-current' ? [address] : []),
  ];

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons
            name="arrow-back"
            size={21}
            color={colors.text}
          />
        </Pressable>

        <Text style={styles.title}>
          Delivery address
        </Text>

        <View style={{ width: 44 }} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.heading}>
            Where should we deliver?
          </Text>

          <Text style={styles.description}>
            Use your current location, pick a saved address or add a new one.
          </Text>

          <Pressable
            style={[
              styles.currentLocationButton,
              locating === 'current' && styles.disabled,
            ]}
            disabled={locating !== null}
            onPress={() => void useCurrentLocation()}
          >
            {locating === 'current' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons name="navigate" size={19} color="#FFFFFF" />
            )}
            <Text style={styles.currentLocationText}>
              {locating === 'current'
                ? 'Finding you...'
                : 'Use my current location'}
            </Text>
          </Pressable>

          <View style={styles.list}>
            {addresses.map((item) => {
              const selected = address?.id === item.id;
              const custom = item.id.startsWith('custom-');

              return (
                <Pressable
                  key={item.id}
                  style={[
                    styles.addressCard,
                    selected && styles.selectedCard,
                  ]}
                  onPress={() => selectAddress(item)}
                  onLongPress={custom ? () => removeAddress(item) : undefined}
                >
                  <View
                    style={[
                      styles.icon,
                      selected && styles.selectedIcon,
                    ]}
                  >
                    <Ionicons
                      name={
                        item.id === 'home'
                          ? 'home-outline'
                          : item.id === 'work'
                            ? 'business-outline'
                            : item.id === 'gps-current'
                              ? 'navigate-outline'
                              : 'location-outline'
                      }
                      size={21}
                      color={
                        selected
                          ? '#FFFFFF'
                          : colors.primary
                      }
                    />
                  </View>

                  <View style={styles.addressContent}>
                    <Text style={styles.addressLabel}>
                      {item.label}
                    </Text>

                    <Text style={styles.address}>
                      {item.address}
                    </Text>
                  </View>

                  {custom && (
                    <Pressable
                      hitSlop={10}
                      style={styles.removeButton}
                      accessibilityLabel="Remove address"
                      onPress={() => removeAddress(item)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  )}

                  <Ionicons
                    name={
                      selected
                        ? 'checkmark-circle'
                        : 'ellipse-outline'
                    }
                    size={24}
                    color={
                      selected
                        ? colors.primary
                        : colors.textSecondary
                    }
                  />
                </Pressable>
              );
            })}
          </View>

          {adding ? (
            <View style={styles.form}>
              <Text style={styles.formTitle}>New address</Text>

              <TextInput
                style={styles.input}
                value={label}
                onChangeText={setLabel}
                placeholder="Name (e.g. Mum's house) - optional"
                placeholderTextColor="#A0A0A6"
              />

              <TextInput
                style={styles.input}
                value={street}
                onChangeText={setStreet}
                placeholder="House number, street or landmark"
                placeholderTextColor="#A0A0A6"
              />

              <Text style={styles.areaLabel}>Area</Text>
              <View style={styles.areaRow}>
                <Pressable
                  style={[
                    styles.areaChip,
                    styles.gpsChip,
                    areaId === 'gps' && styles.areaChipActive,
                  ]}
                  disabled={locating !== null}
                  onPress={() => void chooseGpsArea()}
                >
                  {locating === 'form' ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons
                      name="navigate"
                      size={14}
                      color={areaId === 'gps' ? '#FFFFFF' : colors.primary}
                    />
                  )}
                  <Text
                    style={[
                      styles.areaChipText,
                      areaId === 'gps' && styles.areaChipTextActive,
                    ]}
                  >
                    My location
                  </Text>
                </Pressable>

                {areas.map((area) => {
                  const active = area.id === areaId;
                  return (
                    <Pressable
                      key={area.id}
                      style={[styles.areaChip, active && styles.areaChipActive]}
                      onPress={() => setAreaId(area.id)}
                    >
                      <Text
                        style={[
                          styles.areaChipText,
                          active && styles.areaChipTextActive,
                        ]}
                      >
                        {area.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {areaId === 'gps' && gpsFix && (
                <GpsQuality fix={gpsFix} onRetry={() => void chooseGpsArea()} />
              )}

              <View style={styles.formButtons}>
                <Pressable
                  style={[styles.formButton, styles.cancelButton]}
                  onPress={() => setAdding(false)}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>

                <Pressable
                  style={[styles.formButton, styles.saveButton]}
                  onPress={saveNewAddress}
                >
                  <Text style={styles.saveText}>Save & use</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              style={styles.addAddress}
              onPress={() => setAdding(true)}
            >
              <Ionicons
                name="add"
                size={20}
                color={colors.primary}
              />

              <Text style={styles.addAddressText}>
                Add new address
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Tells the customer how trustworthy the GPS fix is, with a retry. */
function GpsQuality({
  fix,
  onRetry,
}: {
  fix: CurrentLocation;
  onRetry: () => void;
}) {
  const meters = fix.accuracyMeters;
  const rough = fix.approximate || meters === null || meters > 150;

  return (
    <View style={[styles.gpsBox, rough && styles.gpsBoxWarning]}>
      <Ionicons
        name={rough ? 'warning-outline' : 'checkmark-circle-outline'}
        size={18}
        color={rough ? '#B54708' : '#067647'}
      />
      <View style={styles.flex}>
        <Text style={styles.gpsHint}>
          {fix.approximate
            ? 'Only approximate location is allowed, so this may be kilometres off. In phone Settings > Apps > Expo Go > Location, turn on "Use precise location", then retry.'
            : rough
              ? `GPS is still rough (about ${meters ? Math.round(meters) : '?'} m). Step outside or near a window and retry.`
              : `Pinned to within about ${Math.round(meters ?? 0)} m.`}{' '}
          Check the street above and correct it if needed.
        </Text>
        <Pressable hitSlop={8} onPress={onRetry}>
          <Text style={styles.gpsRetry}>Retry GPS</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  flex: {
    flex: 1,
  },

  header: {
    height: 64,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },

  content: {
    padding: spacing.xl,
    paddingBottom: 40,
  },

  heading: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: colors.text,
  },

  description: {
    marginTop: 7,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  },

  currentLocationButton: {
    marginTop: 22,
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.black,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  currentLocationText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },

  disabled: {
    opacity: 0.7,
  },

  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  gpsBox: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: '#ECFDF3',
  },

  gpsBoxWarning: {
    backgroundColor: '#FFFAEB',
  },

  gpsHint: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.text,
  },

  gpsRetry: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },

  list: {
    marginTop: 18,
    gap: 12,
  },

  addressCard: {
    minHeight: 82,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  selectedCard: {
    borderColor: colors.primary,
  },

  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFF0EA',
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectedIcon: {
    backgroundColor: colors.primary,
  },

  addressContent: {
    flex: 1,
    marginHorizontal: 12,
  },

  addressLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
  },

  address: {
    marginTop: 4,
    fontSize: 12,
    color: colors.textSecondary,
  },

  removeButton: {
    marginRight: 12,
  },

  addAddress: {
    minHeight: 52,
    marginTop: 18,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  addAddressText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primary,
  },

  form: {
    marginTop: 18,
    padding: 16,
    gap: 10,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  formTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },

  input: {
    height: 50,
    paddingHorizontal: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    color: colors.text,
    fontSize: 14,
  },

  areaLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '800',
    color: colors.text,
  },

  areaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  areaChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },

  areaChipActive: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },

  areaChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },

  areaChipTextActive: {
    color: '#FFFFFF',
  },

  formButtons: {
    marginTop: 6,
    flexDirection: 'row',
    gap: 10,
  },

  formButton: {
    flex: 1,
    height: 48,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cancelButton: {
    borderWidth: 1,
    borderColor: colors.border,
  },

  cancelText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.text,
  },

  saveButton: {
    backgroundColor: colors.black,
  },

  saveText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
