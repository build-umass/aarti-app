'use client';

import { memo } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import {
  Close,
  Content as DialogContent,
  Description,
  Overlay,
  Portal as DialogPortal,
  Root as DialogRoot,
  Title,
  Trigger as DialogTrigger,
} from '@radix-ui/react-dialog';
import {
  Content as SelectContent,
  Icon,
  Item,
  ItemIndicator,
  ItemText,
  Portal as SelectPortal,
  Root as SelectRoot,
  ScrollDownButton,
  ScrollUpButton,
  Trigger as SelectTrigger,
  Value,
  Viewport,
} from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { twMerge } from 'tailwind-merge';

const LOOKS = {
  default: 'bg-primary text-primary-foreground hover:bg-primary/90',
  destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
  outline: 'border border-input bg-background hover:bg-secondary hover:text-primary',
  ghost: 'hover:bg-secondary hover:text-primary',
};

const SIZES = { default: 'h-10 px-4 py-2', sm: 'h-9 px-3', icon: 'h-10 w-10' };

export type ButtonLook = keyof typeof LOOKS;

export function Button({
  look = 'default',
  size = 'default',
  submit = false,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'type'> & {
  look?: ButtonLook;
  size?: keyof typeof SIZES;
  submit?: boolean;
}) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      className={twMerge(
        'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
        LOOKS[look],
        SIZES[size],
        className
      )}
      {...props}
    />
  );
}

const BOX =
  'flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50';
const TYPED_BOX = `${BOX} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`;

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={twMerge(
        TYPED_BOX,
        'h-10 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={twMerge(TYPED_BOX, 'min-h-[80px]', className)} {...props} />;
}

export const LABEL = 'text-sm font-medium leading-none';

/** A label above the control with the same `id`. Describe that control by `${id}-description`. */
export function Field({
  id,
  label,
  description,
  children,
}: {
  id: string;
  label: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {description && (
        <p id={`${id}-description`} className="text-sm text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}

/** A Radix select, not a native one, whose open list cannot be styled in every browser. */
export function Select({
  value,
  onChange,
  options,
  placeholder = 'Select a topic',
  className,
  ...trigger
}: {
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  className?: string;
  id?: string;
  'aria-describedby'?: string;
}) {
  return (
    <SelectRoot value={value} onValueChange={onChange}>
      <SelectTrigger
        className={twMerge(
          BOX,
          'h-10 items-center justify-between focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 [&>span]:line-clamp-1',
          className
        )}
        {...trigger}
      >
        <Value placeholder={placeholder} />
        <Icon asChild>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Icon>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent
          position="popper"
          className="relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border bg-card shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:translate-y-1 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:-translate-y-1 data-[side=top]:slide-in-from-bottom-2"
        >
          <ScrollUpButton className="flex cursor-default items-center justify-center py-1">
            <ChevronUp className="h-4 w-4" />
          </ScrollUpButton>
          <Viewport className="h-[var(--radix-select-trigger-height)] w-full min-w-[var(--radix-select-trigger-width)] p-1">
            {options.map((option, index) => (
              <Item
                key={index}
                value={option.value}
                className="relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-secondary focus:text-primary"
              >
                <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                  <ItemIndicator>
                    <Check className="h-4 w-4" />
                  </ItemIndicator>
                </span>
                <ItemText>{option.label}</ItemText>
              </Item>
            ))}
          </Viewport>
          <ScrollDownButton className="flex cursor-default items-center justify-center py-1">
            <ChevronDown className="h-4 w-4" />
          </ScrollDownButton>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  );
}

export interface ModalContent {
  title: string;
  /** Empty for none. */
  description: string;
  body: ReactNode;
}

const ModalBody = memo(
  ({ content }: { content: ModalContent | null }) =>
    content && (
      <>
        <div className="flex flex-col space-y-1.5 text-center sm:text-left">
          <Title className="text-lg font-semibold leading-none tracking-tight">
            {content.title}
          </Title>
          {content.description && (
            <Description className="text-sm text-muted-foreground">
              {content.description}
            </Description>
          )}
        </div>
        {content.body}
      </>
    ),
  // Keeps the last content on screen while the closing animation plays.
  (_, next) => next.content === null
);
ModalBody.displayName = 'ModalBody';

/**
 * Open while it has content. A Radix dialog, not a native one: a native one would cover the toasts
 * and the open select lists.
 */
export function Modal({
  content,
  onOpenChange,
  trigger,
  className,
}: {
  content: ModalContent | null;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
  className: string;
}) {
  return (
    <DialogRoot open={content !== null} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogPortal>
        <Overlay className="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogContent
          className={`fixed left-[50%] top-[50%] z-50 grid w-full translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg ${className}`}
        >
          <ModalBody content={content} />
          <Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 data-[state=open]:bg-secondary data-[state=open]:text-muted-foreground">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </Close>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  );
}
