import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';

function getMasterKeyBuffer(): Buffer {
  const hexKey = process.env.DB_CREDENTIALS_MASTER_KEY || '';
  if (!/^[0-9a-fA-F]{64}$/.test(hexKey)) {
    throw new Error(
      'DB_CREDENTIALS_MASTER_KEY deve conter exatamente 64 caracteres hexadecimais (32 bytes).',
    );
  }
  return Buffer.from(hexKey, 'hex');
}

export function encryptSecret(plainText: string): string {
  const key = getMasterKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Formato inválido de credencial criptografada.');
  }
  const [ivHex, authTagHex, dataHex] = parts;
  const key = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivHex, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function generateRandomPassword(length = 28): string {
  // Alphanumeric safe for PostgreSQL connection strings & SQL literals
  const chars =
    'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}
