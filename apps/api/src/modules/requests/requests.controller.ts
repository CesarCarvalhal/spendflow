import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { AppError } from '../../common/errors.js';
import { ApiPageResponse, type Page, PageQuery } from '../../common/pagination.js';
import { Authenticated, RequirePermission } from '../auth/access.js';
import { CurrentUser, type Principal } from '../auth/principal.js';
import { ApprovalsService } from './approvals.service.js';
import { AttachmentsService, type UploadedDocument } from './attachments.service.js';
import { PurchasesService } from './purchases.service.js';
import { RequestWorkflowService } from './request-workflow.service.js';
import {
  CancelRequestDto,
  CreateCommentDto,
  CreateRequestDto,
  DecisionDto,
  RequestAttachmentDto,
  RequestCommentDto,
  RequestDetailDto,
  RequestEventDto,
  RequestsQuery,
  RequestSummaryDto,
  RequestVersionDto,
  UpdateRequestDto,
  UploadAttachmentDto,
} from './requests.dto.js';
import { RequestsService } from './requests.service.js';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

@ApiTags('requests')
@Controller('requests')
@RequirePermission('requests.create')
export class RequestsController {
  constructor(
    private readonly requests: RequestsService,
    private readonly workflow: RequestWorkflowService,
    private readonly approvals: ApprovalsService,
    private readonly purchases: PurchasesService,
    private readonly attachments: AttachmentsService,
  ) {}

  @Get()
  @Authenticated()
  @ApiPageResponse(RequestSummaryDto)
  list(
    @CurrentUser() user: Principal,
    @Query() query: RequestsQuery,
  ): Promise<Page<RequestSummaryDto>> {
    return this.requests.list(user, query);
  }

  @Post()
  @ApiCreatedResponse({ type: RequestDetailDto })
  async create(
    @CurrentUser() user: Principal,
    @Body() body: CreateRequestDto,
  ): Promise<RequestDetailDto> {
    return this.requests.get(user, await this.workflow.create(user, body));
  }

  @Get(':id')
  @Authenticated()
  @ApiOkResponse({ type: RequestDetailDto })
  get(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RequestDetailDto> {
    return this.requests.get(user, id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: RequestDetailDto })
  async update(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRequestDto,
  ): Promise<RequestDetailDto> {
    await this.workflow.update(user, id, body);
    return this.requests.get(user, id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @ApiOkResponse({ type: RequestDetailDto })
  async submit(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { version }: RequestVersionDto,
  ): Promise<RequestDetailDto> {
    await this.workflow.submit(user, id, version);
    return this.requests.get(user, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOkResponse({ type: RequestDetailDto })
  async cancel(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CancelRequestDto,
  ): Promise<RequestDetailDto> {
    await this.workflow.cancel(user, id, body);
    return this.requests.get(user, id);
  }

  @Post(':id/close')
  @RequirePermission('finance.review')
  @HttpCode(200)
  @ApiOkResponse({ type: RequestDetailDto })
  async close(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { version }: RequestVersionDto,
  ): Promise<RequestDetailDto> {
    await this.purchases.close(user, id, version);
    return this.requests.get(user, id);
  }

  @Post(':id/decisions')
  @RequirePermission('requests.decide', 'finance.review')
  @HttpCode(200)
  @ApiOkResponse({ type: RequestDetailDto })
  async decide(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecisionDto,
  ): Promise<RequestDetailDto> {
    await this.approvals.decide(user, id, body);
    return this.requests.get(user, id);
  }

  @Post(':id/comments')
  @Authenticated()
  @ApiCreatedResponse({ type: RequestCommentDto })
  comment(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { body }: CreateCommentDto,
  ): Promise<RequestCommentDto> {
    return this.approvals.comment(user, id, body);
  }

  @Get(':id/history')
  @Authenticated()
  @ApiPageResponse(RequestEventDto)
  history(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQuery,
  ): Promise<Page<RequestEventDto>> {
    return this.requests.history(user, id, query);
  }

  @Post(':id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_FILE_BYTES, fields: 1, fieldSize: 200 },
      // Names with accents arrive in UTF-8.
      defParamCharset: 'utf8',
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        fieldKey: { type: 'string', description: 'Key of the `FILE` field it answers.' },
      },
    },
  })
  @ApiCreatedResponse({ type: RequestAttachmentDto })
  addAttachment(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { fieldKey = undefined }: UploadAttachmentDto,
    @UploadedFile() file?: UploadedDocument,
  ): Promise<RequestAttachmentDto> {
    if (!file) {
      throw new AppError('VALIDATION_ERROR', 'The file is missing.', [
        { path: 'file', code: 'required' },
      ]);
    }
    return this.attachments.add(user, id, file, fieldKey ?? null);
  }

  /** Always as a download: a document must never run inside the page. */
  @Get(':id/attachments/:attachmentId')
  @Authenticated()
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @Header('Cache-Control', 'private, no-store')
  @ApiProduces('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  async download(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<StreamableFile> {
    const { attachment, content } = await this.attachments.open(user, id, attachmentId);
    return new StreamableFile(content, {
      type: attachment.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeRfc5987(attachment.fileName)}`,
      length: content.length,
    });
  }

  @Delete(':id/attachments/:attachmentId')
  @HttpCode(204)
  @ApiNoContentResponse()
  removeAttachment(
    @CurrentUser() user: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<void> {
    return this.attachments.remove(user, id, attachmentId);
  }
}

/** `encodeURIComponent` leaves some characters that the header does not admit. */
const encodeRfc5987 = (text: string) =>
  encodeURIComponent(text).replaceAll(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
