import { Ionicons } from '@expo/vector-icons';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/ui/Pressable';
import { useFavourites } from '../../../context/FavouritesContext';
import { useMenu } from '../../../context/MenuContext';
import type {
  MainTabParamList,
  RootStackParamList,
} from '../../../navigation/AppNavigator';
import { colors, radius, spacing } from '../../../theme/theme';
import {
  FALLBACK_FOOD_IMAGE,
  foodDetailsParams,
  MENU_CATEGORIES,
  matchesCategory,
  matchesQuery,
  type MenuCategory,
} from '../../menu/menuHelpers';

type Navigation = NativeStackNavigationProp<RootStackParamList>;
type Sort = 'recommended' | 'price-asc' | 'price-desc';

const SORT_LABELS: Record<Sort, string> = {
  recommended: 'Recommended',
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
};

export function SearchScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<RouteProp<MainTabParamList, 'Search'>>();
  const { items, loading, error, reload } = useMenu();
  const { isFavourite, toggleFavourite } = useFavourites();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MenuCategory>('All');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('recommended');

  // Apply filters passed from Home / Profile each time we're navigated to.
  useEffect(() => {
    const params = route.params;
    if (!params?.requestId) return;
    setQuery(params.query ?? '');
    setCategory(params.category ?? 'All');
    setFavouritesOnly(params.favouritesOnly ?? false);
    // Only re-apply when a new navigation request arrives (requestId changes).
  }, [route.params?.requestId]);

  const results = useMemo(() => {
    const filtered = items.filter(
      (item) =>
        matchesQuery(item, query) &&
        matchesCategory(item, category) &&
        (!favouritesOnly || isFavourite(item.id)),
    );
    if (sort === 'price-asc') filtered.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') filtered.sort((a, b) => b.price - a.price);
    return filtered;
  }, [items, query, category, favouritesOnly, sort, isFavourite]);

  const chooseSort = () => {
    Alert.alert(
      'Sort results',
      `Currently: ${SORT_LABELS[sort]}`,
      (Object.keys(SORT_LABELS) as Sort[]).map((option) => ({
        text: SORT_LABELS[option],
        onPress: () => setSort(option),
      })),
      { cancelable: true },
    );
  };

  const filtersActive =
    query.trim() !== '' || category !== 'All' || favouritesOnly;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <Text style={styles.eyebrow}>DISCOVER</Text>
        <Text style={styles.title}>Find your next meal</Text>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons
              name="search-outline"
              size={21}
              color={colors.textSecondary}
            />

            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Search food, drinks..."
              placeholderTextColor={colors.textSecondary}
              returnKeyType="search"
            />

            {query !== '' && (
              <Pressable
                hitSlop={10}
                accessibilityLabel="Clear search"
                onPress={() => setQuery('')}
              >
                <Ionicons
                  name="close-circle"
                  size={19}
                  color={colors.textSecondary}
                />
              </Pressable>
            )}
          </View>

          <Pressable
            style={styles.filterButton}
            accessibilityLabel="Sort results"
            onPress={chooseSort}
          >
            <Ionicons name="options-outline" size={23} color="#FFFFFF" />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.categories}
        >
          {MENU_CATEGORIES.map(({ id }) => {
            const active = category === id;
            return (
              <Pressable
                key={id}
                style={[styles.category, active && styles.categoryActive]}
                onPress={() => setCategory(id)}
              >
                <Text
                  style={[
                    styles.categoryText,
                    active && styles.categoryTextActive,
                  ]}
                >
                  {id}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            style={[styles.category, favouritesOnly && styles.categoryActive]}
            onPress={() => setFavouritesOnly((value) => !value)}
          >
            <View style={styles.chipRow}>
              <Ionicons
                name={favouritesOnly ? 'heart' : 'heart-outline'}
                size={14}
                color={favouritesOnly ? '#FFFFFF' : colors.text}
              />
              <Text
                style={[
                  styles.categoryText,
                  favouritesOnly && styles.categoryTextActive,
                ]}
              >
                Favourites
              </Text>
            </View>
          </Pressable>
        </ScrollView>

        <View style={styles.resultsHeader}>
          <Text style={styles.resultsCount}>
            {loading && items.length === 0
              ? 'Loading menu...'
              : `${results.length} ${results.length === 1 ? 'dish' : 'dishes'}`}
            {sort !== 'recommended' ? `  ·  ${SORT_LABELS[sort]}` : ''}
          </Text>

          {filtersActive && (
            <Pressable
              hitSlop={8}
              onPress={() => {
                setQuery('');
                setCategory('All');
                setFavouritesOnly(false);
              }}
            >
              <Text style={styles.clearText}>Clear filters</Text>
            </Pressable>
          )}
        </View>

        {loading && items.length === 0 ? (
          <ActivityIndicator
            style={styles.loader}
            size="large"
            color={colors.primary}
          />
        ) : error && items.length === 0 ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Menu unavailable"
            description={error}
            actionLabel="Try again"
            onAction={() => void reload()}
          />
        ) : results.length === 0 ? (
          <EmptyState
            icon={favouritesOnly ? 'heart-outline' : 'restaurant-outline'}
            title={favouritesOnly ? 'No favourites yet' : 'No dishes found'}
            description={
              favouritesOnly
                ? 'Tap the heart on any dish to save it here.'
                : 'Try a different word or category.'
            }
          />
        ) : (
          <View style={styles.results}>
            {results.map((item) => {
              const favourite = isFavourite(item.id);
              return (
                <Pressable
                  key={item.id}
                  style={styles.resultCard}
                  onPress={() =>
                    navigation.navigate('FoodDetails', foodDetailsParams(item))
                  }
                >
                  <Image
                    source={{ uri: item.imageUrl ?? FALLBACK_FOOD_IMAGE }}
                    style={styles.resultImage}
                  />

                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {!!item.description && (
                      <Text style={styles.resultDescription} numberOfLines={2}>
                        {item.description}
                      </Text>
                    )}
                    <Text style={styles.resultPrice}>
                      ${item.price.toFixed(2)}
                    </Text>
                  </View>

                  <Pressable
                    style={styles.heartButton}
                    hitSlop={8}
                    accessibilityLabel={
                      favourite ? 'Remove from favourites' : 'Add to favourites'
                    }
                    onPress={() => toggleFavourite(item.id)}
                  >
                    <Ionicons
                      name={favourite ? 'heart' : 'heart-outline'}
                      size={20}
                      color={favourite ? colors.primary : colors.text}
                    />
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>

      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>

      {actionLabel && onAction && (
        <Pressable style={styles.emptyAction} onPress={onAction}>
          <Text style={styles.emptyActionText}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: 120,
  },

  eyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },

  title: {
    color: colors.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    marginTop: 7,
  },

  searchRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 26,
  },

  searchBox: {
    flex: 1,
    height: 54,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },

  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: colors.text,
  },

  filterButton: {
    width: 54,
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },

  categories: {
    gap: 8,
    paddingTop: 20,
    paddingRight: spacing.xl,
  },

  category: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  categoryActive: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },

  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  categoryText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },

  categoryTextActive: {
    color: '#FFFFFF',
  },

  resultsHeader: {
    marginTop: 22,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  resultsCount: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },

  clearText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },

  loader: {
    marginTop: 60,
  },

  results: {
    gap: 12,
  },

  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  resultImage: {
    width: 76,
    height: 76,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceSecondary,
  },

  resultInfo: {
    flex: 1,
  },

  resultName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },

  resultDescription: {
    marginTop: 3,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },

  resultPrice: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
  },

  heartButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyState: {
    flex: 1,
    minHeight: 300,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },

  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFF0EA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },

  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },

  emptyDescription: {
    marginTop: 8,
    maxWidth: 290,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    textAlign: 'center',
  },

  emptyAction: {
    marginTop: 18,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: radius.pill,
    backgroundColor: colors.black,
  },

  emptyActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});
