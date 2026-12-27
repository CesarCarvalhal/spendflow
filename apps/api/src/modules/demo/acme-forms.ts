import type { FormField } from '@spendflow/shared';
import type { RequestType } from '../../generated/prisma/enums.js';

type FieldSeed = Pick<FormField, 'key' | 'type' | 'label'> & Partial<FormField>;

const field = (seed: FieldSeed): FormField => ({
  description: null,
  required: false,
  defaultValue: null,
  options: null,
  validation: null,
  visibleWhen: null,
  ...seed,
});

export interface FormSeed {
  requestType: RequestType;
  category: 'travel' | 'software';
  name: string;
  fields: FormField[];
}

/** Between the two they use every type of field, and conditions of several kinds. */
export const SAMPLE_FORMS: FormSeed[] = [
  {
    requestType: 'EXPENSE',
    category: 'travel',
    name: 'Gasto de viaje',
    fields: [
      field({
        key: 'f_dest',
        type: 'TEXT',
        label: 'Destino',
        required: true,
        validation: { max: 80 },
      }),
      field({
        key: 'f_reason',
        type: 'SELECT',
        label: 'Motivo del viaje',
        required: true,
        options: [
          { key: 'client', label: 'Visita a un cliente' },
          { key: 'event', label: 'Evento o formación' },
          { key: 'internal', label: 'Reunión interna' },
        ],
      }),
      field({
        key: 'f_client',
        type: 'TEXT',
        label: 'Cliente',
        required: true,
        validation: { max: 120 },
        visibleWhen: { field: 'f_reason', operator: 'EQUALS', value: 'client' },
      }),
      field({ key: 'f_stay', type: 'BOOLEAN', label: 'Incluye alojamiento' }),
      field({
        key: 'f_nights',
        type: 'NUMBER',
        label: 'Noches',
        required: true,
        validation: { min: 1, max: 60 },
        visibleWhen: { field: 'f_stay', operator: 'EQUALS', value: true },
      }),
      field({
        key: 'f_receipt',
        type: 'FILE',
        label: 'Factura o recibo',
        description: 'Una foto en la que se lean la fecha y el importe es suficiente.',
        required: true,
        validation: { max: 3 },
      }),
    ],
  },
  {
    requestType: 'PURCHASE',
    category: 'software',
    name: 'Compra de software',
    fields: [
      field({
        key: 'f_seats',
        type: 'NUMBER',
        label: 'Número de licencias',
        required: true,
        defaultValue: 1,
        validation: { min: 1, max: 1000 },
      }),
      field({
        key: 'f_data',
        type: 'MULTI_SELECT',
        label: 'Datos que tratará',
        description: 'Marca todos los que correspondan.',
        options: [
          { key: 'personal', label: 'Datos personales' },
          { key: 'financial', label: 'Datos financieros' },
          { key: 'code', label: 'Código fuente' },
        ],
      }),
      field({
        key: 'f_privacy',
        type: 'TEXTAREA',
        label: 'Medidas de protección de datos',
        description: 'Dónde se guardan y quién tendrá acceso.',
        required: true,
        validation: { max: 1000 },
        visibleWhen: { field: 'f_data', operator: 'CONTAINS', value: 'personal' },
      }),
      field({ key: 'f_renews', type: 'BOOLEAN', label: 'Se renueva cada año' }),
      field({
        key: 'f_renewal',
        type: 'DATE',
        label: 'Fecha de renovación',
        required: true,
        visibleWhen: { field: 'f_renews', operator: 'EQUALS', value: true },
      }),
      field({
        key: 'f_renewal_cost',
        type: 'MONEY',
        label: 'Coste de la renovación',
        visibleWhen: { field: 'f_renews', operator: 'EQUALS', value: true },
      }),
    ],
  },
];
