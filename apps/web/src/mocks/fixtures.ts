import type { GrantablePermission, Role } from '@spendflow/shared';
import type { Ref, RequestStatus, RequestType, StepType } from '@/lib/api/types';

/** Dates are relative to today so the sample data never looks old. */
export function daysFromToday(days: number, hour = 10): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

export interface Member extends Ref {
  email: string;
  role: Role;
  status: 'INVITED' | 'ACTIVE' | 'DISABLED';
  granted: GrantablePermission[];
  teamIds: string[];
  managesTeamIds: string[];
}

interface RequestSeed {
  number: number;
  type: RequestType;
  status: RequestStatus;
  title: string;
  description: string;
  euros: number;
  requesterId: string;
  teamId: string;
  categoryId: string;
  supplier: string;
  daysAgo: number;
  /** Steps already approved, in order. */
  approvedSteps: number;
  comment?: string;
  purchaseNumber?: number;
  file?: string;
}

export interface OrganizationFixture extends Ref {
  members: Member[];
  teams: Ref[];
  categories: Ref[];
  budgets: { teamId: string; euros: number; monthlyEuros: Record<string, number[]> }[];
  requests: RequestSeed[];
  directorId: string | null;
}

export const DEMO_USERS = [
  { id: 'ana', description: 'Empleada' },
  { id: 'carlos', description: 'Responsable' },
  { id: 'marta', description: 'Finanzas' },
  { id: 'laura', description: 'Administradora' },
];

const member = (
  id: string,
  name: string,
  role: Role,
  teamIds: string[],
  extra: Partial<Member> = {},
): Member => ({
  id,
  name,
  email: `${id}@acme.example`,
  role,
  status: 'ACTIVE',
  granted: [],
  teamIds,
  managesTeamIds: [],
  ...extra,
});

const categories: Ref[] = [
  { id: 'hardware', name: 'Equipos informáticos' },
  { id: 'software', name: 'Software' },
  { id: 'travel', name: 'Viajes' },
  { id: 'training', name: 'Formación' },
  { id: 'office', name: 'Oficina' },
];

const acme: OrganizationFixture = {
  id: 'acme',
  name: 'Acme Technologies',
  directorId: 'laura',
  members: [
    member('ana', 'Ana García', 'EMPLOYEE', ['engineering']),
    member('carlos', 'Carlos Martínez', 'MANAGER', ['engineering', 'marketing'], {
      managesTeamIds: ['engineering', 'marketing'],
    }),
    member('laura', 'Laura Fernández', 'ADMIN', ['operations'], {
      managesTeamIds: ['operations'],
    }),
    member('marta', 'Marta Ruiz', 'EMPLOYEE', ['operations'], {
      granted: ['finance.review', 'budgets.manage'],
    }),
    member('diego', 'Diego Navarro', 'EMPLOYEE', ['engineering']),
    member('elena', 'Elena Soler', 'EMPLOYEE', ['marketing']),
    member('javier', 'Javier Ortega', 'EMPLOYEE', ['marketing', 'engineering']),
    member('lucia', 'Lucía Prieto', 'EMPLOYEE', ['operations'], { status: 'INVITED' }),
  ],
  teams: [
    { id: 'engineering', name: 'Ingeniería' },
    { id: 'marketing', name: 'Marketing' },
    { id: 'operations', name: 'Operaciones' },
  ],
  categories,
  // One value per previous month, oldest first. This month comes from the requests.
  budgets: [
    {
      teamId: 'engineering',
      euros: 48_000,
      monthlyEuros: {
        hardware: [3200, 1850, 4100, 900, 2600],
        software: [1240, 1240, 1390, 1390, 1520],
        training: [0, 780, 0, 1200, 0],
      },
    },
    {
      teamId: 'marketing',
      euros: 24_000,
      monthlyEuros: {
        software: [890, 890, 890, 960, 960],
        travel: [1400, 2100, 650, 3800, 2900],
        office: [320, 0, 410, 180, 260],
      },
    },
    {
      teamId: 'operations',
      euros: 15_000,
      monthlyEuros: {
        office: [1200, 980, 1100, 1340, 1010],
        travel: [0, 420, 0, 310, 0],
      },
    },
  ],
  requests: [
    {
      number: 128,
      type: 'PURCHASE',
      status: 'PENDING_APPROVAL',
      title: 'Portátil para desarrollo',
      description: 'El equipo actual tiene cinco años y ya no admite las herramientas de trabajo.',
      euros: 1400,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'hardware',
      supplier: 'TecnoSuministros',
      daysAgo: 1,
      approvedSteps: 0,
      file: 'presupuesto-portatil.pdf',
    },
    {
      number: 127,
      type: 'EXPENSE',
      status: 'RETURNED',
      title: 'Viaje a la conferencia de Valencia',
      description: 'Tren de ida y vuelta y una noche de hotel.',
      euros: 286.4,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'travel',
      supplier: 'Viajes Levante',
      daysAgo: 3,
      approvedSteps: 0,
      comment: 'Falta la factura del hotel. Adjúntala y vuelve a enviarlo, por favor.',
      file: 'billetes-tren.pdf',
    },
    {
      number: 126,
      type: 'PURCHASE',
      status: 'PENDING_APPROVAL',
      title: 'Campaña de vídeo de primavera',
      description: 'Producción de tres piezas cortas para redes sociales.',
      euros: 3200,
      requesterId: 'elena',
      teamId: 'marketing',
      categoryId: 'software',
      supplier: 'Estudio Marea',
      daysAgo: 4,
      approvedSteps: 1,
    },
    {
      number: 125,
      type: 'EXPENSE',
      status: 'PENDING_APPROVAL',
      title: 'Comida con cliente',
      description: 'Reunión de seguimiento con cuatro asistentes.',
      euros: 142.8,
      requesterId: 'javier',
      teamId: 'marketing',
      categoryId: 'travel',
      supplier: 'Restaurante Orillamar',
      daysAgo: 4,
      approvedSteps: 0,
      file: 'ticket.jpg',
    },
    {
      number: 124,
      type: 'PURCHASE',
      status: 'APPROVED',
      title: 'Licencias de diseño',
      description: 'Renovación anual para seis personas.',
      euros: 864,
      requesterId: 'diego',
      teamId: 'engineering',
      categoryId: 'software',
      supplier: 'Pixelcraft',
      daysAgo: 8,
      approvedSteps: 2,
    },
    {
      number: 123,
      type: 'PURCHASE',
      status: 'APPROVED',
      title: 'Dos monitores de 27 pulgadas',
      description: 'Para los puestos nuevos de la segunda planta.',
      euros: 620,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'hardware',
      supplier: 'TecnoSuministros',
      daysAgo: 11,
      approvedSteps: 2,
    },
    {
      number: 122,
      type: 'EXPENSE',
      status: 'PENDING_APPROVAL',
      title: 'Taxi al aeropuerto',
      description: 'Desplazamiento para la visita a la oficina de Lisboa.',
      euros: 38.5,
      requesterId: 'diego',
      teamId: 'engineering',
      categoryId: 'travel',
      supplier: 'Radio Taxi',
      daysAgo: 12,
      approvedSteps: 0,
    },
    {
      number: 121,
      type: 'EXPENSE',
      status: 'APPROVED',
      title: 'Curso de accesibilidad web',
      description: 'Inscripción individual con certificado.',
      euros: 240,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'training',
      supplier: 'Aula Abierta',
      daysAgo: 14,
      approvedSteps: 1,
      file: 'factura-curso.pdf',
    },
    {
      number: 120,
      type: 'PURCHASE',
      status: 'REJECTED',
      title: 'Silla ergonómica premium',
      description: 'Cambio de la silla actual por un modelo superior.',
      euros: 980,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'office',
      supplier: 'Mobiliario Norte',
      daysAgo: 16,
      approvedSteps: 0,
      comment: 'Hay sillas nuevas en el almacén. Pide una a Operaciones.',
    },
    {
      number: 119,
      type: 'EXPENSE',
      status: 'APPROVED',
      title: 'Hotel en Lisboa',
      description: 'Dos noches durante la visita al cliente.',
      euros: 412,
      requesterId: 'elena',
      teamId: 'marketing',
      categoryId: 'travel',
      supplier: 'Hotel Alfama',
      daysAgo: 18,
      approvedSteps: 2,
    },
    {
      number: 118,
      type: 'PURCHASE',
      status: 'PENDING_APPROVAL',
      title: 'Material de oficina trimestral',
      description: 'Papel, tóner y consumibles.',
      euros: 540,
      requesterId: 'marta',
      teamId: 'operations',
      categoryId: 'office',
      supplier: 'Papelería Central',
      daysAgo: 20,
      approvedSteps: 0,
    },
    {
      number: 117,
      type: 'PURCHASE',
      status: 'CLOSED',
      title: 'Suscripción a herramienta de analítica',
      description: 'Plan de equipo, facturación anual.',
      euros: 960,
      requesterId: 'javier',
      teamId: 'marketing',
      categoryId: 'software',
      supplier: 'Datamira',
      daysAgo: 24,
      approvedSteps: 2,
    },
    {
      number: 116,
      type: 'EXPENSE',
      status: 'APPROVED',
      title: 'Factura de la herramienta de analítica',
      description: 'Pago anual del plan de equipo.',
      euros: 948,
      requesterId: 'javier',
      teamId: 'marketing',
      categoryId: 'software',
      supplier: 'Datamira',
      daysAgo: 25,
      approvedSteps: 2,
      purchaseNumber: 117,
    },
    {
      number: 115,
      type: 'PURCHASE',
      status: 'CANCELLED',
      title: 'Teclado mecánico',
      description: 'Ya no es necesario.',
      euros: 129,
      requesterId: 'diego',
      teamId: 'engineering',
      categoryId: 'hardware',
      supplier: 'TecnoSuministros',
      daysAgo: 26,
      approvedSteps: 0,
    },
    {
      number: 114,
      type: 'PURCHASE',
      status: 'DRAFT',
      title: 'Auriculares con cancelación de ruido',
      description: 'Comparando modelos.',
      euros: 189,
      requesterId: 'ana',
      teamId: 'engineering',
      categoryId: 'hardware',
      supplier: '',
      daysAgo: 27,
      approvedSteps: 0,
    },
    {
      number: 113,
      type: 'EXPENSE',
      status: 'PENDING_APPROVAL',
      title: 'Formación en negociación',
      description: 'Taller presencial de dos días.',
      euros: 690,
      requesterId: 'elena',
      teamId: 'marketing',
      categoryId: 'training',
      supplier: 'Escuela Diálogo',
      daysAgo: 28,
      approvedSteps: 1,
      file: 'factura-taller.pdf',
    },
  ],
};

/** A second company, to show that role, permissions and data change with it. */
const nebula: OrganizationFixture = {
  id: 'nebula',
  name: 'Estudio Nébula',
  directorId: null,
  members: [
    member('laura', 'Laura Fernández', 'EMPLOYEE', ['design'], {
      email: 'laura@nebula.example',
    }),
    member('pablo', 'Pablo Vidal', 'ADMIN', ['design'], {
      email: 'pablo@nebula.example',
      managesTeamIds: ['design'],
    }),
  ],
  teams: [{ id: 'design', name: 'Diseño' }],
  categories,
  budgets: [
    { teamId: 'design', euros: 6000, monthlyEuros: { software: [210, 210, 240, 240, 240] } },
  ],
  requests: [],
};

export const ORGANIZATIONS: OrganizationFixture[] = [acme, nebula];

/** Highest threshold first: the first rule below the amount applies. */
export const APPROVAL_RULES: { name: string; aboveEuros: number | null; steps: StepType[] }[] = [
  {
    name: 'Más de 1.000 €',
    aboveEuros: 1000,
    steps: ['TEAM_MANAGER', 'FINANCE', 'SPECIFIC_USER'],
  },
  { name: 'Más de 300 €', aboveEuros: 300, steps: ['TEAM_MANAGER', 'FINANCE'] },
  { name: 'Regla por defecto', aboveEuros: null, steps: ['TEAM_MANAGER'] },
];
