import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Atomically replaces a JSON state file.
 * The temporary file is created beside the target so rename stays on one
 * filesystem; file contents and the parent directory are synchronously flushed.
 */
export function writeJsonFileAtomically(filePath: string, value: unknown): void {
  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    throw new TypeError('State file path must be a non-empty string.');
  }
  const serialized = JSON.stringify(value, null, 2);
  if (typeof serialized !== 'string') {
    throw new TypeError('State value could not be serialized as JSON.');
  }

  const target = path.resolve(filePath);
  const directory = path.dirname(target);
  const temporary = path.join(directory, '.' + path.basename(target) + '.' + process.pid + '.' + randomUUID() + '.tmp');
  let descriptor: number | undefined;
  let renamed = false;

  try {
    descriptor = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(descriptor, serialized, 'utf8');
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;

    fs.renameSync(temporary, target);
    renamed = true;

    // Persist the directory entry update where the platform supports it.
    let directoryDescriptor: number | undefined;
    try {
      directoryDescriptor = fs.openSync(directory, 'r');
      fs.fsyncSync(directoryDescriptor);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (!['EINVAL', 'ENOTSUP', 'EISDIR', 'EPERM'].includes(String(code))) throw error;
    } finally {
      if (directoryDescriptor !== undefined) fs.closeSync(directoryDescriptor);
    }
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
    if (!renamed) {
      try { fs.unlinkSync(temporary); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
}

/** Parse persisted JSON without silently substituting defaults after corruption. */
export function parsePersistedJson<T>(serialized: string, label = 'Persisted state'): T {
  let value: unknown;
  try {
    value = JSON.parse(serialized) as unknown;
  } catch (error) {
    throw new Error(label + ' contains invalid JSON; refusing to replace it with defaults.', { cause: error });
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + ' must contain a JSON object; refusing to replace it with defaults.');
  }
  return value as T;
}
