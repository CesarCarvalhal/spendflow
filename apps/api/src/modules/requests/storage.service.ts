import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { Env } from '../../config/env.js';

/** Files on a disk. With more than one API instance this must become object storage. */
@Injectable()
export class StorageService {
  private readonly root: string;

  constructor(env: Env) {
    this.root = resolve(env.UPLOADS_DIR);
  }

  /** The key never contains anything the person wrote. */
  async save(tenantId: string, content: Buffer): Promise<string> {
    const key = `${tenantId}/${randomUUID()}`;
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, { flag: 'wx' });
    return key;
  }

  /** `null` if the file is gone, as happens when the disk of the server is not persistent. */
  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathOf(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  /** Every file of one company. */
  async removeAll(tenantId: string): Promise<void> {
    await rm(this.pathOf(tenantId), { recursive: true, force: true });
  }

  private pathOf(key: string): string {
    return resolve(this.root, key);
  }
}
