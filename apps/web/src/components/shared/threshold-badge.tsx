import { TriangleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Budget } from '@/lib/api/types';

/** Nothing until the consumption reaches the first alert of the company. */
export function ThresholdBadge({ budget }: { budget: Budget }) {
  if (budget.reachedThreshold === null) return null;
  return (
    <Badge variant="outline" className="border-warning/30 bg-warning/10 text-warning">
      <TriangleAlert aria-hidden />
      Ha llegado al {budget.reachedThreshold} %
    </Badge>
  );
}
