import { Download, Paperclip, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/api/error-message';
import {
  attachmentUrl,
  useConfig,
  useRemoveAttachment,
  useUploadAttachment,
} from '@/lib/api/hooks';
import type { Attachment } from '@/lib/api/types';
import { formatFileSize } from '@/lib/format';

const EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

/** Avoids sending what the API is going to reject. */
function fileProblem({ name, size }: File, maxMb: number): string | null {
  if (!EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension))) {
    return 'Solo se admiten PDF, JPG, PNG y WebP.';
  }
  return size > maxMb * 1024 * 1024 ? `Cada archivo puede ocupar hasta ${maxMb} MB.` : null;
}

export function AttachmentLinks({ requestId, files }: { requestId: string; files: Attachment[] }) {
  return (
    <ul className="space-y-1">
      {files.map(({ id, fileName, sizeBytes }) => (
        <li key={id}>
          <a
            href={attachmentUrl(requestId, id)}
            download={fileName}
            className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Paperclip aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{fileName}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatFileSize(sizeBytes)}
            </span>
            <Download aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Files go up as soon as they are chosen: the draft already exists. */
export function AttachmentField({
  id,
  requestId,
  fieldKey,
  files,
  maxFiles,
  label,
  onChange,
}: {
  id?: string;
  requestId: string;
  fieldKey: string | null;
  files: Attachment[];
  maxFiles: number;
  label: string;
  onChange?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const problemsId = useId();
  const { maxFileMb } = useConfig();
  const [problems, setProblems] = useState<string[]>([]);
  const upload = useUploadAttachment(requestId, fieldKey);
  const remove = useRemoveAttachment(requestId);

  const addFiles = async (list: FileList | null) => {
    const chosen = Array.from(list ?? []);
    if (input.current) input.current.value = '';
    const room = maxFiles - files.length;
    const found = chosen.length > room ? [`Solo caben ${maxFiles} en total.`] : [];
    setProblems(found);
    for (const file of chosen.slice(0, room)) {
      const problem =
        fileProblem(file, maxFileMb) ??
        (await upload.mutateAsync(file).then(() => null, errorMessage));
      if (problem) found.push(`${file.name}: ${problem}`);
      setProblems([...found]);
    }
    onChange?.();
  };

  return (
    <div className="space-y-3">
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-sm"
            >
              <Paperclip aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatFileSize(file.sizeBytes)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Quitar ${file.fileName}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(file.id)}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        multiple={maxFiles > 1}
        hidden
        aria-label={label}
        accept={EXTENSIONS.join(',')}
        onChange={(event) => void addFiles(event.target.files)}
      />
      <Button
        id={id}
        type="button"
        variant="outline"
        aria-describedby={problemsId}
        disabled={upload.isPending || files.length >= maxFiles}
        onClick={() => input.current?.click()}
      >
        <Upload aria-hidden />
        {upload.isPending ? 'Subiendo…' : 'Adjuntar archivo'}
      </Button>
      <div id={problemsId} role="alert" className="space-y-1 text-sm text-destructive empty:hidden">
        {problems.map((problem) => (
          <p key={problem}>{problem}</p>
        ))}
        {remove.isError && <p>{errorMessage(remove.error)}</p>}
      </div>
    </div>
  );
}
