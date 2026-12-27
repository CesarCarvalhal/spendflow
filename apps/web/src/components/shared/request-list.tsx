import { Receipt, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { RequestSummary } from '@/lib/api/types';
import { formatDate, formatMoney, formatRequestNumber } from '@/lib/format';
import { TYPE_LABELS } from '@/lib/labels';
import { StatusBadge } from './status-badge';

const TYPE_ICONS = { PURCHASE: ShoppingBag, EXPENSE: Receipt };

/** Compact rows, for overviews and for every list on small screens. */
export function RequestRows({ requests }: { requests: RequestSummary[] }) {
  return (
    <ul className="divide-y">
      {requests.map((request) => {
        const Icon = TYPE_ICONS[request.type];
        return (
          <li key={request.id}>
            <Link
              to={`/requests/${request.id}`}
              className="flex items-start gap-3 px-5 py-3.5 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted"
            >
              <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex justify-between gap-3 text-sm font-medium">
                  <span className="truncate">{request.title}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(request.amountMinor)}</span>
                </span>
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <span className="truncate text-xs text-muted-foreground">
                    {request.requester.name} · {request.team.name} · {formatDate(request.createdAt)}
                  </span>
                  <StatusBadge status={request.status} currentStep={request.currentStep} />
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function RequestTable({ requests }: { requests: RequestSummary[] }) {
  return (
    <>
      <div className="xl:hidden">
        <RequestRows requests={requests} />
      </div>
      <div className="hidden xl:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent [&>th]:h-10 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
              <TableHead className="pl-5">Número</TableHead>
              <TableHead>Solicitud</TableHead>
              <TableHead>Solicitante</TableHead>
              <TableHead>Equipo</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="pr-5 text-right">Importe</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {requests.map((request) => (
              <TableRow key={request.id} className="relative [&>td]:py-3">
                <TableCell className="pl-5 text-muted-foreground tabular-nums">
                  {formatRequestNumber(request.number)}
                </TableCell>
                <TableCell className="max-w-72">
                  <Link
                    to={`/requests/${request.id}`}
                    className="block truncate font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                  >
                    {request.title}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {TYPE_LABELS[request.type]} · {request.category.name}
                  </span>
                </TableCell>
                <TableCell>{request.requester.name}</TableCell>
                <TableCell>{request.team.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {formatDate(request.createdAt)}
                </TableCell>
                <TableCell>
                  <StatusBadge status={request.status} currentStep={request.currentStep} />
                </TableCell>
                <TableCell className="pr-5 text-right font-medium tabular-nums">
                  {formatMoney(request.amountMinor)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
