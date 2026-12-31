import { useState } from 'react';

import { useTranslation } from 'react-i18next';

import { Button, Loading, Toggle, confirmDialog } from '@/common/components';

import { getAdminErrorStatus, useCampusAccess } from '../../viewmodels';

export function AdminCampusAccessFrame() {
  const { t } = useTranslation('admin');
  const {
    form,
    change,
    isLoading,
    refetch,
    invalidWindow,
    endLabel,
    dirty,
    status,
    disabling,
    warning,
    canSave,
    save,
    saving,
    success,
    error,
    reset,
  } = useCampusAccess();
  const [confirming, setConfirming] = useState(false);
  const busy = saving || confirming;
  const submit = async () => {
    if (!canSave || busy) return;
    if (!disabling) return save();

    setConfirming(true);
    try {
      const confirmed = await confirmDialog({
        title: t('campus.confirm_title'),
        description: t('campus.confirm_note'),
        confirmLabel: t('campus.stop'),
        destructive: true,
      });
      if (confirmed) await save();
    } finally {
      setConfirming(false);
    }
  };
  const errorStatus = getAdminErrorStatus(error);
  const statuses = {
    active: t('campus.status.active'),
    paused: t('campus.status.paused'),
    scheduled: t('campus.status.scheduled'),
    ended: t('campus.status.ended'),
    unset: t('campus.status.unset'),
  };

  if (isLoading) return <Loading />;
  if (!form || !status)
    return (
      <div className="space-y-4">
        <p role="alert">{t('fetch_error')}</p>
        <Button variant="outlined" onClick={() => void refetch()}>
          {t('retry')}
        </Button>
      </div>
    );

  return (
    <div className="max-w-2xl space-y-6 break-keep">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-semibold sm:text-2xl">
            {t('campus.title')}
          </h1>
          <span className="bg-secondary text-primary inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold sm:text-sm">
            <span
              className={
                status === 'active'
                  ? 'size-2 rounded-full bg-emerald-500'
                  : 'size-2 rounded-full bg-current'
              }
            />
            {t('campus.current')} · {statuses[status]}
          </span>
        </div>
        <p className="text-muted-foreground mt-2 text-sm">
          {t('campus.description')}
        </p>
      </header>
      <form
        className="border-border bg-background space-y-6 rounded-2xl border p-5 md:p-8"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">{t('campus.toggle')}</h2>
              <p className="text-muted-foreground mt-1 text-sm">
                {t('campus.hint')}
              </p>
            </div>
            <Toggle
              label={t('campus.toggle')}
              isSwitched={form.enabled}
              onSwitch={(event) => change({ enabled: event.target.checked })}
            />
          </div>
          <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            {(['startsAt', 'emailIssuedAt'] as const).map((field) => (
              <label key={field} className="block min-w-0 space-y-2">
                <span className="text-sm font-semibold">
                  {field === 'startsAt' ? t('campus.start') : t('campus.email')}
                </span>
                <input
                  type="date"
                  required
                  max="9999-12-31"
                  name={field}
                  aria-invalid={invalidWindow}
                  aria-describedby={invalidWindow ? 'campus-error' : undefined}
                  className="border-border focus:border-primary bg-background block min-h-12 w-full min-w-0 rounded-xl border px-3 text-base outline-none"
                  value={form[field]}
                  onChange={(event) => change({ [field]: event.target.value })}
                />
              </label>
            ))}
          </div>
          {invalidWindow && (
            <p role="alert" id="campus-error" className="text-sm text-red-500">
              {t('campus.invalid')}
            </p>
          )}
          <div className="bg-muted space-y-2 rounded-xl p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
              <span>{t('campus.end')}</span>
              <output className="text-primary tabular-nums">
                {endLabel ?? '—'}
              </output>
            </div>
            <p className="text-muted-foreground">{t('campus.grace')}</p>
          </div>
        </fieldset>
        {warning && (
          <p role="alert" className="text-sm text-red-500">
            {warning === 'changed'
              ? t('campus.changed')
              : t('campus.check_failed')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-500">
            {errorStatus === 403
              ? t('permissions.forbidden')
              : errorStatus === 401
                ? t('permissions.unauthorized')
                : t('campus.error')}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {success && (
            <p role="status" className="text-primary mr-auto text-sm">
              {t('campus.success')}
            </p>
          )}
          <Button
            type="button"
            variant="outlined"
            onClick={reset}
            disabled={!dirty || busy}
          >
            {t('campus.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={!canSave || busy}>
            {saving ? t('campus.saving') : t('campus.save')}
          </Button>
        </div>
      </form>
    </div>
  );
}
