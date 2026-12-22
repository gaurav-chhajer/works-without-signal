import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (id, stub = false) =>
  `fieldnote.${stub ? 'receipt-photo' : 'photo'}.${id}`;

export async function savePhoto(id, base64) {
  await AsyncStorage.setItem(key(id), base64);
}

export async function getPhotoUri(id) {
  const base64 = await AsyncStorage.getItem(key(id));
  return base64 ? `data:image/jpeg;base64,${base64}` : null;
}

export async function copyPhoto(id) {
  const base64 = await AsyncStorage.getItem(key(id));
  if (!base64) throw new Error('Shop photo unavailable');
  await AsyncStorage.setItem(key(id, true), base64);
}
