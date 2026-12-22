import * as FileSystem from 'expo-file-system/legacy';

// Photos live in the document directory, since image picker and manipulator
// output is temporary. The mock server has its own independent copy.
const path = (id, stub = false) =>
  `${FileSystem.documentDirectory}fieldnote-${stub ? 'receipt' : 'photo'}-${id}.jpg`;

export async function savePhoto(id, base64) {
  await FileSystem.writeAsStringAsync(path(id), base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
}

export async function getPhotoUri(id) {
  const file = await FileSystem.getInfoAsync(path(id));
  return file.exists ? file.uri : null;
}

export async function copyPhoto(id) {
  const base64 = await FileSystem.readAsStringAsync(path(id), {
    encoding: FileSystem.EncodingType.Base64,
  });
  await FileSystem.writeAsStringAsync(path(id, true), base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
}
