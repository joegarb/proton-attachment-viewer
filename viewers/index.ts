import type { ViewerId } from '@/config';
import { emailViewer } from './email';
import { htmlViewer } from './html';
import type { Viewer } from './types';

export const viewers: Record<ViewerId, Viewer> = {
  email: emailViewer,
  html: htmlViewer,
};
