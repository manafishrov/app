import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipPositioner,
  TooltipTrigger,
} from '@manafishrov/ui/tooltip';
import RestartAltIcon from '~icons/material-symbols/restart-alt';

import * as m from '@/paraglide/messages';

type SectionResetButtonProps = {
  section: string;
  isDefault: boolean;
  onReset: () => void;
};

/**
 * One reset per section, shown only when something in it differs from the default.
 * It sits absolutely beside the section heading (the caller wraps the fieldset in a relative
 * element whose top is the legend's top), so appearing never shifts the form.
 */
export const SectionResetButton: Component<SectionResetButtonProps> = (props) => {
  const label = (): string => m.regulator_section_reset({ section: props.section });
  return (
    <Show when={!props.isDefault}>
      <div class='absolute -top-1 right-0'>
        <Tooltip>
          <TooltipTrigger
            asChild={(triggerProps) => (
              <Button
                {...triggerProps()}
                variant='ghost'
                size='icon-sm'
                aria-label={label()}
                onClick={() => {
                  props.onReset();
                }}
              >
                <RestartAltIcon />
              </Button>
            )}
          />
          <TooltipPositioner>
            <TooltipContent>
              <p>{label()}</p>
              <TooltipArrow />
            </TooltipContent>
          </TooltipPositioner>
        </Tooltip>
      </div>
    </Show>
  );
};
