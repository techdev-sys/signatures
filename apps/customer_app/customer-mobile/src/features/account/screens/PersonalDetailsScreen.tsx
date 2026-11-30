import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../context/AuthContext';
import { Card, ParamountSubPage, Row, WoodPanel, subPageStyles } from '../../../components/ParamountSubPage';
import { ParamountPressable as Pressable } from '../../../components/ParamountPressable';
import { colors, fonts } from '../../../theme/theme';

const PHONE_PATTERN = /^\+?[0-9 ()-]{7,20}$/;

export function PersonalDetailsScreen() {
  const { customer, updateProfile } = useAuth();
  const name = customer?.fullName || 'Customer';
  const initials = name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const startEditing = () => {
    setFullName(customer?.fullName ?? '');
    setPhone(customer?.phone ?? '');
    setError(null);
    setSaved(false);
    setEditing(true);
  };

  const save = async () => {
    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName.length < 2) { setError('Enter your full name.'); return; }
    if (trimmedPhone && !PHONE_PATTERN.test(trimmedPhone)) { setError('Enter a valid phone number.'); return; }

    const changes: { fullName?: string; phone?: string } = {};
    if (trimmedName !== customer?.fullName) changes.fullName = trimmedName;
    if (trimmedPhone !== (customer?.phone ?? '')) changes.phone = trimmedPhone;
    if (!Object.keys(changes).length) { setEditing(false); return; }

    setSaving(true);
    setError(null);
    try {
      await updateProfile(changes);
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your details.');
    } finally {
      setSaving(false);
    }
  };

  return <ParamountSubPage eyebrow="YOUR ACCOUNT" title="Personal details" italic="As we know you.">
    <WoodPanel style={styles.hero}>
      <View style={styles.monogram}><Text style={styles.initials}>{initials}</Text></View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.eyebrow}>SIGNED IN AS</Text>
        <Text numberOfLines={2} style={styles.name}>{name}</Text>
      </View>
    </WoodPanel>
    <View style={{ height: 16 }} />

    {editing ? <Card style={styles.form}>
      <Text style={styles.label}>Full name</Text>
      <TextInput accessibilityLabel="Full name" value={fullName} onChangeText={setFullName} maxLength={120}
        autoComplete="name" textContentType="name" style={styles.input} placeholderTextColor={colors.textSecondary} placeholder="Your full name" />
      <Text style={styles.label}>Phone</Text>
      <TextInput accessibilityLabel="Phone" value={phone} onChangeText={setPhone} maxLength={20}
        keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" style={styles.input} placeholderTextColor={colors.textSecondary} placeholder="Optional" />
      <Text style={styles.label}>Email</Text>
      <Text style={styles.readOnly}>{customer?.email || 'Not added'}</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" disabled={saving} style={styles.cancel} onPress={() => setEditing(false)}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ busy: saving }} disabled={saving} style={styles.save} onPress={save}>
          {saving ? <ActivityIndicator color={colors.onDark} /> : <Text style={styles.saveText}>Save</Text>}
        </Pressable>
      </View>
    </Card> : <Card>
      <Row icon="person-outline" label="Full name" value={name} />
      <Row icon="mail-outline" label="Email" value={customer?.email || 'Not added'} />
      <Row icon="call-outline" label="Phone" value={customer?.phone || 'Not added'} last />
    </Card>}

    {!editing ? <Pressable accessibilityRole="button" style={styles.edit} onPress={startEditing}>
      <Ionicons name="create-outline" size={18} color={colors.onDark} />
      <Text style={styles.saveText}>Edit details</Text>
    </Pressable> : null}
    {saved ? <Text accessibilityRole="alert" style={styles.success}>Your details have been saved.</Text> : null}

    <Text style={subPageStyles.note}>Your name and phone are shared with your rider only for active deliveries. Your email is your sign-in and can't be changed here.</Text>
  </ParamountSubPage>;
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  monogram: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(234,227,214,0.08)' },
  initials: { fontFamily: fonts.heading, fontSize: 26, color: colors.onDark },
  eyebrow: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 1.6, color: '#E4CC9E' },
  name: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 32, color: colors.onDark },
  form: { padding: 16, gap: 6 },
  label: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 0.4, color: colors.textSecondary, marginTop: 6 },
  input: { minHeight: 46, paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border, fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  readOnly: { fontFamily: fonts.medium, fontSize: 15, color: colors.textSecondary, paddingVertical: 10 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, marginTop: 6 },
  success: { fontFamily: fonts.medium, fontSize: 13, color: colors.success, marginTop: 10, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancel: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  save: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.ctaBorder, backgroundColor: colors.cta, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontFamily: fonts.bold, fontSize: 15, color: colors.onDark },
  edit: { marginTop: 14, minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.ctaBorder, backgroundColor: colors.cta, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
