import type { Demo } from '@/lib/api/types';

export type PersonKey = Demo['users'][number]['key'];
type ScenarioKey = Demo['scenarios'][number]['key'];
export type Progress = Pick<Demo['scenarios'][number], 'status' | 'approvedSteps'>;

/** What each person does here, which is not always their role: finance is a permission. */
export const PERSON_LABELS: Record<PersonKey, string> = {
  ana: 'Empleada',
  carlos: 'Responsable',
  marta: 'Finanzas',
  laura: 'Administradora',
};

interface Step {
  as: PersonKey;
  title: string;
  hint: string;
}

export interface Scenario {
  key: ScenarioKey;
  title: string;
  description: string;
  /** Missing when somebody has already sent the request. */
  send?: Step;
  approvals: Step[];
  outcome: string;
}

export const SCENARIOS: Scenario[] = [
  {
    key: 'laptop',
    title: 'Comprar un portátil de 1.400 €',
    description: 'De borrador a compra aprobada, con tres personas decidiendo.',
    send: {
      as: 'ana',
      title: 'Ana envía la solicitud',
      hint: 'Pulsa «Seguir editando», avanza hasta el resumen y envíala.',
    },
    approvals: [
      {
        as: 'carlos',
        title: 'Carlos aprueba',
        hint: 'Es responsable del equipo de Ana. Pulsa «Aprobar».',
      },
      {
        as: 'marta',
        title: 'Finanzas revisa',
        hint: 'Marta ve cuánto queda en el presupuesto antes de aprobar.',
      },
      {
        as: 'laura',
        title: 'Dirección da el visto bueno',
        hint: 'Las compras de más de 1.000 € necesitan también a Laura.',
      },
    ],
    outcome: 'Compra aprobada: 1.400 € quedan comprometidos en el presupuesto de Ingeniería.',
  },
  {
    key: 'taxi',
    title: 'Aprobar un gasto de viaje',
    description: 'Un taxi con su recibo. Es un importe pequeño y basta una aprobación.',
    approvals: [
      {
        as: 'carlos',
        title: 'Carlos revisa el recibo y aprueba',
        hint: 'Descarga el recibo si quieres verlo y pulsa «Aprobar».',
      },
    ],
    outcome: 'Gasto aprobado: 38,50 € ya cuentan como consumidos en Ingeniería.',
  },
  {
    key: 'trip',
    title: 'Corregir una solicitud devuelta',
    description: 'A Ana le han devuelto un viaje porque falta la factura del hotel.',
    send: {
      as: 'ana',
      title: 'Ana adjunta la factura y la reenvía',
      hint: 'Pulsa «Corregir y reenviar», adjunta la factura en «Detalles y documentos» y envíala.',
    },
    approvals: [
      {
        as: 'carlos',
        title: 'Carlos comprueba la factura y aprueba',
        hint: 'El historial conserva la devolución y su motivo.',
      },
    ],
    outcome: 'Gasto aprobado en la segunda ronda, con todo el historial guardado.',
  },
];

export const stepsOf = ({ send, approvals }: Scenario): Step[] =>
  send ? [send, ...approvals] : approvals;

/** How many steps are done. All of them also when a change of rules made it end sooner. */
export function countDone(scenario: Scenario, { status, approvedSteps }: Progress): number {
  if (status === 'APPROVED' || status === 'CLOSED') return stepsOf(scenario).length;
  if (status !== 'PENDING_APPROVAL') return 0;
  return (scenario.send ? 1 : 0) + approvedSteps;
}

/** Visitors can leave the path: reject, cancel, return or change the rules. */
export function nextStep(scenario: Scenario, progress: Progress): Step | 'finished' | 'stopped' {
  const { status } = progress;
  if (status === 'REJECTED' || status === 'CANCELLED') return 'stopped';
  if (status === 'APPROVED' || status === 'CLOSED') return 'finished';
  if (status === 'RETURNED' && scenario.key !== 'trip') {
    return {
      as: 'ana',
      title: 'Ana la corrige y la reenvía',
      hint: 'Se ha devuelto. Lee el motivo, cambia lo necesario y vuelve a enviarla.',
    };
  }
  return (
    stepsOf(scenario)[countDone(scenario, progress)] ?? {
      as: 'laura',
      title: 'Falta otra aprobación',
      hint: 'Has cambiado el recorrido. Laura, como administradora, puede decidir cualquier paso.',
    }
  );
}
