import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/ui/Pressable';
import type { RootStackParamList } from '../../../navigation/AppNavigator';
import { colors, radius, spacing } from '../../../theme/theme';
import { useCart } from '../../../context/CartContext';
import { useFavourites } from '../../../context/FavouritesContext';

type Props = NativeStackScreenProps<RootStackParamList, 'FoodDetails'>;
type Navigation = NativeStackNavigationProp<RootStackParamList>;

export function FoodDetailsScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<Props['route']>();

  const { id, name, price, image, description } = route.params;
  const { addItem } = useCart();
  const { isFavourite, toggleFavourite } = useFavourites();
  const favourite = isFavourite(id);

  const [quantity, setQuantity] = useState(1);

  const basePrice = Number(price.replace('$', ''));
  const unitPrice = basePrice;
  const totalPrice = unitPrice * quantity;

  const handleAddToCart = () => {
    addItem({
      id,
      foodId: id,
      name,
      image,
      basePrice,
      size: '',
      sizePrice: 0,
      extras: [],
      quantity,
      unitPrice,
      totalPrice,
    });
    navigation.navigate('Cart');
  };

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.hero}>
          <Image source={{ uri: image }} style={styles.heroImage} />

          <SafeAreaView style={styles.heroControls} edges={['top']}>
            <Pressable
              style={styles.circleButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="arrow-back" size={21} color={colors.text} />
            </Pressable>

            <Pressable
              style={styles.circleButton}
              accessibilityLabel={
                favourite ? 'Remove from favourites' : 'Add to favourites'
              }
              onPress={() => toggleFavourite(id)}
            >
              <Ionicons
                name={favourite ? 'heart' : 'heart-outline'}
                size={22}
                color={favourite ? colors.primary : colors.text}
              />
            </Pressable>
          </SafeAreaView>
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{name}</Text>
            <Text style={styles.price}>{price}</Text>
          </View>

          <View style={styles.meta}>
            <View style={styles.metaItem}>
              <Ionicons name="star" size={15} color={colors.primary} />
              <Text style={styles.metaText}>4.8</Text>
            </View>

            <View style={styles.dot} />

            <View style={styles.metaItem}>
              <Ionicons
                name="time-outline"
                size={16}
                color={colors.textSecondary}
              />
              <Text style={styles.metaText}>20–30 min</Text>
            </View>

            <View style={styles.dot} />

            <Text style={styles.delivery}>Delivery</Text>
          </View>

          <View style={styles.divider} />

          <Text style={styles.sectionTitle}>Description</Text>

          <Text style={styles.description}>
            {description ||
              'Prepared fresh by the selected Signatures branch when you order.'}
          </Text>

          <View style={styles.quantitySection}>
            <Text style={styles.sectionTitleNoMargin}>Quantity</Text>

            <View style={styles.quantityControl}>
              <Pressable
                style={styles.quantityButton}
                onPress={() => setQuantity((value) => Math.max(1, value - 1))}
              >
                <Ionicons name="remove" size={19} color={colors.text} />
              </Pressable>

              <Text style={styles.quantity}>{quantity}</Text>

              <Pressable
                style={styles.quantityButton}
                onPress={() => setQuantity((value) => value + 1)}
              >
                <Ionicons name="add" size={19} color={colors.text} />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.bottomSpace} />
      </ScrollView>

      <SafeAreaView style={styles.checkoutArea} edges={['bottom']}>
        <Pressable
          style={styles.cartButton}
          onPress={handleAddToCart}
        >
          <View>
            <Text style={styles.cartSmall}>ADD TO CART</Text>
            <Text style={styles.cartPrice}>${totalPrice.toFixed(2)}</Text>
          </View>

          <View style={styles.cartAction}>
            <Text style={styles.cartActionText}>Add</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </View>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    paddingBottom: 20,
  },

  hero: {
    height: 330,
    position: 'relative',
    backgroundColor: colors.surfaceSecondary,
  },

  heroImage: {
    width: '100%',
    height: '100%',
  },

  heroControls: {
    position: 'absolute',
    left: 20,
    right: 20,
    top: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  circleButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  body: {
    padding: spacing.xl,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 14,
  },

  title: {
    flex: 1,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    color: colors.text,
  },

  price: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
  },

  meta: {
    marginTop: 13,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },

  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  metaText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },

  delivery: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },

  dot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#B7B7BB',
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 24,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
    marginTop: 26,
    marginBottom: 13,
  },

  sectionTitleNoMargin: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },

  sizeRow: {
    flexDirection: 'row',
    gap: 8,
  },

  sizeButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  sizeButtonSelected: {
    backgroundColor: colors.black,
    borderColor: colors.black,
  },

  sizeText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },

  sizeTextSelected: {
    color: '#FFFFFF',
  },

  description: {
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
  },

  extraRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  extraLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checkboxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  extraName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },

  extraPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
  },

  quantitySection: {
    marginTop: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  quantityControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },

  quantityButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  quantity: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },

  bottomSpace: {
    height: 110,
  },

  checkoutArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: 'rgba(247,247,248,0.96)',
  },

  cartButton: {
    minHeight: 68,
    backgroundColor: colors.black,
    borderRadius: radius.xl,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  cartSmall: {
    color: '#A8A8AD',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },

  cartPrice: {
    marginTop: 2,
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },

  cartAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  cartActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});


