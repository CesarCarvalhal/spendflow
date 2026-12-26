import { arrayMove } from '@dnd-kit/sortable';
import { ArrowRight } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { FormDialog } from '@/components/shared/form-dialog';
import { FormError } from '@/components/shared/form-error';
import { Panel } from '@/components/shared/panel';
import { SortableList } from '@/components/shared/sortable-list';
import { QueryState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  useApprovalRules,
  useDeleteApprovalRule,
  useReorderApprovalRules,
  useSaveApprovalRule,
} from '@/lib/api/hooks';
import type { ApprovalRule } from '@/lib/api/types';
import { STEP_LABELS } from '@/lib/labels';
import { describeRule, toRuleInput, toRuleValues } from './approval-rule-schema';
import { DecidersNotice } from './deciders-notice';

function RuleRow({ rule, handle }: { rule: ApprovalRule; handle?: ReactNode }) {
  const save = useSaveApprovalRule(rule.id);
  const remove = useDeleteApprovalRule(rule.id);
  const [isDeleting, setDeleting] = useState(false);
  const { name, isActive, isDefault } = rule;
  return (
    <div className="flex gap-2 py-4 pr-5 pl-3">
      {handle ?? <span className="size-8 shrink-0" />}
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
          <div className="min-w-0 flex-1 basis-52">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {name}
              {isDefault && <Badge variant="secondary">Por defecto</Badge>}
              {!isActive && <Badge variant="outline">Inactiva</Badge>}
            </p>
            <p className="text-xs text-muted-foreground">{describeRule(rule)}</p>
          </div>
          <div className="-ml-2.5 flex flex-wrap">
            <Button asChild variant="ghost" size="sm">
              <Link to={`/settings/approval-rules/${rule.id}`} aria-label={`Editar ${name}`}>
                Editar
              </Link>
            </Button>
            {!isDefault && (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={save.isPending}
                  aria-label={`${isActive ? 'Desactivar' : 'Activar'} ${name}`}
                  onClick={() =>
                    save.mutate(toRuleInput({ ...toRuleValues(rule), isActive: !isActive }))
                  }
                >
                  {isActive ? 'Desactivar' : 'Activar'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Borrar ${name}`}
                  onClick={() => setDeleting(true)}
                >
                  Borrar
                </Button>
              </>
            )}
          </div>
        </div>
        <ol className="flex flex-wrap items-center gap-2">
          {rule.steps.map(({ type, assignee }, index) => (
            <li key={index} className="flex items-center gap-2">
              {index > 0 && <ArrowRight aria-hidden className="size-3.5 text-muted-foreground" />}
              <Badge variant="outline">{assignee?.name ?? STEP_LABELS[type]}</Badge>
            </li>
          ))}
        </ol>
        <FormError error={save.error} />
      </div>
      {isDeleting && (
        <FormDialog
          title={`Borrar «${name}»`}
          description="Las solicitudes ya enviadas conservan sus pasos. No se puede deshacer: si solo quieres dejar de usarla, desactívala."
          confirm="Borrar"
          isDestructive
          mutation={remove}
          onSubmit={() => remove.mutate(undefined, { onSuccess: () => setDeleting(false) })}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  );
}

function RuleList({ rules }: { rules: ApprovalRule[] }) {
  const reorder = useReorderApprovalRules();
  const saved = rules.filter(({ isDefault }) => !isDefault);
  // While it is being saved, the list stays as the person left it.
  const order = reorder.isPending ? reorder.variables : null;
  const ordered = order ? order.flatMap((id) => saved.find((rule) => rule.id === id) ?? []) : saved;
  return (
    <>
      <SortableList
        items={ordered}
        labelOf={({ name }) => name}
        className="divide-y"
        onMove={(from, to) => {
          if (reorder.isPending) return;
          reorder.mutate(
            arrayMove(
              ordered.map(({ id }) => id),
              from,
              to,
            ),
          );
        }}
      >
        {(rule, handle) => <RuleRow rule={rule} handle={handle} />}
      </SortableList>
      {rules
        .filter(({ isDefault }) => isDefault)
        .map((rule) => (
          <div key={rule.id} className="border-t first:border-t-0">
            <RuleRow rule={rule} />
          </div>
        ))}
      {reorder.error && (
        <div className="border-t px-5 py-3">
          <FormError error={reorder.error} />
        </div>
      )}
    </>
  );
}

export function ApprovalRulesSection() {
  return (
    <div className="min-w-0 space-y-4">
      <DecidersNotice />
      <Panel
        title="Reglas de aprobación"
        flush
        action={
          <Button asChild size="sm">
            <Link to="/settings/approval-rules/new">Nueva regla</Link>
          </Button>
        }
      >
        <p className="border-b px-5 py-3 text-xs text-pretty text-muted-foreground">
          Se aplica la primera regla activa que coincida, de arriba abajo. Los cambios solo afectan
          a las solicitudes que se envíen a partir de ahora.
        </p>
        <QueryState query={useApprovalRules()}>{(rules) => <RuleList rules={rules} />}</QueryState>
      </Panel>
    </div>
  );
}
