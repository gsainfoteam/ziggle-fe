/** @vitest-environment jsdom */
import type { PropsWithChildren } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const {
  patchMock,
  postMock,
  navigateMock,
  invalidateNoticeQueriesMock,
  toastMock,
  chooseDialogMock,
} = vi.hoisted(() => ({
  patchMock: vi.fn(),
  postMock: vi.fn(),
  navigateMock: vi.fn(),
  invalidateNoticeQueriesMock: vi.fn(),
  toastMock: {
    loading: vi.fn(),
    dismiss: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
  chooseDialogMock: vi.fn(),
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock('sonner', () => ({
  toast: toastMock,
}));
vi.mock('@/common/components', () => ({
  chooseDialog: chooseDialogMock,
}));
vi.mock('@/common/lib', () => ({
  api: { PATCH: patchMock, POST: postMock },
}));
vi.mock('@/features/notice/viewmodels', () => ({
  invalidateNoticeQueries: invalidateNoticeQueriesMock,
}));
vi.mock('../../models', () => ({
  ApiPaths: {
    NoticeController_updateNotice: '/notice/{id}',
    NoticeController_addForeignContent: '/notice/{id}/{contentIdx}/foreign',
    NoticeController_createAdditionalNotice: '/notice/{id}/additional',
  },
}));

import { useHandleNoticeEdit } from './use-handle-notice-edit';

const NOTICE_ID = 42;
const ORIGINAL_DEADLINE = '2026-05-01T00:00:00.000Z';
const UPDATED_DEADLINE = '2026-06-01T00:00:00.000Z';

const baseOriginalNotice = {
  content: '기존 한글 본문',
  enContent: 'Original English body',
  deadline: ORIGINAL_DEADLINE,
};

const renderUseHandleNoticeEdit = () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(() => useHandleNoticeEdit(), { wrapper });
  return { ...hook, client };
};

describe('useHandleNoticeEdit', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    patchMock.mockResolvedValue({ data: { id: NOTICE_ID } });
    postMock.mockResolvedValue({ data: { id: NOTICE_ID } });
    navigateMock.mockResolvedValue(undefined);
    invalidateNoticeQueriesMock.mockResolvedValue(undefined);
    toastMock.loading.mockReturnValue('loading-toast-id');
  });

  it('sends query.lang="ko" without body.lng when only Korean body is edited', async () => {
    const { result, client } = renderUseHandleNoticeEdit();

    await act(async () => {
      await result.current.mutateAsync({
        noticeId: NOTICE_ID,
        originalNotice: baseOriginalNotice,
        koreanBody: '수정된 한글 본문',
        englishBody: baseOriginalNotice.enContent,
        deadline: new Date(ORIGINAL_DEADLINE),
        hasTimedOut: false,
      });
    });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(patchMock).toHaveBeenNthCalledWith(1, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'ko' } },
      body: {
        deadline: ORIGINAL_DEADLINE,
        body: '수정된 한글 본문',
      },
    });
    expect(patchMock.mock.calls[0][1].body).not.toHaveProperty('lng');
    client.clear();
  });

  it('sends query.lang="en" without body.lng when only English body is edited', async () => {
    const { result, client } = renderUseHandleNoticeEdit();

    await act(async () => {
      await result.current.mutateAsync({
        noticeId: NOTICE_ID,
        originalNotice: baseOriginalNotice,
        koreanBody: baseOriginalNotice.content,
        englishBody: 'Updated English body',
        deadline: new Date(ORIGINAL_DEADLINE),
        hasTimedOut: false,
      });
    });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(patchMock).toHaveBeenNthCalledWith(1, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'en' } },
      body: {
        deadline: ORIGINAL_DEADLINE,
        body: 'Updated English body',
      },
    });
    expect(patchMock.mock.calls[0][1].body).not.toHaveProperty('lng');
    client.clear();
  });

  it('sends query.lang="ko" and query.lang="en" without body.lng when both bodies are edited', async () => {
    const { result, client } = renderUseHandleNoticeEdit();

    await act(async () => {
      await result.current.mutateAsync({
        noticeId: NOTICE_ID,
        originalNotice: baseOriginalNotice,
        koreanBody: '수정된 한글 본문',
        englishBody: 'Updated English body',
        deadline: new Date(ORIGINAL_DEADLINE),
        hasTimedOut: false,
      });
    });

    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock).toHaveBeenNthCalledWith(1, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'ko' } },
      body: {
        deadline: ORIGINAL_DEADLINE,
        body: '수정된 한글 본문',
      },
    });
    expect(patchMock).toHaveBeenNthCalledWith(2, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'en' } },
      body: {
        deadline: ORIGINAL_DEADLINE,
        body: 'Updated English body',
      },
    });
    for (const call of patchMock.mock.calls) {
      expect(call[1].body).not.toHaveProperty('lng');
    }
    client.clear();
  });

  it('sends query.lang="ko" and query.lang="en" without body.lng when only deadline is edited on a bilingual notice', async () => {
    const { result, client } = renderUseHandleNoticeEdit();

    await act(async () => {
      await result.current.mutateAsync({
        noticeId: NOTICE_ID,
        originalNotice: baseOriginalNotice,
        koreanBody: baseOriginalNotice.content,
        englishBody: baseOriginalNotice.enContent,
        deadline: new Date(UPDATED_DEADLINE),
        hasTimedOut: false,
      });
    });

    expect(patchMock).toHaveBeenCalledTimes(2);
    expect(patchMock).toHaveBeenNthCalledWith(1, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'ko' } },
      body: {
        deadline: UPDATED_DEADLINE,
        body: baseOriginalNotice.content,
      },
    });
    expect(patchMock).toHaveBeenNthCalledWith(2, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'en' } },
      body: {
        deadline: UPDATED_DEADLINE,
        body: baseOriginalNotice.enContent,
      },
    });
    for (const call of patchMock.mock.calls) {
      expect(call[1].body).not.toHaveProperty('lng');
    }
    client.clear();
  });

  it('sends only query.lang="ko" without body.lng when only deadline is edited on a Korean-only notice', async () => {
    const { result, client } = renderUseHandleNoticeEdit();

    await act(async () => {
      await result.current.mutateAsync({
        noticeId: NOTICE_ID,
        originalNotice: {
          content: baseOriginalNotice.content,
          deadline: ORIGINAL_DEADLINE,
        },
        koreanBody: baseOriginalNotice.content,
        deadline: new Date(UPDATED_DEADLINE),
        hasTimedOut: false,
      });
    });

    expect(patchMock).toHaveBeenCalledTimes(1);
    expect(patchMock).toHaveBeenNthCalledWith(1, '/notice/{id}', {
      params: { path: { id: NOTICE_ID }, query: { lang: 'ko' } },
      body: {
        deadline: UPDATED_DEADLINE,
        body: baseOriginalNotice.content,
      },
    });
    expect(patchMock.mock.calls[0][1].body).not.toHaveProperty('lng');
    client.clear();
  });
});
