'use client';

import { useActionState, useState } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { signIn } from '@/app/actions';
import { Button, Field, Input } from '@/components/ui';

async function trySignIn(_last: string | null, form: FormData) {
  try {
    return await signIn(form);
  } catch (error) {
    // A successful sign-in redirects, which Next does by throwing.
    unstable_rethrow(error);
    return 'An network error occurred. Please try again.';
  }
}

export default function SignInForm() {
  const [error, submit, isPending] = useActionState(trySignIn, null);
  // React empties uncontrolled inputs after a form action, also when the password was wrong.
  const [password, setPassword] = useState('');
  const [isShown, setIsShown] = useState(false);
  const ToggleIcon = isShown ? EyeOff : Eye;

  return (
    <form action={submit} className="space-y-4">
      {error && !isPending && (
        <div
          role="alert"
          className="relative w-full rounded-lg border border-destructive/50 p-4 pl-11 text-destructive"
        >
          <AlertCircle className="absolute left-4 top-4 h-4 w-4" />
          <h5 className="mb-1 font-medium leading-none tracking-tight">Error</h5>
          <div className="text-sm">{error}</div>
        </div>
      )}
      <Field id="password" label="Password">
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={isShown ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isPending}
            autoComplete="current-password"
            className="pr-10"
          />
          <Button
            look="ghost"
            size="icon"
            onClick={() => setIsShown(!isShown)}
            disabled={isPending}
            className="absolute inset-y-0 right-0 h-full text-muted-foreground"
            aria-label={isShown ? 'Hide password' : 'Show password'}
          >
            <ToggleIcon className="h-4 w-4" />
          </Button>
        </div>
      </Field>
      <Button submit className="w-full" disabled={isPending}>
        {isPending ? 'Signing In...' : 'Sign In'}
      </Button>
    </form>
  );
}
