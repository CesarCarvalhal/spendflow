import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export const STEPS = ['Tipo y categoría', 'Datos', 'Detalles y documentos', 'Resumen'] as const;

/** Where the person is. Only the earlier steps can be opened: the next ones need these. */
export function StepList({ step, onSelect }: { step: number; onSelect: (step: number) => void }) {
  return (
    <nav aria-label="Pasos de la solicitud">
      <ol className="grid grid-cols-4 gap-2 md:gap-4">
        {STEPS.map((label, index) => {
          const isDone = index < step;
          return (
            <li
              key={label}
              aria-current={index === step ? 'step' : undefined}
              className={cn(
                'border-t-2 pt-2.5',
                index <= step ? 'border-primary' : 'border-border',
              )}
            >
              <button
                type="button"
                disabled={!isDone}
                onClick={() => onSelect(index)}
                className={cn(
                  'flex items-baseline gap-1.5 rounded text-left text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  index === step ? 'font-medium' : 'text-muted-foreground',
                  isDone && 'hover:text-foreground',
                )}
              >
                {isDone ? (
                  <Check
                    aria-label="Completado"
                    className="size-3.5 shrink-0 self-center text-success"
                  />
                ) : (
                  <span aria-hidden className="tabular-nums">
                    {index + 1}.
                  </span>
                )}
                <span className="max-md:sr-only">{label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p aria-hidden className="mt-3 text-sm text-muted-foreground md:hidden">
        Paso {step + 1} de {STEPS.length} · {STEPS[step]}
      </p>
    </nav>
  );
}
