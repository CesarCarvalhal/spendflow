import { type Type, applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type as ToType } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class PageQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @ToType(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page: number = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @ToType(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 25;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export const pageArgs = ({ page, pageSize }: PageQuery) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

export const toPage = <T>(items: T[], total: number, { page, pageSize }: PageQuery): Page<T> => ({
  items,
  page,
  pageSize,
  total,
});

/** Documents a page of `Item` with its own name, so the generated types stay readable. */
export function ApiPageResponse(Item: Type): MethodDecorator {
  class PageDto {
    @ApiProperty({ type: [Item] })
    items!: unknown[];

    @ApiProperty()
    page!: number;

    @ApiProperty()
    pageSize!: number;

    @ApiProperty()
    total!: number;
  }
  Object.defineProperty(PageDto, 'name', { value: `${Item.name.replace(/Dto$/, '')}PageDto` });
  return applyDecorators(ApiOkResponse({ type: PageDto }));
}
