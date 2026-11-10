import { createSignal } from 'solid-js';
const [feedbackCamera, setFeedbackCamera] = createSignal<HTMLDivElement | null>(null);
export { feedbackCamera, setFeedbackCamera };
