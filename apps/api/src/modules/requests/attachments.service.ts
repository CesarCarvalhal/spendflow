import { Injectable, Logger } from '@nestjs/common';
import { type FormField, maxFilesOf } from '@spendflow/shared';
import { AppError, notFound } from '../../common/errors.js';
import { attachmentLimits, Env } from '../../config/env.js';
import { TenantDb, type TenantTx } from '../../database/tenant-db.js';
import type { Attachment } from '../../generated/prisma/client.js';
import type { Principal } from '../auth/principal.js';
import { detectMimeType } from './file-type.js';
import { assertCan, lockVisibleRequest, visibleRequests } from './request-access.js';
import type { RequestAttachmentDto } from './requests.dto.js';
import { StorageService } from './storage.service.js';

export interface UploadedDocument {
  originalname: string;
  buffer: Buffer;
}

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  private readonly limits: ReturnType<typeof attachmentLimits>;

  constructor(
    private readonly db: TenantDb,
    private readonly storage: StorageService,
    env: Env,
  ) {
    this.limits = attachmentLimits(env);
  }

  async add(
    user: Principal,
    requestId: string,
    file: UploadedDocument,
    fieldKey: string | null,
  ): Promise<RequestAttachmentDto> {
    const { tenantId, userId } = user;
    if (file.buffer.length > this.limits.maxFileMb * 1024 * 1024) {
      throw new AppError('FILE_TOO_LARGE', 'The file is too large.');
    }
    const fileName = toSafeName(file.originalname);
    const mimeType = detectMimeType(fileName, file.buffer);
    if (!mimeType) {
      throw new AppError('UNSUPPORTED_FILE_TYPE', 'Only PDF, JPG, PNG and WebP are admitted.');
    }
    // First without the file, so a rejected upload never touches the disk.
    await this.db.run(tenantId, (tx) => this.assertFits(tx, user, requestId, fieldKey));

    // No files inside a transaction. If the row fails, the file goes away.
    const storageKey = await this.storage.save(tenantId, file.buffer);
    try {
      return await this.db.run(tenantId, async (tx) => {
        await this.assertFits(tx, user, requestId, fieldKey);
        const attachment = await tx.attachment.create({
          data: {
            tenantId,
            requestId,
            uploadedById: userId,
            fieldKey,
            fileName,
            storageKey,
            mimeType,
            sizeBytes: file.buffer.length,
          },
        });
        return toDto(attachment);
      });
    } catch (error) {
      await this.removeFile(storageKey);
      throw error;
    }
  }

  /** Whoever can see the request can open its documents. */
  async open(
    user: Principal,
    requestId: string,
    id: string,
  ): Promise<{ attachment: Attachment; content: Buffer }> {
    const { tenantId } = user;
    const attachment = await this.db.run(tenantId, (tx) =>
      tx.attachment.findFirst({
        where: { tenantId, id, requestId, request: visibleRequests(user) },
      }),
    );
    if (!attachment) throw notFound();
    const content = await this.storage.read(attachment.storageKey);
    if (!content) {
      this.logger.warn({ message: 'Missing file', storageKey: attachment.storageKey });
      throw notFound();
    }
    return { attachment, content };
  }

  async remove(user: Principal, requestId: string, id: string): Promise<void> {
    const { tenantId } = user;
    const storageKey = await this.db.run(tenantId, async (tx) => {
      assertCan(user, 'edit', await lockVisibleRequest(tx, user, requestId));
      const attachment = await tx.attachment.findFirst({ where: { tenantId, id, requestId } });
      if (!attachment) throw notFound();
      await tx.attachment.delete({ where: { id } });
      return attachment.storageKey;
    });
    await this.removeFile(storageKey);
  }

  private async assertFits(
    tx: TenantTx,
    user: Principal,
    requestId: string,
    fieldKey: string | null,
  ): Promise<void> {
    const { tenantId } = user;
    const request = await lockVisibleRequest(tx, user, requestId);
    assertCan(user, 'edit', request);
    const attached = await tx.attachment.findMany({
      where: { tenantId, requestId },
      select: { fieldKey: true },
    });
    const { maxFiles } = this.limits;
    let limit = maxFiles;
    if (fieldKey !== null) {
      const { fields } = await tx.formVersion.findUniqueOrThrow({
        where: { tenantId_id: { tenantId, id: request.formVersionId } },
      });
      const field = (fields as unknown as FormField[]).find(
        ({ key, type }) => key === fieldKey && type === 'FILE',
      );
      if (!field) throw invalid('fieldKey', 'unknown');
      limit = maxFilesOf(field);
    }
    const inField = attached.filter((file) => file.fieldKey === fieldKey).length;
    if (attached.length >= maxFiles || (fieldKey !== null && inField >= limit)) {
      throw invalid('file', 'max');
    }
  }

  /** A file without a row is harmless, so failing to delete it does not break the request. */
  private async removeFile(storageKey: string): Promise<void> {
    try {
      await this.storage.remove(storageKey);
    } catch (error) {
      this.logger.warn({ message: 'Orphan file', storageKey, reason: String(error) });
    }
  }
}

const invalid = (path: string, code: string) =>
  new AppError('VALIDATION_ERROR', 'The file cannot be attached.', [{ path, code }]);

const toDto = ({ id, fieldKey, fileName, mimeType, sizeBytes }: Attachment) => ({
  id,
  fieldKey,
  fileName,
  mimeType,
  sizeBytes,
});

/** Some browsers send the whole path. Control characters would break the download header. */
function toSafeName(original: string): string {
  const name = (original.split(/[\\/]/).at(-1) ?? '').replaceAll(/\p{Cc}/gu, '').trim();
  const dot = name.lastIndexOf('.');
  return dot < 0 ? name.slice(0, 150) : name.slice(0, dot).slice(0, 140) + name.slice(dot);
}
