import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Demo } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { countDone, nextStep, type Progress, type Scenario, SCENARIOS, stepsOf } from './scenarios';

function ScenarioCard({
  scenario,
  progress,
  onStart,
}: {
  scenario: Scenario;
  progress: Progress;
  onStart: () => void;
}) {
  const next = nextStep(scenario, progress);
  const done = countDone(scenario, progress);
  return (
    <li className="space-y-3 rounded-lg border p-4">
      <div className="space-y-1">
        <h3 className="font-medium">{scenario.title}</h3>
        <p className="text-pretty text-muted-foreground">{scenario.description}</p>
      </div>
      <ol className="space-y-1.5">
        {stepsOf(scenario).map(({ title }, index) => (
          <li key={title} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                'flex size-5 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums',
                index < done && 'border-success bg-success text-primary-foreground',
              )}
            >
              {index < done ? <Check className="size-3" /> : index + 1}
            </span>
            {title}
            {index < done && <span className="sr-only">(hecho)</span>}
          </li>
        ))}
      </ol>
      {next === 'finished' ? (
        <p className="font-medium text-success">Completado</p>
      ) : next === 'stopped' ? (
        <p className="text-muted-foreground">Ha terminado antes de tiempo. Restaura los datos.</p>
      ) : (
        <Button size="sm" onClick={onStart} aria-label={`Empezar: ${scenario.title}`}>
          {done > 0 ? 'Continuar' : 'Empezar'}
        </Button>
      )}
    </li>
  );
}

export function DemoGuide({
  demo,
  onStart,
  onClose,
}: {
  demo: Demo;
  onStart: (scenario: Scenario) => void;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>¿Qué quieres probar?</DialogTitle>
          <DialogDescription>
            Elige un recorrido y te diremos qué hacer en cada paso, o cierra esto y explora a tu
            aire. Arriba puedes cambiar de persona cuando quieras.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-3">
          {SCENARIOS.map((scenario) => {
            const progress = demo.scenarios.find(({ key }) => key === scenario.key);
            return (
              progress && (
                <ScenarioCard
                  key={scenario.key}
                  scenario={scenario}
                  progress={progress}
                  onStart={() => onStart(scenario)}
                />
              )
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          Tus cambios se guardan hasta el {formatDateTime(demo.expiresAt)}.
        </p>
      </DialogContent>
    </Dialog>
  );
}
