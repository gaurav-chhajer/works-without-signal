import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createStub, createVisitStore, isToday } from './src/visits';
import { savePhoto, getPhotoUri, copyPhoto } from './src/photoStorage';

const palette = {
  background: '#F5F5EF',
  white: '#FFFFFF',
  ink: '#1C332A',
  muted: '#627068',
  green: '#235B43',
  mint: '#E4F1E7',
  line: '#DDE2D9',
  amber: '#956113',
  pale: '#FFF1D6',
};
const outcomes = [
  'Order placed',
  'Follow-up needed',
  'No order',
  'Shop closed',
];
const OFFLINE_KEY = 'fieldnote.demo.offline';
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  // NetInfo's web default probes the domain root. A GitHub project site is
  // served below that root, so probe the app's own URL instead.
  NetInfo.configure({ reachabilityUrl: window.location.href });
}
const connection = { network: false, simulated: false };
const canSend = () => connection.network && !connection.simulated;
const store = createVisitStore(
  AsyncStorage,
  createStub(AsyncStorage, canSend, copyPhoto)
);

function Icon({ name, size = 20, color = palette.ink }) {
  return <Ionicons name={name} size={size} color={color} />;
}
function Button({ label, icon, onPress, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (pressed || disabled) && { opacity: 0.65 },
      ]}
    >
      <Icon name={icon} color="white" size={22} />
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}
function VisitCard({ visit }) {
  const synced = Boolean(visit.syncedAt);
  const [photoUri, setPhotoUri] = useState(null);
  useEffect(() => {
    let active = true;
    if (visit.photoId) {
      getPhotoUri(visit.photoId)
        .then((uri) => {
          if (active) setPhotoUri(uri);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [visit.photoId]);
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.shopIcon}>
          <Icon name="storefront-outline" size={24} color={palette.green} />
        </View>
        <View style={styles.cardHeading}>
          <Text style={styles.shopName}>{visit.shop}</Text>
          <Text style={styles.muted}>
            {new Date(visit.createdAt).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: synced ? palette.mint : palette.pale },
          ]}
        >
          <Icon
            name={synced ? 'checkmark-circle-outline' : 'time-outline'}
            size={15}
            color={synced ? palette.green : palette.amber}
          />
          <Text
            style={[
              styles.badgeText,
              { color: synced ? palette.green : palette.amber },
            ]}
          >
            {synced ? 'Synced' : 'Pending'}
          </Text>
        </View>
      </View>
      <Text style={styles.outcome}>{visit.outcome}</Text>
      {!!visit.note && <Text style={styles.note}>{visit.note}</Text>}
      {!!photoUri && (
        <Image
          source={{ uri: photoUri }}
          style={styles.cardPhoto}
          accessible
          accessibilityLabel={`Shop front of ${visit.shop}`}
        />
      )}
      {!synced && visit.attempts > 0 && (
        <Text style={styles.retryNote}>Saved locally · retry scheduled</Text>
      )}
    </View>
  );
}
function VisitForm({ onBack, onSave }) {
  const [shop, setShop] = useState('');
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const visitId = useRef(
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  async function pickPhoto(camera = false) {
    setError('');
    setPicking(true);
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError(
            'Camera permission is required to take a photo. You can also choose one from your library.'
          );
          return;
        }
      }
      const options = { mediaTypes: ['images'], quality: 0.8 };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      const context = ImageManipulator.manipulate(asset.uri);
      if (Math.max(asset.width, asset.height) > 960) {
        context.resize(
          asset.width >= asset.height ? { width: 960 } : { height: 960 }
        );
      }
      const rendered = await context.renderAsync();
      const image = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.65,
        base64: true,
      });
      if (!image.base64) throw new Error('Could not read image');
      setPhoto(image);
    } catch {
      setError('Could not add this photo. Please try another image.');
    } finally {
      setPicking(false);
    }
  }
  async function save() {
    if (savingRef.current || picking) return;
    if (!shop.trim() || !outcome) {
      setError('Enter a shop name and choose an outcome.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          id: visitId.current,
          shop: shop.trim(),
          outcome,
          note: note.trim(),
        },
        photo?.base64
      );
    } catch {
      setError('Could not save on this device. Please try again.');
      setSaving(false);
      savingRef.current = false;
    }
  }
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to visits"
          disabled={saving || picking}
          onPress={onBack}
          style={styles.back}
        >
          <Icon name="arrow-back" />
          <Text style={styles.backText}>Today's visits</Text>
        </Pressable>
        <Text style={styles.title}>Log a visit</Text>
        <Text style={styles.subtitle}>Record what happened at the shop.</Text>
        <Text style={styles.label}>Shop name</Text>
        <TextInput
          accessibilityLabel="Shop name"
          value={shop}
          onChangeText={setShop}
          placeholder="e.g. Patel General Store"
          placeholderTextColor="#89948B"
          style={styles.input}
          maxLength={100}
          editable={!saving}
        />
        <Text style={styles.label}>
          Shop front photo <Text style={styles.muted}>(optional)</Text>
        </Text>
        {photo ? (
          <View style={styles.photoPreview}>
            <Image
              source={{ uri: photo.uri }}
              style={styles.cardPhoto}
              accessible
              accessibilityLabel="Selected shop front photo"
            />
            <Pressable
              accessibilityRole="button"
              disabled={saving || picking}
              onPress={() => setPhoto(null)}
              style={styles.removePhoto}
            >
              <Icon name="trash-outline" color={palette.green} size={17} />
              <Text style={styles.link}>Remove photo</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.photoActions}>
            {Platform.OS !== 'web' && (
              <Pressable
                accessibilityRole="button"
                disabled={saving || picking}
                onPress={() => pickPhoto(true)}
                style={styles.photoButton}
              >
                <Icon name="camera-outline" color={palette.green} />
                <Text style={styles.photoButtonText}>Take photo</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={saving || picking}
              onPress={() => pickPhoto()}
              style={styles.photoButton}
            >
              <Icon name="image-outline" color={palette.green} />
              <Text style={styles.photoButtonText}>
                {picking ? 'Adding photo…' : 'Choose photo'}
              </Text>
            </Pressable>
          </View>
        )}
        <Text style={styles.label}>Outcome</Text>
        {outcomes.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="radio"
            accessibilityState={{ checked: outcome === item }}
            disabled={saving}
            onPress={() => setOutcome(item)}
            style={[styles.choice, outcome === item && styles.selected]}
          >
            <Icon
              name={outcome === item ? 'radio-button-on' : 'radio-button-off'}
              color={outcome === item ? palette.green : '#9BA79D'}
            />
            <Text style={styles.choiceText}>{item}</Text>
          </Pressable>
        ))}
        <Text style={styles.label}>
          Note <Text style={styles.muted}>(optional)</Text>
        </Text>
        <TextInput
          accessibilityLabel="Note"
          multiline
          textAlignVertical="top"
          value={note}
          onChangeText={setNote}
          placeholder="Anything to remember for the next visit?"
          placeholderTextColor="#89948B"
          style={[styles.input, styles.textarea]}
          maxLength={1000}
          editable={!saving}
        />
        {!!error && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.localHint}>
          <Icon
            name="shield-checkmark-outline"
            color={palette.green}
            size={17}
          />
          <Text style={styles.muted}>Saved to this device, even offline.</Text>
        </View>
        <Button
          label={saving ? 'Saving…' : 'Save visit'}
          icon="checkmark"
          onPress={save}
          disabled={saving || picking}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
function Home() {
  const [visits, setVisits] = useState([]);
  const [screen, setScreen] = useState('list');
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  const [simulate, setSimulate] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [date, setDate] = useState(() => new Date());
  const [syncing, setSyncing] = useState(false);
  const mounted = useRef(true);
  const loaded = useRef(false);
  async function sync(force = false) {
    if (!loaded.current || !canSend()) return;
    setSyncing(true);
    try {
      await store.sync(force);
      if (mounted.current) setError('');
    } catch {
      if (mounted.current)
        setError('Could not update sync status. Retrying soon.');
    } finally {
      if (mounted.current) setSyncing(false);
    }
  }
  async function initialize() {
    try {
      await store.load();
      connection.simulated =
        (await AsyncStorage.getItem(OFFLINE_KEY)) === 'true';
      loaded.current = true;
      if (mounted.current) {
        setSimulate(connection.simulated);
        setOnline(canSend());
        setReady(true);
        setError('');
        sync();
      }
    } catch {
      if (mounted.current) setError('Could not read saved visits. Try again.');
    }
  }
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = store.subscribe(setVisits);

    initialize();
    const network = NetInfo.addEventListener((state) => {
      const wasOnline = canSend();
      connection.network =
        state.isConnected === true && state.isInternetReachable !== false;
      setOnline(canSend());
      if (loaded.current && !wasOnline && canSend()) sync(true);
    });
    const interval = setInterval(() => {
      setDate(new Date());
      if (loaded.current) sync();
    }, 3000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setDate(new Date());
        if (loaded.current) sync();
      }
    });
    return () => {
      mounted.current = false;
      unsubscribe();
      network();
      clearInterval(interval);
      appState.remove();
    };
  }, []);
  function toggleOffline(value) {
    connection.simulated = value;
    setSimulate(value);
    setOnline(canSend());
    AsyncStorage.setItem(OFFLINE_KEY, String(value)).catch(() =>
      setError('Could not save the simulation setting.')
    );
    if (!value) sync(true);
  }
  async function save(entry, photoBase64) {
    if (photoBase64) await savePhoto(entry.id, photoBase64);
    await store.add({ ...entry, photoId: photoBase64 ? entry.id : null });
    setDate(new Date());
    setNotice('Visit saved on this device.');
    setScreen('list');
    sync();
  }
  const today = visits.filter((visit) => isToday(visit.createdAt, date));
  const pending = visits.filter((visit) => !visit.syncedAt).length;
  const synced = today.filter((visit) => visit.syncedAt).length;
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={palette.background} />
      <View style={styles.shell}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <View style={styles.brandIcon}>
              <Icon name="location-outline" color="white" size={22} />
            </View>
            <Text style={styles.brandName}>fieldnote.</Text>
          </View>
          <View style={styles.connection}>
            <View
              style={[
                styles.dot,
                { backgroundColor: online ? '#41885C' : '#B67B2D' },
              ]}
            />
            <Text style={styles.connectionText}>
              {online ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>
        {screen === 'form' ? (
          <VisitForm onBack={() => setScreen('list')} onSave={save} />
        ) : (
          <>
            <ScrollView contentContainerStyle={styles.content}>
              <Text style={styles.date}>
                {date.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                })}
              </Text>
              <Text style={styles.title}>Today's visits</Text>
              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>{today.length}</Text>
                  <Text style={styles.statLabel}>Total today</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>{synced}</Text>
                  <Text style={styles.statLabel}>Synced today</Text>
                </View>
                <View style={styles.divider} />
                <View style={styles.stat}>
                  <Text style={styles.statNumber}>{pending}</Text>
                  <Text style={styles.statLabel}>Pending sync</Text>
                </View>
              </View>
              <View style={styles.syncPanel}>
                <View
                  style={[
                    styles.syncIcon,
                    { backgroundColor: online ? palette.mint : palette.pale },
                  ]}
                >
                  <Icon
                    name={
                      online ? 'cloud-done-outline' : 'cloud-offline-outline'
                    }
                    color={online ? palette.green : palette.amber}
                    size={23}
                  />
                </View>
                <View style={styles.cardHeading}>
                  <Text style={styles.syncTitle}>
                    {online
                      ? pending
                        ? 'Ready to sync'
                        : 'All visits up to date'
                      : 'Working offline'}
                  </Text>
                  <Text style={styles.muted}>
                    {online
                      ? 'Queued visits sync automatically.'
                      : 'Visits are saved on this device.'}
                  </Text>
                </View>
                {online && pending > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => sync(true)}
                    disabled={syncing}
                  >
                    <Text style={styles.link}>
                      {syncing ? 'Syncing…' : 'Retry'}
                    </Text>
                  </Pressable>
                )}
              </View>
              <View style={styles.demo}>
                <View>
                  <Text style={styles.demoTitle}>Simulate offline</Text>
                  <Text style={styles.muted}>Test the sync queue</Text>
                </View>
                <Switch
                  accessibilityLabel="Simulate offline"
                  value={simulate}
                  disabled={!ready}
                  onValueChange={toggleOffline}
                  trackColor={{ false: '#B8C4BA', true: '#81B596' }}
                  thumbColor={simulate ? palette.green : '#FFFFFF'}
                />
              </View>
              {!!notice && (
                <Text accessibilityLiveRegion="polite" style={styles.notice}>
                  {notice}
                </Text>
              )}
              {!!error && (
                <View>
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error}
                  </Text>
                  {!ready && (
                    <Pressable accessibilityRole="button" onPress={initialize}>
                      <Text style={styles.link}>Try again</Text>
                    </Pressable>
                  )}
                </View>
              )}
              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>Visit history</Text>
                <Text style={styles.muted}>
                  {today.length} {today.length === 1 ? 'visit' : 'visits'}
                </Text>
              </View>
              {!ready ? (
                <ActivityIndicator color={palette.green} />
              ) : today.length ? (
                today.map((visit) => <VisitCard key={visit.id} visit={visit} />)
              ) : (
                <View style={styles.empty}>
                  <View style={styles.emptyIcon}>
                    <Icon
                      name="storefront-outline"
                      size={32}
                      color={palette.green}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>No visits yet</Text>
                  <Text style={styles.emptyText}>
                    Log your first shop visit to get started.
                  </Text>
                </View>
              )}
            </ScrollView>
            <View style={styles.footer}>
              <Button
                label="Log a visit"
                icon="add"
                onPress={() => {
                  setNotice('');
                  setScreen('form');
                }}
                disabled={!ready}
              />
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Home />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, backgroundColor: palette.background },
  shell: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderColor: palette.line,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandIcon: {
    width: 34,
    height: 34,
    backgroundColor: palette.green,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -1.3,
    color: palette.ink,
  },
  connection: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  connectionText: { fontSize: 13, fontWeight: '600', color: palette.muted },
  content: { padding: 24, paddingBottom: 32 },
  date: {
    color: palette.muted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  title: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1.5,
    color: palette.ink,
    marginBottom: 12,
  },
  subtitle: { color: palette.muted, fontSize: 15, marginBottom: 22 },
  stats: {
    flexDirection: 'row',
    backgroundColor: palette.green,
    borderRadius: 18,
    paddingVertical: 22,
    marginTop: 10,
    marginBottom: 16,
  },
  stat: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 30, fontWeight: '800', color: 'white' },
  statLabel: { fontSize: 12, color: '#D4E9DA', marginTop: 4 },
  divider: { width: 1, backgroundColor: '#57826A' },
  syncPanel: {
    backgroundColor: palette.white,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 15,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  syncIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncTitle: {
    color: palette.ink,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 3,
  },
  demo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 16,
  },
  demoTitle: { color: palette.ink, fontWeight: '600', fontSize: 14 },
  muted: { fontSize: 12, color: palette.muted, fontWeight: '400' },
  link: { color: palette.green, fontWeight: '700', padding: 8 },
  notice: { color: palette.green, fontSize: 13, marginBottom: 10 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 13,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    color: palette.ink,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  card: {
    backgroundColor: palette.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 12,
  },
  shopIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: { flex: 1 },
  shopName: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 3,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 20,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  outcome: { color: palette.ink, fontWeight: '600', fontSize: 14 },
  note: { fontSize: 14, lineHeight: 20, color: palette.muted, marginTop: 7 },
  retryNote: { color: palette.amber, fontSize: 12, marginTop: 8 },
  empty: {
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.line,
    borderStyle: 'dashed',
  },
  emptyIcon: {
    width: 62,
    height: 62,
    borderRadius: 21,
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: palette.ink },
  emptyText: {
    color: palette.muted,
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
  },
  footer: {
    padding: 20,
    paddingHorizontal: 24,
    borderTopWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.background,
  },
  button: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 14,
    backgroundColor: palette.green,
  },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  backText: { color: palette.green, fontWeight: '600', fontSize: 14 },
  label: {
    color: palette.ink,
    fontWeight: '700',
    fontSize: 14,
    marginBottom: 9,
    marginTop: 17,
  },
  input: {
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    padding: 15,
    fontSize: 16,
    color: palette.ink,
    minHeight: 53,
  },
  textarea: { minHeight: 110 },
  cardPhoto: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    marginTop: 12,
    backgroundColor: palette.mint,
    resizeMode: 'cover',
  },
  photoActions: { flexDirection: 'row', gap: 10 },
  photoButton: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    backgroundColor: palette.white,
  },
  photoButtonText: { color: palette.green, fontSize: 14, fontWeight: '600' },
  photoPreview: { borderRadius: 12 },
  removePhoto: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 2,
    marginTop: 4,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 15,
    minHeight: 49,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
    marginBottom: 8,
  },
  selected: { backgroundColor: palette.mint, borderColor: palette.green },
  choiceText: { color: palette.ink, fontSize: 15, fontWeight: '500' },
  error: { color: '#A03226', fontSize: 14, marginTop: 12, marginBottom: 8 },
  localHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
});
