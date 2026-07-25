export type Risk = 'security' | 'duplicate' | 'junk' | 'sensitive';

export type Decision = {
  file: string;
  dest: string;
  reason: string;
  summary: string;
  tags: string[];
  risk?: Risk;
  thinkMs: number;
};

export type RunItem = Decision & {
  status: 'thinking' | 'moved' | 'failed';
  to?: string;
  error?: string;
};

export type Run = {
  id: string;
  at: string;
  folderLabel: string;
  fileCount: number;
  riskCount: number;
  durationMs: number;
  items: RunItem[];
};

export type FsEntry = {
  path: string;
  name: string;
  parent: string;
  isDir: boolean;
  size: number;
};

export const RISK_LABEL: Record<Risk, string> = {
  security: 'security risk',
  sensitive: 'confidential',
  duplicate: 'duplicate',
  junk: 'unsorted',
};
