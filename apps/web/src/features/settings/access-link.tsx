import { useState } from 'react';
import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useConfig } from '@/lib/api/hooks';

/** The API shows the link only once, and nobody else sends it. */
export function AccessLink({ link, name }: { link: string; name: string }) {
  const { demoMode } = useConfig();
  const [isCopied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
  };
  return (
    <FormField
      id="access-link"
      label={`Enlace para ${name}`}
      hint={
        demoMode
          ? 'Así lo verías en una empresa real. En la demo el enlace no se puede usar.'
          : 'Envíaselo tú: solo se muestra ahora y sirve una vez.'
      }
    >
      <div className="flex gap-2">
        <Input
          id="access-link"
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
          aria-describedby="access-link-message"
        />
        <Button type="button" variant="outline" onClick={() => void copy()}>
          <span role="status">{isCopied ? 'Copiado' : 'Copiar'}</span>
        </Button>
      </div>
    </FormField>
  );
}
