import { createFileRoute } from '@tanstack/react-router';

import { AdminCampusAccessFrame } from '@/features/admin';

export const Route = createFileRoute('/admin/campus-access')({
  component: AdminCampusAccessFrame,
});
