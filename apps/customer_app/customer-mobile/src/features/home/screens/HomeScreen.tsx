import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/ui/Pressable';
import { useCheckout } from '../../../context/CheckoutContext';
import {
  RESTAURANT_FAVOURITE_ID,
  useFavourites,
} from '../../../context/FavouritesContext';
import { useMenu } from '../../../context/MenuContext';
import { useOrders } from '../../../context/OrderContext';
import { colors, radius, spacing, typography } from '../../../theme/theme';
import type { RootStackParamList } from '../../../navigation/AppNavigator';
import {
  FALLBACK_FOOD_IMAGE,
  foodDetailsParams,
  MENU_CATEGORIES,
  type MenuCategory,
} from '../../menu/menuHelpers';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const RESTAURANT_IMAGE =
  'https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=1200&q=80';

export function HomeScreen() {
  const navigation = useNavigation<Navigation>();
  const { items, loading, error, reload } = useMenu();
  const { isFavourite, toggleFavourite } = useFavourites();
  const { address } = useCheckout();
  const { orders } = useOrders();
  const [query, setQuery] = useState('');

  const hasActiveOrder = orders.some(
    (order) =>
      order.status !== 'delivered' && order.status !== 'cancelled',
  );
  const popularItems = items.slice(0, 8);

  const openSearch = (
    params: { query?: string; category?: MenuCategory } = {},
  ) => {
    navigation.navigate('MainTabs', {
      screen: 'Search',
      params: { ...params, requestId: Date.now() },
    });
  };

  const submitSearch = () => {
    openSearch({ query: query.trim() });
    setQuery('');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.deliveryLabel}>DELIVER TO</Text>

              <Pressable
                style={styles.locationRow}
                hitSlop={8}
                onPress={() => navigation.navigate('Address')}
              >
                <Text style={styles.location} numberOfLines={1}>
                  {address ? address.label : 'Select your location'}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={16}
                  color={colors.primary}
                />
              </Pressable>
            </View>

            <Pressable
              style={styles.notificationButton}
              accessibilityLabel="Order updates"
              onPress={() =>
                navigation.navigate('MainTabs', { screen: 'Orders' })
              }
            >
              <Ionicons
                name="notifications-outline"
                size={23}
                color={colors.text}
              />

              {hasActiveOrder && <View style={styles.notificationDot} />}
            </Pressable>
          </View>

          {/* Hero */}
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>
              What&apos;s your{'\n'}
              <Text style={styles.heroAccent}>craving</Text> today?
            </Text>
          </View>

          {/* Search */}
          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <Ionicons
                name="search-outline"
                size={21}
                color={colors.textSecondary}
              />

              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={submitSearch}
                returnKeyType="search"
                placeholder="Search food, drinks..."
                placeholderTextColor={colors.textSecondary}
                style={styles.searchInput}
              />
            </View>

            <Pressable
              style={styles.filterButton}
              accessibilityLabel="Search and filter"
              onPress={submitSearch}
            >
              <Ionicons name="options-outline" size={23} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Categories */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Categories</Text>
            <Pressable hitSlop={8} onPress={() => openSearch()}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categories}
          >
            {MENU_CATEGORIES.map((category) => (
              <Pressable
                key={category.id}
                style={styles.categoryChip}
                onPress={() => openSearch({ category: category.id })}
              >
                <View style={styles.categoryIcon}>
                  <Ionicons
                    name={category.icon}
                    size={19}
                    color={colors.text}
                  />
                </View>

                <Text style={styles.categoryText}>{category.id}</Text>
              </Pressable>
            ))}
          </ScrollView>

          {/* Popular */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Popular near you</Text>

            <Pressable
              hitSlop={8}
              onPress={() => navigation.navigate('Restaurant')}
            >
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          {loading && items.length === 0 ? (
            <View style={styles.popularMessage}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : error && items.length === 0 ? (
            <View style={styles.popularMessage}>
              <Text style={styles.popularMessageText}>
                Menu unavailable. {error}
              </Text>
              <Pressable style={styles.retryButton} onPress={() => void reload()}>
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            </View>
          ) : popularItems.length === 0 ? (
            <View style={styles.popularMessage}>
              <Text style={styles.popularMessageText}>
                Nothing available right now. Please check back shortly.
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.foodList}
            >
              {popularItems.map((item) => {
                const favourite = isFavourite(item.id);

                return (
                  <Pressable
                    key={item.id}
                    style={styles.foodCard}
                    onPress={() =>
                      navigation.navigate(
                        'FoodDetails',
                        foodDetailsParams(item),
                      )
                    }
                  >
                    <View style={styles.foodImageContainer}>
                      <Image
                        source={{ uri: item.imageUrl ?? FALLBACK_FOOD_IMAGE }}
                        style={styles.foodImage}
                      />

                      <Pressable
                        style={styles.favoriteButton}
                        hitSlop={6}
                        accessibilityLabel={
                          favourite ? 'Remove from favourites' : 'Add to favourites'
                        }
                        onPress={() => toggleFavourite(item.id)}
                      >
                        <Ionicons
                          name={favourite ? 'heart' : 'heart-outline'}
                          size={19}
                          color={favourite ? colors.primary : colors.text}
                        />
                      </Pressable>

                      <View style={styles.timeBadge}>
                        <Ionicons
                          name="time-outline"
                          size={13}
                          color={colors.text}
                        />
                        <Text style={styles.timeBadgeText}>20–30 min</Text>
                      </View>
                    </View>

                    <View style={styles.foodInfo}>
                      <Text style={styles.foodName} numberOfLines={1}>
                        {item.name}
                      </Text>

                      <Text style={styles.restaurantName} numberOfLines={1}>
                        {item.availableBranches.map((b) => b.name).join(', ') ||
                          'Signatures'}
                      </Text>

                      <View style={styles.foodBottomRow}>
                        <View style={styles.ratingRow}>
                          <Ionicons
                            name="storefront-outline"
                            size={14}
                            color={colors.primary}
                          />
                          <Text style={styles.rating}>
                            {item.availableBranches.length}{' '}
                            {item.availableBranches.length === 1
                              ? 'branch'
                              : 'branches'}
                          </Text>
                        </View>

                        <Text style={styles.price}>
                          ${item.price.toFixed(2)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Restaurant */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Restaurants near you</Text>

            <Pressable
              hitSlop={8}
              onPress={() => navigation.navigate('Restaurant')}
            >
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          <Pressable
            style={styles.restaurantCard}
            onPress={() => navigation.navigate('Restaurant')}
          >
            <Image
              source={{ uri: RESTAURANT_IMAGE }}
              style={styles.restaurantImage}
            />

            <View style={styles.restaurantContent}>
              <View style={styles.restaurantTopRow}>
                <View style={styles.restaurantTitleContainer}>
                  <Text style={styles.restaurantTitle}>
                    Signatures Restaurant
                  </Text>
                  <Text style={styles.restaurantCategory}>
                    Grill • Burgers • Pizza
                  </Text>
                </View>

                <Pressable
                  hitSlop={10}
                  accessibilityLabel="Favourite restaurant"
                  onPress={() => toggleFavourite(RESTAURANT_FAVOURITE_ID)}
                >
                  <Ionicons
                    name={
                      isFavourite(RESTAURANT_FAVOURITE_ID)
                        ? 'heart'
                        : 'heart-outline'
                    }
                    size={21}
                    color={
                      isFavourite(RESTAURANT_FAVOURITE_ID)
                        ? colors.primary
                        : colors.text
                    }
                  />
                </Pressable>
              </View>

              <View style={styles.restaurantMeta}>
                <View style={styles.metaItem}>
                  <Ionicons name="star" size={15} color={colors.primary} />
                  <Text style={styles.metaText}>4.8</Text>
                </View>

                <View style={styles.metaDot} />

                <View style={styles.metaItem}>
                  <Ionicons
                    name="time-outline"
                    size={15}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.metaText}>20–30 min</Text>
                </View>

                <View style={styles.metaDot} />

                <Text style={styles.deliveryText}>Delivery</Text>
              </View>
            </View>
          </Pressable>

          <View style={styles.bottomSpacer} />
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  scrollContent: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },

  headerLeft: {
    flex: 1,
  },

  deliveryLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.3,
    color: colors.primary,
  },

  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 3,
    paddingVertical: 4,
  },

  location: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
  },

  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },

  notificationDot: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
    top: 10,
    right: 11,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },

  hero: {
    marginTop: 30,
    marginBottom: 22,
  },

  heroTitle: {
    ...typography.hero,
    fontSize: 32,
    lineHeight: 38,
    color: colors.text,
  },

  heroAccent: {
    color: colors.primary,
  },

  searchRow: {
    flexDirection: 'row',
    gap: 10,
  },

  searchBox: {
    flex: 1,
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },

  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: colors.text,
    fontSize: 14,
  },

  filterButton: {
    width: 54,
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 14,
  },

  sectionTitle: {
    ...typography.title,
    color: colors.text,
  },

  seeAll: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },

  categories: {
    gap: 10,
    paddingRight: spacing.xl,
  },

  categoryChip: {
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingRight: 15,
  },

  categoryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 7,
  },

  categoryText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },

  popularMessage: {
    minHeight: 120,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 12,
  },

  popularMessageText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    textAlign: 'center',
  },

  retryButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.black,
  },

  retryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },

  foodList: {
    gap: 14,
    paddingRight: spacing.xl,
  },

  foodCard: {
    width: 220,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },

  foodImageContainer: {
    height: 145,
    position: 'relative',
  },

  foodImage: {
    width: '100%',
    height: '100%',
  },

  favoriteButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  timeBadge: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  timeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.text,
  },

  foodInfo: {
    padding: 14,
  },

  foodName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },

  restaurantName: {
    marginTop: 4,
    fontSize: 12,
    color: colors.textSecondary,
  },

  foodBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },

  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  rating: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },

  price: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },

  restaurantCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },

  restaurantImage: {
    width: '100%',
    height: 170,
  },

  restaurantContent: {
    padding: 16,
  },

  restaurantTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  restaurantTitleContainer: {
    flex: 1,
  },

  restaurantTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },

  restaurantCategory: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
  },

  restaurantMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    gap: 8,
  },

  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  metaText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },

  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#B8B8BC',
  },

  deliveryText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },

  bottomSpacer: {
    height: 120,
  },
});
