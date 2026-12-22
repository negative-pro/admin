import { cva } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva('button', {
  variants: { variant: { default: 'button-primary', outline: 'button-outline', ghost: 'button-ghost', destructive: 'button-danger' } },
  defaultVariants: { variant: 'default' },
})

export function Button({ asChild, variant, className, ...props }: ComponentProps<'button'> & {
  asChild?: boolean
  variant?: 'default' | 'outline' | 'ghost' | 'destructive'
}) {
  const Component = asChild ? Slot.Root : 'button'
  return <Component type={asChild ? undefined : 'button'} className={twMerge(buttonVariants({ variant }), className)} {...props} />
}
