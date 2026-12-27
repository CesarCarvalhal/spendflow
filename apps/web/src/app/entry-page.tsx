import { LoginPage } from '@/features/auth/login-page';
import { DemoEntryPage } from '@/features/demo/demo-entry-page';
import { useConfig } from '@/lib/api/hooks';

/** Nobody has a password in the demo. */
export function EntryPage() {
  return useConfig().demoMode ? <DemoEntryPage /> : <LoginPage />;
}
