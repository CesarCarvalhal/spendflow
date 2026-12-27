import { Compass, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { FormDialog } from '@/components/shared/form-dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { errorMessage } from '@/lib/api/error-message';
import {
  SAMPLE_INVOICE_URL,
  useDemo,
  useResetDemo,
  useSession,
  useSwitchDemoUser,
} from '@/lib/api/hooks';
import type { Demo } from '@/lib/api/types';
import { DemoGuide } from './demo-guide';
import {
  countDone,
  nextStep,
  PERSON_LABELS,
  type PersonKey,
  type Scenario,
  SCENARIOS,
  stepsOf,
} from './scenarios';

/** Changing person loads the page again, so the guide remembers here where the visitor was. */
const SCENARIO_STORAGE = 'demo-scenario';
const WELCOMED_STORAGE = 'demo-welcomed';

/** Goes to a page as one of the people, loading everything again only if it is another one. */
function useActAs(demo: Demo) {
  const { user } = useSession();
  const navigate = useNavigate();
  const switchUser = useSwitchDemoUser();
  const actAs = (key: PersonKey, to: string) => {
    const target = demo.users.find((person) => person.key === key);
    if (target?.id === user.id) void navigate(to);
    else if (target) switchUser.mutate({ userId: target.id, to });
  };
  return { actAs, switchUser };
}

function CurrentStep({
  demo,
  scenario,
  onGo,
  onClose,
}: {
  demo: Demo;
  scenario: Scenario;
  onGo: (as: PersonKey, to: string) => void;
  onClose: () => void;
}) {
  const { user } = useSession();
  const { pathname } = useLocation();
  const progress = demo.scenarios.find(({ key }) => key === scenario.key);
  if (!progress) return null;

  const step = nextStep(scenario, progress);
  const path = `/requests/${progress.requestId}`;
  const isOver = typeof step === 'string';
  const person = isOver ? undefined : demo.users.find(({ key }) => key === step.as);
  const isThere = person?.id === user.id && pathname.startsWith(path);
  const total = stepsOf(scenario).length;
  const position = Math.min(countDone(scenario, progress) + 1, total);
  return (
    <section
      aria-label="Paso de la guía"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-primary-foreground/15 px-4 py-2 md:px-6"
    >
      <p role="status" className="min-w-0 flex-1 basis-64 text-pretty">
        <span className="font-medium">
          {step === 'finished'
            ? 'Recorrido completado. '
            : step === 'stopped'
              ? 'Este recorrido ha terminado antes de tiempo. '
              : !isOver && `Paso ${position} de ${total}: ${step.title}. `}
        </span>
        <span className="text-primary-foreground/80">
          {step === 'finished'
            ? scenario.outcome
            : step === 'stopped'
              ? 'Restaura los datos para repetirlo.'
              : !isOver &&
                (person ? step.hint : 'Esa persona está desactivada. Restaura los datos.')}
        </span>{' '}
        {scenario.key === 'trip' && progress.status === 'RETURNED' && (
          <a
            href={SAMPLE_INVOICE_URL}
            download
            className="font-medium underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            Descargar factura de ejemplo
          </a>
        )}
      </p>
      {step === 'finished' && (
        <Button asChild size="sm" variant="secondary">
          <Link to="/budgets">Ver presupuestos</Link>
        </Button>
      )}
      {!isOver && person && !isThere && (
        <Button size="sm" variant="secondary" onClick={() => onGo(step.as, path)}>
          {person.id === user.id ? 'Ir a la solicitud' : `Seguir como ${person.name.split(' ')[0]}`}
        </Button>
      )}
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Dejar la guía"
        onClick={onClose}
        className="hover:bg-primary-foreground/15 hover:text-primary-foreground"
      >
        <X aria-hidden />
      </Button>
    </section>
  );
}

function ResetDialog({ onClose }: { onClose: () => void }) {
  const reset = useResetDemo();
  return (
    <FormDialog
      title="Restaurar los datos"
      description="Acme Technologies volverá a estar como al principio. Se pierde todo lo que hayas hecho."
      confirm="Restaurar"
      mutation={reset}
      onSubmit={() => {
        sessionStorage.removeItem(SCENARIO_STORAGE);
        reset.mutate();
      }}
      onClose={onClose}
    />
  );
}

/** Always visible in the demo: who the visitor is, what comes next and how to start again. */
export function DemoBar() {
  const demo = useDemo().data;
  return demo ? <LoadedBar demo={demo} /> : <div className="h-11 bg-primary" />;
}

function LoadedBar({ demo }: { demo: Demo }) {
  const { user } = useSession();
  const { actAs, switchUser } = useActAs(demo);
  const [dialog, setDialog] = useState<'guide' | 'reset' | null>(() =>
    sessionStorage.getItem(WELCOMED_STORAGE) ? null : 'guide',
  );
  const [active, setActive] = useState(() => sessionStorage.getItem(SCENARIO_STORAGE));
  const scenario = SCENARIOS.find(({ key }) => key === active);

  const follow = (key: string | null) => {
    if (key) sessionStorage.setItem(SCENARIO_STORAGE, key);
    else sessionStorage.removeItem(SCENARIO_STORAGE);
    setActive(key);
  };
  const closeDialog = () => {
    sessionStorage.setItem(WELCOMED_STORAGE, 'true');
    setDialog(null);
  };
  const start = (chosen: Scenario) => {
    const progress = demo.scenarios.find(({ key }) => key === chosen.key);
    if (!progress) return;
    closeDialog();
    follow(chosen.key);
    const step = nextStep(chosen, progress);
    if (typeof step !== 'string') actAs(step.as, `/requests/${progress.requestId}`);
  };

  return (
    <div role="region" aria-label="Demo" className="bg-primary text-sm text-primary-foreground">
      <div className="flex items-center gap-2 px-4 py-1.5 md:px-6">
        <span id="demo-user" className="max-sm:sr-only">
          Demo · Estás como
        </span>
        <Select
          value={user.id}
          disabled={switchUser.isPending}
          onValueChange={(userId) => switchUser.mutate({ userId, to: '/' })}
        >
          <SelectTrigger
            size="sm"
            aria-label="Cambiar de persona"
            className="min-w-0 border-primary-foreground/30 bg-primary-foreground/10 [&_svg]:text-primary-foreground!"
          >
            <SelectValue placeholder={user.name} />
          </SelectTrigger>
          <SelectContent position="popper">
            {demo.users.map(({ id, key, name }) => (
              <SelectItem key={id} value={id}>
                {name} · {PERSON_LABELS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex shrink-0 gap-1">
          {(
            [
              ['guide', 'Guía', Compass],
              ['reset', 'Restaurar', RotateCcw],
            ] as const
          ).map(([name, label, Icon]) => (
            <Button
              key={name}
              size="sm"
              variant="ghost"
              onClick={() => setDialog(name)}
              className="hover:bg-primary-foreground/15 hover:text-primary-foreground"
            >
              <Icon aria-hidden />
              <span className="max-sm:sr-only">{label}</span>
            </Button>
          ))}
        </div>
      </div>
      {switchUser.isError && (
        <p role="alert" className="px-4 pb-2 md:px-6">
          {errorMessage(switchUser.error)}
        </p>
      )}
      {scenario && (
        <CurrentStep demo={demo} scenario={scenario} onGo={actAs} onClose={() => follow(null)} />
      )}
      {dialog === 'guide' && <DemoGuide demo={demo} onStart={start} onClose={closeDialog} />}
      {dialog === 'reset' && <ResetDialog onClose={closeDialog} />}
    </div>
  );
}
