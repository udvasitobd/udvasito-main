/**
 * The hospital slip photo (F-209, US-R13, VAL-12, Q-081) — loaded only when a family adds one, so the picker and the
 * image tools stay out of the start-up bundle. Picks a photo (the camera, or the gallery; on the web a file, which a
 * phone's browser also offers from its camera), checks it, shrinks it to 1600 px on its longest side as a JPEG of
 * quality 0.7, checks the result (at most 500 KB), sends it to a one-time upload address and keeps it as the
 * request's slip. Camera permission refused: the gallery opens instead.
 */
import type { Id } from '@convex/_generated/dataModel';
import { checkSlipPick, checkSlipResult, SLIP_JPEG_QUALITY, slipResize } from '@convex/rules/slips';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { errorMessage, type ErrorMessage } from '@/lib/errors';

export type SlipSource = 'camera' | 'library';

type Calls = {
  generateUploadUrl: (args: { requestId: Id<'requests'> }) => Promise<{ uploadUrl: string }>;
  attach: (args: { requestId: Id<'requests'>; storageId: Id<'_storage'> }) => Promise<null>;
};

const problem = (key: string): ErrorMessage => ({ code: 'ERR_VALIDATION', key });
const notSent: ErrorMessage = { code: 'ERR_INTERNAL', key: 'slips.notSent' };

async function pick(source: SlipSource) {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  if (source === 'camera' && (await ImagePicker.requestCameraPermissionsAsync()).granted) {
    return ImagePicker.launchCameraAsync(options);
  }
  return ImagePicker.launchImageLibraryAsync(options);
}

/** The web's JPEG from its base64 text: the page may not `fetch` a `blob:` address (CSP `connect-src`). */
function jpegFromBase64(base64: string): Blob {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) bytes[index] = text.charCodeAt(index);
  return new Blob([bytes], { type: 'image/jpeg' });
}

/**
 * The shrunk JPEG, or null when the photo can't be read (a HEIC photo in a browser that can't show it). On a phone the
 * photo is first drawn the way it is shown — a camera may store it on its side — so its longest side is measured
 * right; a browser's picker measures it that way already.
 */
async function shrink(asset: ImagePicker.ImagePickerAsset): Promise<Blob | null> {
  const refs: ImageRef[] = [];
  try {
    let source: string | ImageRef = asset.uri;
    let { width, height } = asset;
    if (Platform.OS !== 'web') {
      const shown = await ImageManipulator.manipulate(asset.uri).renderAsync();
      refs.push(shown);
      ({ width, height } = shown);
      source = shown;
    }
    const context = ImageManipulator.manipulate(source);
    const size = slipResize(width, height);
    if (size) context.resize(size);
    const image = await context.renderAsync();
    refs.push(image);
    const options = { compress: SLIP_JPEG_QUALITY, format: SaveFormat.JPEG };
    if (Platform.OS !== 'web') return await (await fetch((await image.saveAsync(options)).uri)).blob();
    const saved = await image.saveAsync({ ...options, base64: true });
    URL.revokeObjectURL(saved.uri);
    return saved.base64 ? jpegFromBase64(saved.base64) : null;
  } catch {
    return null;
  } finally {
    for (const ref of refs) ref.release();
  }
}

/** Sends a slip photo for the request: null once it is kept (or the person cancelled), else what to tell them. */
export async function sendSlip(
  source: SlipSource,
  requestId: Id<'requests'>,
  calls: Calls,
): Promise<ErrorMessage | null> {
  const picked = await pick(source);
  const asset = picked.canceled ? undefined : picked.assets[0];
  if (!asset) return null;
  const pickedCheck = checkSlipPick({
    mimeType: asset.mimeType ?? asset.file?.type ?? null,
    fileName: asset.fileName ?? asset.file?.name ?? null,
    size: asset.fileSize ?? asset.file?.size ?? null,
  });
  if (!pickedCheck.ok) return problem(pickedCheck.error.messageKey);
  const photo = await shrink(asset);
  if (!photo) return problem('validation.VAL-12.type');
  const resultCheck = checkSlipResult(photo.size);
  if (!resultCheck.ok) return problem(resultCheck.error.messageKey);
  try {
    const { uploadUrl } = await calls.generateUploadUrl({ requestId });
    const response = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: photo });
    if (!response.ok) return notSent;
    const { storageId } = (await response.json()) as { storageId: Id<'_storage'> };
    await calls.attach({ requestId, storageId });
    return null;
  } catch (error) {
    const message = errorMessage(error);
    return message.code === 'ERR_INTERNAL' ? notSent : message;
  }
}
