import { useId } from 'react';
import type { ReactNode } from 'react';

import { Label } from '@/components/ui/label';

/** A labelled form control. Spread `control` on the input so that the label and description name it. */
export function Field({
  label,
  description,
  children,
}: {
  label: string;
  description?: string;
  children: (control: { id: string; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = useId();
  const descriptionId = `${id}-description`;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-describedby': description && descriptionId })}
      {description && (
        <p id={descriptionId} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}
