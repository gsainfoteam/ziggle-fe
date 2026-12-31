import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import dayjs from 'dayjs';

import { $api } from '@/common/lib';

import { ApiPaths, type CampusStatus } from '../models';
import { useAdminAccess } from './use-admin';

type CampusForm = {
  enabled: boolean;
  startsAt: string;
  emailIssuedAt: string;
};

// Use a common calendar for KST wall times so the browser's timezone never shifts a date.
const kstClock = (timestamp: string) => dayjs.utc(timestamp).add(9, 'hour');

const campusDate = (timestamp: string | null) =>
  timestamp ? kstClock(timestamp).format('YYYY-MM-DD') : '';

function previewTime(date: string, saved: string | null) {
  if (!date) return null;
  return saved && date === campusDate(saved)
    ? kstClock(saved)
    : dayjs.utc(new Date(date));
}

function toTimestamp(date: string, saved: string | null) {
  // Preserve the original time when the admin reverts a date or edits only the toggle.
  return saved && date === campusDate(saved) ? saved : date + 'T00:00:00+09:00';
}

function getStatus(
  policy: CampusStatus,
): 'unset' | 'paused' | 'active' | 'scheduled' | 'ended' {
  if (!policy.startsAt || !policy.endsAt) return 'unset';
  if (!policy.enabled) return 'paused';
  if (policy.acceptingNewSessions) return 'active';
  return dayjs().isBefore(policy.startsAt) ? 'scheduled' : 'ended';
}

export function useCampusAccess() {
  const [draft, setDraft] = useState<Partial<CampusForm>>({});
  const [warning, setWarning] = useState<'changed' | 'check_failed' | null>(
    null,
  );
  const client = useQueryClient();
  const { isAdmin } = useAdminAccess();
  const query = $api.useQuery(
    'get',
    ApiPaths.CampusAccessController_status,
    {},
    {
      enabled: isAdmin,
      retry: false,
      refetchInterval: 60_000,
    },
  );
  const mutation = $api.useMutation(
    'patch',
    ApiPaths.CampusAccessController_updatePolicy,
    {
      onSuccess: async (policy) => {
        const filter = {
          queryKey: ['get', ApiPaths.CampusAccessController_status],
        };
        await client.cancelQueries(filter);
        client.setQueriesData<CampusStatus>(
          filter,
          (previous) => previous && { ...previous, ...policy },
        );
        setDraft({});
      },
    },
  );
  const saved = query.data;
  const initial = saved && {
    enabled: saved.enabled,
    startsAt: campusDate(saved.startsAt),
    emailIssuedAt: campusDate(saved.emailIssuedAt),
  };
  const form = initial && { ...initial, ...draft };
  const change = (values: Partial<CampusForm>) => {
    setWarning(null);
    mutation.reset();
    setDraft((current) => {
      const next = { ...current, ...values };
      // A reverted field should follow subsequent policy refreshes.
      for (const key of ['enabled', 'startsAt', 'emailIssuedAt'] as const) {
        if (next[key] === initial?.[key]) delete next[key];
      }
      return next;
    });
  };
  const reset = () => {
    setWarning(null);
    mutation.reset();
    setDraft({});
  };
  const start = saved && form && previewTime(form.startsAt, saved.startsAt);
  const end =
    saved &&
    form &&
    previewTime(form.emailIssuedAt, saved.emailIssuedAt)?.add(7, 'day');
  const invalidWindow = Boolean(start && end && !start.isBefore(end));
  const dirty =
    initial &&
    form &&
    (initial.enabled !== form.enabled ||
      initial.startsAt !== form.startsAt ||
      initial.emailIssuedAt !== form.emailIssuedAt);
  const canSave = Boolean(
    isAdmin &&
    dirty &&
    !invalidWindow &&
    form?.startsAt &&
    form.emailIssuedAt &&
    !mutation.isPending,
  );
  const disabling = saved?.enabled && !form?.enabled;
  const save = async () => {
    if (!canSave || !form || !saved) return;
    if (disabling) {
      // Compare the policy from when the dialog opened, including the original times.
      setWarning(null);
      mutation.reset();
      const latest = await query.refetch();
      if (latest.isError || !latest.data) {
        setWarning('check_failed');
        return;
      }
      if (
        latest.data.enabled !== saved.enabled ||
        latest.data.startsAt !== saved.startsAt ||
        latest.data.emailIssuedAt !== saved.emailIssuedAt
      ) {
        setDraft({});
        setWarning('changed');
        return;
      }
    }
    mutation.mutate({
      body: {
        enabled: form.enabled,
        startsAt: toTimestamp(form.startsAt, saved.startsAt),
        emailIssuedAt: toTimestamp(form.emailIssuedAt, saved.emailIssuedAt),
      },
    });
  };
  return {
    isLoading: query.isLoading,
    refetch: query.refetch,
    status: saved && getStatus(saved),
    disabling,
    warning,
    form,
    change,
    reset,
    invalidWindow,
    endLabel: end?.format('YYYY-MM-DD HH:mm'),
    dirty,
    canSave,
    save,
    saving: mutation.isPending,
    success: mutation.isSuccess,
    error: mutation.error,
  };
}
