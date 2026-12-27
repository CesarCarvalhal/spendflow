import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
  label = 'Paginación',
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  /** Needed when a page has more than one. */
  label?: string;
}) {
  const pages = Math.ceil(total / pageSize);
  return (
    <nav
      aria-label={label}
      className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm text-muted-foreground"
    >
      <span className="tabular-nums">
        {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} de {total}
      </span>
      {pages > 1 && (
        <span className="flex gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label="Página anterior"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Página siguiente"
            disabled={page >= pages}
            onClick={() => onChange(page + 1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </span>
      )}
    </nav>
  );
}
