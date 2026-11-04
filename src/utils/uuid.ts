import type { UUID } from '@/types';

let fallbackCounter = 0;

/**
 * Creates an RFC 4122 version 4 identifier without depending on a
 * browser-only crypto polyfill.
 */
export function createUuid(): UUID {
  const bytes = new Uint8Array(16);
  const cryptoApi = globalThis.crypto;

  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    // Some React Native runtimes do not expose Web Crypto. The timestamp and
    // counter prevent collisions between rapid saves; Math.random supplies
    // the remaining entropy. Record IDs are not security secrets.
    const timestamp = Date.now();
    const counter = fallbackCounter = (fallbackCounter + 1) >>> 0;
    for (let index = 0; index < bytes.length; index += 1) {
      const timeByte = Math.floor(timestamp / (256 ** (index % 6))) & 0xff;
      const counterByte = (counter >>> ((index % 4) * 8)) & 0xff;
      bytes[index] = Math.floor(Math.random() * 256) ^ timeByte ^ counterByte;
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as UUID;
}
