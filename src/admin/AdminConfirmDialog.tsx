import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  destructive?: boolean;
};

export function AdminConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, destructive = false }: Props) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="rocha-admin-dialog rocha-confirm-dialog">
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <DialogFooter>
        <button type="button" className="admin-button-secondary" onClick={() => onOpenChange(false)}>Cancelar</button>
        <button type="button" className={destructive ? 'admin-confirm-danger' : undefined} onClick={() => { onOpenChange(false); onConfirm(); }}>{confirmLabel}</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
