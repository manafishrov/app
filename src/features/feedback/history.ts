import { createSignal } from 'solid-js';
export type FeedbackMessage = {
  id: string;
  title: string;
  description: string;
  type: string;
  occurredAt: number;
};
const HISTORY_LIMIT = 20;
const [feedbackMessages, setFeedbackMessages] = createSignal<FeedbackMessage[]>([]);
export { feedbackMessages };

export const rememberFeedback = (value: unknown): void => {
  if (
    value === null ||
    typeof value !== 'object' ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !('title' in value) ||
    typeof value.title !== 'string' ||
    'message' in value
  ) {
    return;
  }
  const message: FeedbackMessage = {
    id: value.id,
    title: value.title,
    description:
      'description' in value && typeof value.description === 'string' ? value.description : '',
    type: 'type' in value && typeof value.type === 'string' ? value.type : 'info',
    occurredAt: Date.now(),
  };
  setFeedbackMessages((current) =>
    [message, ...current.filter((item) => item.id !== message.id)].slice(0, HISTORY_LIMIT),
  );
};
