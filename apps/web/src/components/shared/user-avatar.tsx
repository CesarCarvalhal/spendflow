import { Avatar, AvatarFallback } from '@/components/ui/avatar';

export function UserAvatar({ name }: { name: string }) {
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return (
    <Avatar aria-hidden>
      <AvatarFallback className="bg-secondary text-xs font-medium text-secondary-foreground">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}
