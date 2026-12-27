import { Building2, Check, ChevronsUpDown, LogOut, Menu, Search } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { UserAvatar } from '@/components/shared/user-avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useLogout, useSession, useSwitchOrganization } from '@/lib/api/hooks';
import { ROLE_LABELS } from '@/lib/labels';
import { Breadcrumbs } from './breadcrumbs';
import { Notifications } from './notifications';
import { SidebarContent } from './sidebar';

function SearchBox() {
  const navigate = useNavigate();
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get('search');
    if (typeof text === 'string' && text.trim()) {
      void navigate(`/requests?${new URLSearchParams({ search: text.trim() })}`);
    }
  };
  return (
    <form role="search" onSubmit={search} className="relative max-xl:hidden">
      <Search
        aria-hidden
        className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        name="search"
        aria-label="Buscar solicitudes"
        placeholder="Buscar solicitudes…"
        className="w-56 bg-background pl-8"
      />
    </form>
  );
}

function OrganizationMenu() {
  const { organization, organizations } = useSession();
  const switchOrganization = useSwitchOrganization();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label={`Empresa: ${organization.name}`}>
          <Building2 aria-hidden />
          <span className="max-w-40 truncate max-md:hidden">{organization.name}</span>
          <ChevronsUpDown aria-hidden className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>Tus empresas</DropdownMenuLabel>
        {organizations.map(({ id, name }) => (
          <DropdownMenuItem
            key={id}
            disabled={id === organization.id}
            onSelect={() => switchOrganization.mutate(id)}
          >
            <span className="flex-1 truncate">{name}</span>
            {id === organization.id && <Check aria-label="Empresa actual" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu() {
  const { user, role } = useSession();
  const logout = useLogout();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Cuenta de ${user.name}`}
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <UserAvatar name={user.name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel>
          <span className="block text-sm font-medium text-foreground">{user.name}</span>
          <span className="block truncate font-normal">{user.email}</span>
          <span className="block font-normal">{ROLE_LABELS[role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={logout.isPending} onSelect={() => logout.mutate()}>
          <LogOut aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Abrir menú" className="lg:hidden">
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" aria-describedby={undefined} className="w-64! gap-0 p-0">
        <SheetTitle className="sr-only">Menú</SheetTitle>
        <SidebarContent onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}

export function Header() {
  return (
    <div className="flex h-15 items-center gap-3 border-b bg-card px-4 md:px-6">
      <MobileMenu />
      <div className="min-w-0 flex-1">
        <Breadcrumbs />
      </div>
      <SearchBox />
      <OrganizationMenu />
      <Notifications />
      <UserMenu />
    </div>
  );
}
