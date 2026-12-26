import { useState } from 'react';
import { FormDialog } from '@/components/shared/form-dialog';
import { NameDialog } from '@/components/shared/name-dialog';
import { Panel } from '@/components/shared/panel';
import { QueryState } from '@/components/shared/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCategories, useSaveCategory, useSetCategoryArchived } from '@/lib/api/hooks';
import type { Category } from '@/lib/api/types';

function SaveDialog({ category, onClose }: { category?: Category; onClose: () => void }) {
  const save = useSaveCategory(category?.id);
  return (
    <NameDialog
      title={category ? 'Cambiar el nombre' : 'Nueva categoría'}
      confirm={category ? 'Guardar' : 'Crear categoría'}
      name={category?.name}
      mutation={save}
      onSave={(name) => save.mutate(name, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}

function ArchiveDialog({ category, onClose }: { category: Category; onClose: () => void }) {
  const archive = useSetCategoryArchived(category.id);
  const { name, isArchived } = category;
  return (
    <FormDialog
      title={isArchived ? `Recuperar ${name}` : `Archivar ${name}`}
      description={
        isArchived
          ? 'Se podrá volver a elegir en las solicitudes nuevas.'
          : 'Dejará de poder elegirse. Las solicitudes que ya la usan no cambian.'
      }
      confirm={isArchived ? 'Recuperar' : 'Archivar'}
      mutation={archive}
      onSubmit={() => archive.mutate(!isArchived, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}

export function CategoriesSection() {
  const [open, setOpen] = useState<{ category?: Category; action: 'save' | 'archive' } | null>(
    null,
  );
  const close = () => setOpen(null);
  return (
    <Panel
      title="Categorías"
      flush
      action={
        <Button size="sm" onClick={() => setOpen({ action: 'save' })}>
          Nueva categoría
        </Button>
      }
    >
      <QueryState query={useCategories(true)}>
        {(items) => (
          <ul className="divide-y text-sm">
            {items.map((category) => (
              <li key={category.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5">
                <span className="flex min-w-0 flex-1 basis-40 items-center gap-2">
                  <span className="truncate">{category.name}</span>
                  {category.isArchived && <Badge variant="outline">Archivada</Badge>}
                </span>
                {!category.isArchived && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Cambiar el nombre de ${category.name}`}
                    onClick={() => setOpen({ category, action: 'save' })}
                  >
                    Renombrar
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${category.isArchived ? 'Recuperar' : 'Archivar'} ${category.name}`}
                  onClick={() => setOpen({ category, action: 'archive' })}
                >
                  {category.isArchived ? 'Recuperar' : 'Archivar'}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
      {open?.action === 'save' && <SaveDialog category={open.category} onClose={close} />}
      {open?.action === 'archive' && open.category && (
        <ArchiveDialog category={open.category} onClose={close} />
      )}
    </Panel>
  );
}
