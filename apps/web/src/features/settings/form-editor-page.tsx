import { arrayMove } from '@dnd-kit/sortable';
import { checkFormDefinition, FIELD_TYPES, MAX_FIELDS } from '@spendflow/shared';
import {
  AlignLeft,
  Calendar,
  ChevronDown,
  CircleAlert,
  Euro,
  FileText,
  Hash,
  List,
  ListChecks,
  type LucideIcon,
  Paperclip,
  Plus,
  SquareCheck,
  Trash2,
  Type,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useBlocker, useParams } from 'react-router';
import { FormDialog } from '@/components/shared/form-dialog';
import { FormError } from '@/components/shared/form-error';
import { Notice } from '@/components/shared/notice';
import { PageHeader } from '@/components/shared/page-header';
import { Panel } from '@/components/shared/panel';
import { SortableList } from '@/components/shared/sortable-list';
import { DetailState, EmptyState, QueryState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { hasCode } from '@/lib/api/client';
import { useCurrentFormVersion, useForms, usePublishForm } from '@/lib/api/hooks';
import type { FormSummary, FormVersion } from '@/lib/api/types';
import { FIELD_TYPE_LABELS, TYPE_LABELS } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { FieldEditor } from './field-editor';
import { FormSettingsDialog } from './form-dialogs';
import {
  conditionSources,
  type DraftField,
  fromDraft,
  groupIssues,
  newField,
  toDraft,
} from './form-draft';
import { FormPreview } from './form-preview';

const TYPE_ICONS: Record<DraftField['type'], LucideIcon> = {
  TEXT: Type,
  TEXTAREA: AlignLeft,
  NUMBER: Hash,
  MONEY: Euro,
  DATE: Calendar,
  SELECT: List,
  MULTI_SELECT: ListChecks,
  BOOLEAN: SquareCheck,
  FILE: Paperclip,
};

function FieldCard({
  field,
  handle,
  isOpen,
  hasError,
  onToggle,
  onRemove,
  children,
}: {
  field: DraftField;
  handle: ReactNode;
  isOpen: boolean;
  hasError: boolean;
  onToggle: () => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const Icon = TYPE_ICONS[field.type];
  const name = field.label || 'Sin etiqueta';
  return (
    <>
      <div className="flex items-center gap-1 p-2">
        {handle}
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-left text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 py-1">
            <span className={cn('block truncate font-medium', !field.label && 'italic')}>
              {name}
            </span>
            <span className="block text-xs text-muted-foreground">
              {FIELD_TYPE_LABELS[field.type]}
              {field.visibleWhen && ' · Con condición'}
            </span>
          </span>
          {hasError && (
            <CircleAlert aria-label="Hay algo que corregir" className="size-4 text-destructive" />
          )}
          {field.required && (
            <Badge variant="secondary" className="max-sm:hidden">
              Obligatorio
            </Badge>
          )}
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              isOpen && 'rotate-180',
            )}
          />
        </button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Quitar ${name}`}
          onClick={onRemove}
        >
          <Trash2 />
        </Button>
      </div>
      {isOpen && <div className="border-t p-4 sm:p-5">{children}</div>}
    </>
  );
}

function AddField({ isFull, onAdd }: { isFull: boolean; onAdd: (field: DraftField) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" disabled={isFull}>
          <Plus /> Añadir campo
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {FIELD_TYPES.map((type) => {
          const Icon = TYPE_ICONS[type];
          return (
            <DropdownMenuItem key={type} onSelect={() => onAdd(newField(type))}>
              <Icon /> {FIELD_TYPE_LABELS[type]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Closing the tab or going to another screen would lose what is not published. */
function LeaveGuard({ isDirty }: { isDirty: boolean }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);
  if (blocker.state !== 'blocked') return null;
  return (
    <FormDialog
      title="Tienes cambios sin publicar"
      description="Si sales ahora se perderán."
      confirm="Salir sin publicar"
      isDestructive
      mutation={{ isPending: false, error: null }}
      onSubmit={() => blocker.proceed()}
      onClose={() => blocker.reset()}
    />
  );
}

function Editor({
  form,
  version,
  onReload,
}: {
  form: FormSummary;
  version: FormVersion;
  /** Throws away the draft and starts again from what is published now. */
  onReload: () => void;
}) {
  const publish = usePublishForm(form.id);
  // Kept from the start: if somebody else publishes, this draft is still based on the old one.
  const [base, setBase] = useState(version);
  const [draft, setDraft] = useState(() => toDraft(version.fields));
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [showsErrors, setShowsErrors] = useState(false);
  const [isEditingSettings, setEditingSettings] = useState(false);

  const definition = fromDraft(draft);
  const { fields, issues } = checkFormDefinition(definition);
  const errors = groupIssues(showsErrors ? issues : []);
  const isDirty = JSON.stringify(draft) !== JSON.stringify(toDraft(base.fields));
  const isOutdated = hasCode(publish.error, 'VERSION_CONFLICT');

  const change = (next: DraftField[]) => {
    publish.reset();
    setDraft(next);
  };
  const add = (field: DraftField) => {
    change([...draft, field]);
    setOpenKey(field.key);
  };
  const submit = () => {
    const [firstIndex] = groupIssues(issues).fields.keys();
    setShowsErrors(issues.length > 0);
    if (firstIndex !== undefined) setOpenKey(draft[firstIndex]?.key ?? null);
    if (issues.length > 0) return;
    publish.mutate(
      { baseVersion: base.version, fields },
      {
        onSuccess: (published) => {
          setBase(published);
          setDraft(toDraft(published.fields));
          setOpenKey(null);
        },
      },
    );
  };

  return (
    <>
      <LeaveGuard isDirty={isDirty} />
      <PageHeader
        title={form.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {TYPE_LABELS[form.requestType]} · Versión {base.version}
            {form.isDefault && <Badge variant="secondary">Por defecto</Badge>}
            {!form.isActive && <Badge variant="outline">Inactivo</Badge>}
            {isDirty && <Badge variant="outline">Cambios sin publicar</Badge>}
          </span>
        }
        actions={
          <>
            <Button variant="outline" size="lg" onClick={() => setEditingSettings(true)}>
              Ajustes
            </Button>
            <Button size="lg" disabled={!isDirty || publish.isPending} onClick={submit}>
              {publish.isPending ? 'Publicando…' : 'Publicar'}
            </Button>
          </>
        }
      />
      <div role="status" className="space-y-3 empty:hidden">
        {publish.isSuccess && !isDirty && (
          <p className="rounded-lg border border-success/30 bg-success/10 p-3 text-sm">
            Versión {base.version} publicada. Las solicitudes ya enviadas conservan la suya.
          </p>
        )}
        {showsErrors && issues.length > 0 && (
          <p className="text-sm text-destructive">
            {errors.form ?? 'Corrige los campos marcados antes de publicar.'}
          </p>
        )}
      </div>
      {isOutdated ? (
        <Notice>
          <p>
            Alguien ha publicado otra versión mientras editabas, así que la tuya no se ha guardado.
            Cárgala y repite tus cambios sobre ella.
          </p>
          <Button variant="outline" className="mt-3" onClick={onReload}>
            Descartar y cargar la nueva
          </Button>
        </Notice>
      ) : (
        <FormError error={publish.error} />
      )}
      {!form.isActive && (
        <Notice>
          Está inactivo: nadie lo verá hasta que lo actives y elijas sus categorías en Ajustes.
        </Notice>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Campos">
          {draft.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Todavía no tiene campos"
              description="Añade los detalles que quieras pedir en estas solicitudes."
              action={<AddField isFull={false} onAdd={add} />}
            />
          ) : (
            <>
              <SortableList
                items={draft}
                labelOf={({ label }) => label || 'el campo sin etiqueta'}
                onMove={(from, to) => change(arrayMove(draft, from, to))}
                className="space-y-2"
                itemClassName="rounded-lg border"
              >
                {(field, handle, index) => (
                  <FieldCard
                    field={field}
                    handle={handle}
                    isOpen={openKey === field.key}
                    hasError={errors.fields.has(index)}
                    onToggle={() => setOpenKey(openKey === field.key ? null : field.key)}
                    onRemove={() => change(draft.filter(({ key }) => key !== field.key))}
                  >
                    <FieldEditor
                      field={field}
                      errors={errors.fields.get(index) ?? {}}
                      sources={conditionSources(draft, index)}
                      onChange={(changes) =>
                        change(
                          draft.map((item) =>
                            item.key === field.key ? { ...item, ...changes } : item,
                          ),
                        )
                      }
                    />
                  </FieldCard>
                )}
              </SortableList>
              <div className="mt-3">
                <AddField isFull={draft.length >= MAX_FIELDS} onAdd={add} />
              </div>
            </>
          )}
        </Panel>
        <Panel title="Vista previa" className="xl:sticky xl:top-20">
          <FormPreview fields={definition} />
        </Panel>
      </div>
      {isEditingSettings && (
        <FormSettingsDialog form={form} onClose={() => setEditingSettings(false)} />
      )}
    </>
  );
}

export function FormEditorPage() {
  const { id = '' } = useParams();
  const forms = useForms();
  const version = useCurrentFormVersion(id);
  const [attempt, setAttempt] = useState(0);
  const reload = async () => {
    await version.refetch();
    setAttempt(attempt + 1);
  };
  return (
    <DetailState
      query={version}
      icon={FileText}
      title="No encontramos este formulario"
      back={{ to: '/settings/forms', label: 'Ver formularios' }}
    >
      {(current) => (
        <QueryState query={forms}>
          {(items) => {
            const form = items.find((item) => item.id === id);
            return (
              form &&
              current && (
                <Editor
                  key={`${id}-${attempt}`}
                  form={form}
                  version={current}
                  onReload={() => void reload()}
                />
              )
            );
          }}
        </QueryState>
      )}
    </DetailState>
  );
}
