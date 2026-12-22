import { AlertDialog } from 'radix-ui'
import { Button } from './button'

export function Confirm({ title, description, onConfirm }: { title: string; description: string; onConfirm: () => void }) {
  return <AlertDialog.Root>
    <AlertDialog.Trigger asChild><Button variant="destructive">Delete submission</Button></AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="dialog-overlay" />
      <AlertDialog.Content className="dialog">
        <AlertDialog.Title className="section-title">{title}</AlertDialog.Title>
        <AlertDialog.Description className="muted">{description}</AlertDialog.Description>
        <div className="flex justify-end gap-2 mt-5">
          <AlertDialog.Cancel asChild><Button variant="outline">Cancel</Button></AlertDialog.Cancel>
          <AlertDialog.Action asChild><Button variant="destructive" onClick={onConfirm}>Delete</Button></AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>
}
