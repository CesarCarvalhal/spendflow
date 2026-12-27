import { useEffect, useRef, useState } from 'react';
import { type FieldPath, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { Panel } from '@/components/shared/panel';
import { Button } from '@/components/ui/button';
import { ApiError, hasCode } from '@/lib/api/client';
import { errorMessage } from '@/lib/api/error-message';
import { useConfig, useSaveRequest, useSubmitRequest, useSession } from '@/lib/api/hooks';
import type { RequestDetail, RequestType } from '@/lib/api/types';
import { AttachmentField } from './attachments';
import { CustomFields } from './custom-fields';
import { toInputs } from '@/lib/field-values';
import { STEPS, StepList } from './form-steps';
import { MainFields, TypeAndCategory } from './main-fields';
import { BudgetImpact, RequestData } from './request-data';
import {
  checkRequest,
  countFiles,
  type RequestErrors,
  type RequestFormContext,
  type RequestFormValues,
  requestResolver,
  serverErrors,
  toFormValues,
} from './request-schema';

const MAIN_FIELDS = [
  'title',
  'amount',
  'spendDate',
  'supplier',
  'teamId',
  'purchaseId',
  'description',
] as const;

/** The draft is created on the way, so the form continues in its own address. */
export interface FormLocationState {
  step: number;
}

const stepOf = (path: string): number =>
  path === 'categoryId' ? 0 : path.startsWith('customValues.') ? 2 : 1;

/**
 * Each step is saved when it is left, so files have a draft to go to and nothing is lost.
 * The last one shows what the server saved, not what the browser remembers.
 */
export function RequestForm({
  type,
  onTypeChange,
  request,
  initialStep = 0,
}: {
  type: RequestType;
  onTypeChange?: (type: RequestType) => void;
  request: RequestDetail | null;
  initialStep?: number;
}) {
  const { teams } = useSession();
  const { maxFiles, maxFileMb } = useConfig();
  const navigate = useNavigate();
  const save = useSaveRequest();
  const send = useSubmitRequest();
  const [step, setStep] = useState(initialStep);
  const [hasNewForm, setNewForm] = useState(false);
  const heading = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);

  const fields = request?.formVersion.fields ?? [];
  const context: RequestFormContext = {
    type,
    fields,
    fileCounts: countFiles(request?.attachments ?? []),
  };
  const form = useForm<RequestFormValues, RequestFormContext>({
    mode: 'onTouched',
    resolver: requestResolver,
    context,
    defaultValues: toFormValues(request, teams.length === 1 ? (teams[0]?.id ?? '') : ''),
  });
  const isBusy = save.isPending || send.isPending;

  useEffect(() => {
    // Whoever does not see the screen must notice that it changed.
    if (!isFirstRender.current) heading.current?.focus();
    isFirstRender.current = false;
  }, [step]);

  const showErrors = (errors: RequestErrors) => {
    const paths = Object.keys(errors) as FieldPath<RequestFormValues>[];
    const target = Math.min(...paths.map(stepOf));
    setStep(target);
    paths.forEach((path) => form.setError(path, { type: 'custom', message: errors[path] }));
  };

  const showFailure = (error: unknown) => {
    if (error instanceof ApiError && error.fields.length > 0) showErrors(serverErrors(error));
  };

  /** Null when there was something to correct; the message is already on the screen. */
  const store = async (): Promise<RequestDetail | null> => {
    send.reset();
    const { errors, input } = checkRequest(form.getValues(), context, false);
    if (!input) {
      showErrors(errors);
      return null;
    }
    try {
      const saved = await save.mutateAsync({ request, input });
      const { id, fields: savedFields } = saved.formVersion;
      if (id !== request?.formVersion.id) {
        form.setValue('customValues', toInputs(savedFields, saved.customValues));
        form.clearErrors('customValues');
      }
      return saved;
    } catch (error) {
      showFailure(error);
      return null;
    }
  };

  const next = async () => {
    const names: FieldPath<RequestFormValues>[] =
      step === 0
        ? ['categoryId']
        : step === 1
          ? [...MAIN_FIELDS]
          : fields.map(({ key }) => `customValues.${key}` as const);
    setNewForm(false);
    if (names.length > 0 && !(await form.trigger(names, { shouldFocus: true }))) return;
    // Without a title there is nothing to save yet.
    const saved = step === 0 ? null : await store();
    if (step > 0 && !saved) return;
    if (saved && !request) {
      const state: FormLocationState = { step: step + 1 };
      void navigate(`/requests/${saved.id}/edit`, { replace: true, state });
    } else {
      setStep(step + 1);
    }
  };

  const saveAndExit = async () => {
    const saved = await store();
    if (saved) void navigate(`/requests/${saved.id}`);
  };

  const submit = async (draft: RequestDetail) => {
    const { errors } = checkRequest(form.getValues(), context, true);
    if (Object.keys(errors).length > 0) {
      showErrors(errors);
      return;
    }
    try {
      const { id } = await send.mutateAsync(draft);
      void navigate(`/requests/${id}`);
    } catch (error) {
      if (hasCode(error, 'FORM_OUTDATED')) {
        // Saving moves the draft to the version in force and keeps the answers that fit.
        if (await store()) {
          setNewForm(true);
          setStep(2);
        }
      } else {
        showFailure(error);
      }
    }
  };

  const failure = save.error ?? send.error;
  const isFieldFailure = failure instanceof ApiError && failure.fields.length > 0;
  const isLast = step === STEPS.length - 1;
  const fileFields = new Set(fields.filter((field) => field.type === 'FILE').map(({ key }) => key));
  const looseFiles = (request?.attachments ?? []).filter(
    ({ fieldKey }) => !fieldKey || !fileFields.has(fieldKey),
  );

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (isBusy) return;
        void (isLast && request ? submit(request) : next());
      }}
      className="space-y-6"
    >
      <StepList step={step} onSelect={setStep} />
      <div
        ref={heading}
        tabIndex={-1}
        role="group"
        aria-label={`Paso ${step + 1} de ${STEPS.length}: ${STEPS[step]}`}
        className="space-y-4 outline-none"
      >
        {hasNewForm && step === 2 && (
          <p
            role="alert"
            className="rounded-xl border border-warning/30 bg-warning/8 px-5 py-4 text-sm"
          >
            El formulario ha cambiado desde que lo empezaste. Hemos conservado lo que encaja: revisa
            estos datos y vuelve a enviarlo.
          </p>
        )}
        {step === 0 && (
          <Panel title="¿Qué necesitas?">
            <TypeAndCategory
              form={form}
              type={type}
              onTypeChange={onTypeChange}
              request={request}
            />
          </Panel>
        )}
        {step === 1 && (
          <Panel title="Datos principales">
            <MainFields form={form} type={type} request={request} />
          </Panel>
        )}
        {step === 2 && request && (
          <>
            {fields.length > 0 && (
              <Panel title={`Detalles · ${request.category.name}`}>
                <CustomFields
                  request={request}
                  control={form.control}
                  errors={form.formState.errors}
                  clearErrors={form.clearErrors}
                />
              </Panel>
            )}
            <Panel
              title={fileFields.size > 0 ? 'Otros documentos (opcional)' : 'Documentos (opcional)'}
            >
              <AttachmentField
                requestId={request.id}
                fieldKey={null}
                files={looseFiles}
                maxFiles={maxFiles - (request.attachments.length - looseFiles.length)}
                label="Adjuntar documentos"
              />
              <p className="mt-3 text-xs text-muted-foreground">
                PDF, JPG, PNG o WebP. Hasta {maxFiles} archivos de {maxFileMb} MB por solicitud.
              </p>
            </Panel>
          </>
        )}
        {isLast && request && (
          <div className="grid items-start gap-4 lg:grid-cols-[1.8fr_1fr]">
            <div className="min-w-0 space-y-4">
              <RequestData request={request} />
            </div>
            <BudgetImpact request={request} />
          </div>
        )}
      </div>
      {failure && !isFieldFailure && !hasCode(failure, 'FORM_OUTDATED') && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(failure)}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {step > 0 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isBusy}
            onClick={() => setStep(step - 1)}
          >
            Atrás
          </Button>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {step > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              disabled={isBusy}
              onClick={() => void saveAndExit()}
            >
              Guardar y salir
            </Button>
          )}
          <Button type="submit" size="lg" disabled={isBusy}>
            {send.isPending
              ? 'Enviando…'
              : save.isPending
                ? 'Guardando…'
                : isLast
                  ? 'Enviar a aprobación'
                  : 'Continuar'}
          </Button>
        </div>
      </div>
    </form>
  );
}
