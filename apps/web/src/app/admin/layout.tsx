import { redirect } from 'next/navigation';
import { isAdmin, isDemoMode } from '@/lib/admin-auth';
import { AdminShell } from '@/components/admin/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  if (!admin && !isDemoMode()) redirect('/'); // demo: se ve el panel; sus APIs siguen protegidas
  return <AdminShell>{children}</AdminShell>;
}
