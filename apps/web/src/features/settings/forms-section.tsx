import { useState } from 'react';
import { Link } from 'react-router';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useForms } from '@/lib/api/hooks';
import type { FormSummary } from '@/lib/api/types';
import { TYPE_LABELS } from '@/lib/labels';
import { CreateFormDialog, FormSettingsDialog } from './form-dialogs';

export function FormsSection() {
  const [open, setOpen] = useState<{ action: 'create' | 'settings'; form?: FormSummary } | null>(
    null,
  );
  const close = () => setOpen(null);
  return (
    <Panel
      title="Formularios"
      flush
      action={
        <Button size="sm" onClick={() => setOpen({ action: 'create' })}>
          Nuevo formulario
        </Button>
      }
    >
      <p className="border-b px-5 py-3 text-xs text-pretty text-muted-foreground">
        Los detalles que se piden en cada categoría, además de los datos principales.
      </p>
      <QueryState query={useForms()}>
        {(items) => (
          <ul className="divide-y">
            {items.map((form) => (
              <li key={form.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-52 space-y-1.5">
                  <p className="text-sm font-medium">{form.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {TYPE_LABELS[form.requestType]} · Versión {form.version} · {form.fieldCount}{' '}
                    {form.fieldCount === 1 ? 'campo' : 'campos'}
                  </p>
                  <div className="flex flex-wrap gap-1.5 empty:hidden">
                    {!form.isActive && <Badge variant="outline">Inactivo</Badge>}
                    {form.isDefault && <Badge variant="secondary">Por defecto</Badge>}
                    {form.categories.map(({ id, name }) => (
                      <Badge key={id} variant="outline">
                        {name}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="-ml-2.5 flex flex-wrap">
                  <Button asChild variant="ghost" size="sm">
                    <Link
                      to={`/settings/forms/${form.id}`}
                      aria-label={`Editar los campos de ${form.name}`}
                    >
                      Editar campos
                    </Link>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Ajustes de ${form.name}`}
                    onClick={() => setOpen({ action: 'settings', form })}
                  >
                    Ajustes
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Duplicar ${form.name}`}
                    onClick={() => setOpen({ action: 'create', form })}
                  >
                    Duplicar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {open?.action === 'create' && <CreateFormDialog source={open.form} onClose={close} />}
      {open?.action === 'settings' && open.form && (
        <FormSettingsDialog form={open.form} onClose={close} />
      )}
    </Panel>
  );
}
