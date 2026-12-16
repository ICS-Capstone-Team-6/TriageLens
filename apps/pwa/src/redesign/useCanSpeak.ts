import { useSyncExternalStore } from 'react';
import { canSpeak, onVoices } from '@/lib/speak';

export const useCanSpeak = () => useSyncExternalStore(onVoices, canSpeak, () => false);
