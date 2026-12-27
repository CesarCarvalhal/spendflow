import {
  type Announcements,
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const INSTRUCTIONS =
  'Pulsa espacio para coger el elemento, muévelo con las flechas y pulsa espacio para soltarlo, o escape para dejarlo donde estaba.';

function SortableItem({
  id,
  label,
  className,
  children,
}: {
  id: string;
  label: string;
  className?: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, attributes: { roleDescription: 'elemento ordenable' } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('bg-card', isDragging && 'relative z-10 shadow-lg', className)}
    >
      {children(
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Mover ${label}`}
          className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
        >
          <GripVertical aria-hidden className="size-4" />
        </button>,
      )}
    </li>
  );
}

/** A list that can be ordered with the mouse, a finger or the keyboard. */
export function SortableList<T extends { id: string }>({
  items,
  labelOf,
  onMove,
  className,
  itemClassName,
  children,
}: {
  items: readonly T[];
  labelOf: (item: T) => string;
  onMove: (from: number, to: number) => void;
  className?: string;
  itemClassName?: string;
  children: (item: T, handle: ReactNode, index: number) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const indexOf = (id: string | number) => items.findIndex((item) => item.id === id);
  const nameOf = (id: string | number) => {
    const item = items[indexOf(id)];
    return item ? labelOf(item) : '';
  };
  const place = (id: string | number) => `${indexOf(id) + 1} de ${items.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Has cogido ${nameOf(active.id)}, posición ${place(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} pasa a la posición ${place(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      `Has soltado ${nameOf(active.id)} en la posición ${place(over?.id ?? active.id)}.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} vuelve a su sitio.`,
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: INSTRUCTIONS } }}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) onMove(indexOf(active.id), indexOf(over.id));
      }}
    >
      <SortableContext items={items.map(({ id }) => id)} strategy={verticalListSortingStrategy}>
        <ol className={className}>
          {items.map((item, index) => (
            <SortableItem
              key={item.id}
              id={item.id}
              label={labelOf(item)}
              className={itemClassName}
            >
              {(handle) => children(item, handle, index)}
            </SortableItem>
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
