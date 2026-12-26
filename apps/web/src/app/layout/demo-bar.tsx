import { RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDemoUsers, useResetDemo, useSession, useSwitchDemoUser } from '@/lib/api/hooks';

export function DemoBar() {
  const { user } = useSession();
  const users = useDemoUsers();
  const switchUser = useSwitchDemoUser();
  const reset = useResetDemo();
  const navigate = useNavigate();
  const goHome = { onSuccess: () => void navigate('/') };
  return (
    <div className="flex h-11 items-center justify-between gap-3 border-b bg-primary px-4 text-sm text-primary-foreground md:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="max-sm:sr-only">Demo: estás viendo SpendFlow como</span>
        <Select value={user.id} onValueChange={(id) => switchUser.mutate(id, goHome)}>
          <SelectTrigger
            size="sm"
            aria-label="Cambiar de usuario de la demo"
            className="border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/15 [&_svg]:text-primary-foreground!"
          >
            <SelectValue>{user.name}</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper">
            {users.data?.map(({ id, name, description }) => (
              <SelectItem key={id} value={id}>
                {name} · {description}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={reset.isPending}
        onClick={() => reset.mutate(undefined, goHome)}
        className="hover:bg-primary-foreground/10 hover:text-primary-foreground"
      >
        <RotateCcw aria-hidden />
        <span className="max-sm:sr-only">Restaurar datos</span>
      </Button>
    </div>
  );
}
