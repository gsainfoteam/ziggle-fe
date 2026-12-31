import { useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import dayjs from 'dayjs';

import { $api } from '@/common/lib';

import { ApiPaths, type CampusStatus } from '../models';
import { useAdminAccess } from './use-admin';

export const campusDate = (timestamp: string | null) =>
  timestamp ? dayjs(timestamp).tz('Asia/Seoul').format('YYYY-MM-DD') : '';

export const campusMidnight = (date: string) =>
  date ? date + 'T00:00:00+09:00' : null;

type Draft = Partial<
  Pick<CampusStatus, 'enabled' | 'startsAt' | 'emailIssuedAt'>
>;

function getStatus(
  policy: CampusStatus,
): 'unset' | 'paused' | 'active' | 'scheduled' | 'ended' {
  if (!policy.startsAt || !policy.endsAt) return 'unset';
  if (!policy.enabled) return 'paused';
  if (policy.acceptingNewSessions) return 'active';
  return dayjs().isBefore(policy.startsAt) ? 'scheduled' : 'ended';
}

export function useCampusAccess() {
  const [draft, setDraft] = useState<Draft>({});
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
  const form = saved && { ...saved, ...draft };
  const change = (values: Draft) => {
    mutation.reset();
    setDraft((current) => {
      const next = { ...current, ...values };
      // Reverting a date should retain any original time of day from the API.
      for (const field of ['startsAt', 'emailIssuedAt'] as const) {
        if (
          saved &&
          next[field] !== undefined &&
          campusDate(next[field]) === campusDate(saved[field])
        ) {
          delete next[field];
        }
      }
      return next;
    });
  };
  const reset = () => {
    mutation.reset();
    setDraft({});
  };
  const end = form?.emailIssuedAt
    ? dayjs(form.emailIssuedAt).tz('Asia/Seoul').add(7, 'day')
    : null;
  const invalidWindow = Boolean(
    form?.startsAt && end && !dayjs(form.startsAt).isBefore(end),
  );
  const dirty =
    saved &&
    form &&
    (saved.enabled !== form.enabled ||
      campusDate(saved.startsAt) !== campusDate(form.startsAt) ||
      campusDate(saved.emailIssuedAt) !== campusDate(form.emailIssuedAt));
  const canSave = Boolean(
    isAdmin &&
    dirty &&
    !invalidWindow &&
    form?.startsAt &&
    form.emailIssuedAt &&
    !mutation.isPending,
  );
  const save = () => {
    if (!canSave || !form?.startsAt || !form.emailIssuedAt) return;
    const { enabled, startsAt, emailIssuedAt } = form;
    mutation.mutate({ body: { enabled, startsAt, emailIssuedAt } });
  };
  return {
    isLoading: query.isLoading,
    refetch: query.refetch,
    status: saved && getStatus(saved),
    disabling: saved?.enabled && !form?.enabled,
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
