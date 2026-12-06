import type { Component } from 'solid-js';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPositioner,
  AlertDialogTitle,
} from '@manafishrov/ui/alert-dialog';
import { Portal } from 'solid-js/web';

import * as m from '@/paraglide/messages';

/** Asks before keeping a power limit that drains the battery fast. */
export const HighPowerWarningDialog: Component<{
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = (props) => (
  <AlertDialog
    open={props.open}
    onOpenChange={(details): void => {
      if (!details.open) {
        props.onCancel();
      }
    }}
  >
    <Portal>
      <AlertDialogOverlay class='rounded-2xl' />
      <AlertDialogPositioner>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{m.power_high_power_warning_title()}</AlertDialogTitle>
            <AlertDialogDescription>
              {m.power_high_power_warning_description()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={props.onCancel}>
              {m.power_high_power_warning_cancel()}
            </AlertDialogCancel>
            <AlertDialogAction variant='destructive' onClick={props.onConfirm}>
              {m.power_high_power_warning_confirm()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogPositioner>
    </Portal>
  </AlertDialog>
);
