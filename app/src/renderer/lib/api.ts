import type { ConvertLabApi } from '../../shared/types';
import { mockApi } from './mock';

declare global {
  interface Window {
    convertlab?: ConvertLabApi;
  }
}

/** The Electron bridge, or the mock backend when the page runs in a plain browser. */
export const api: ConvertLabApi = window.convertlab ?? mockApi;
export const isMock = !window.convertlab;
