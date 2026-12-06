import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request } from 'express';

const derive = promisify(scrypt);

export function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function newSession() {
  return randomBytes(32).toString('base64url');
}

export function sessionDigest(request: Request) {
  const token = /(?:^|;\s*)__Host-boba=([A-Za-z0-9_-]{43})(?:;|$)/.exec(
    request.get('cookie') ?? '',
  )?.[1];
  return token ? digest(token) : '';
}

function parsePasswordHash(encoded = '') {
  return /^([0-9a-f]{32}):([0-9a-f]{128})$/i.exec(encoded.trim());
}

export function isPasswordHash(encoded?: string) {
  return parsePasswordHash(encoded) !== null;
}

export async function verifyPassword(password: string, encoded?: string) {
  const match = parsePasswordHash(encoded);
  const salt = Buffer.from(match?.[1] ?? '0'.repeat(32), 'hex');
  const expected = Buffer.from(match?.[2] ?? '0'.repeat(128), 'hex');
  const actual = (await derive(password, salt, expected.length)) as Buffer;
  return timingSafeEqual(actual, expected) && Boolean(match);
}
