import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { devLog } from '@/utils/dev-logger';

/** Longest edge of a stored avatar. Small enough to keep in SQLite, big enough to look sharp. */
const AVATAR_MAX_SIZE = 512;
const AVATAR_QUALITY = 0.7;

export class MediaPermissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MediaPermissionError';
  }
}

export class MediaCancelledError extends Error {
  constructor() {
    super('cancelled');
    this.name = 'MediaCancelledError';
  }
}

/**
 * Turn a picked asset into a compact `data:image/jpeg;base64,...` string.
 *
 * Avatars are stored inline (locally, and mirrored to Supabase) so the app
 * never depends on a file that can be evicted from the cache. That only works
 * if the image is small, hence the resize + compress step. If the image
 * manipulator is unavailable on a platform, the picker's own base64 payload is
 * used instead of failing the whole flow.
 */
async function toDataUri(asset: ImagePicker.ImagePickerAsset): Promise<string> {
  try {
    const result = await manipulateAsync(asset.uri, [{ resize: { width: AVATAR_MAX_SIZE } }], {
      compress: AVATAR_QUALITY,
      format: SaveFormat.JPEG,
      base64: true,
    });
    if (result.base64) return `data:image/jpeg;base64,${result.base64}`;
  } catch (err) {
    devLog('media', `Avatar resize failed, falling back to original: ${err}`);
  }

  if (asset.base64) {
    const mime = asset.mimeType ?? 'image/jpeg';
    return `data:${mime};base64,${asset.base64}`;
  }

  throw new Error('Could not read the selected image');
}

/** Pick a photo from the device library and return it as a data URI. */
export async function pickAvatarImage(): Promise<string> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new MediaPermissionError('Photo library permission was denied');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    base64: true,
  });

  if (result.canceled || !result.assets?.[0]) throw new MediaCancelledError();
  return toDataUri(result.assets[0]);
}

/** Take a photo with the camera and return it as a data URI. */
export async function captureAvatarImage(): Promise<string> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new MediaPermissionError('Camera permission was denied');
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    base64: true,
  });

  if (result.canceled || !result.assets?.[0]) throw new MediaCancelledError();
  return toDataUri(result.assets[0]);
}
