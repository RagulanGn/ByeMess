import type { AnalysisResult } from './types';

/**
 * Offline fallback dataset. Shaped like a real `~` that has been accumulating
 * for a year: a side project that got rewritten in Downloads and never moved
 * back, ML scratch work, a couple of infra scripts, and tax paperwork that
 * overlaps the side project's client list.
 *
 * Cluster order here is the order clusters first appear, which is also the
 * order `layoutRadial` assigns wedges and `GraphView` assigns colors.
 */
/** The root the demo paths hang off, sent to /api/apply so a dry run validates. */
export const DEMO_ROOT = '/home/dev';

export const DEMO: AnalysisResult = {
  nodes: [
    {
      id: '/home/dev/Downloads/invoice_gen_v2.py',
      label: 'invoice_gen_v2.py',
      cluster: 'billing',
      summary:
        'A full rewrite of the invoice generator: same CSV input, but renders through Jinja instead of python-docx. Never moved out of Downloads, so the deploy script still ships the old one.',
    },
    {
      id: '/home/dev/projects/billing/generate_invoice.py',
      label: 'generate_invoice.py',
      cluster: 'billing',
      summary:
        'The invoice generator currently in production. Reads clients.csv, fills the .docx template, writes one PDF per client. Superseded by invoice_gen_v2.py but still the one deploy.sh points at.',
    },
    {
      id: '/home/dev/Desktop/clients.csv',
      label: 'clients.csv',
      cluster: 'billing',
      summary:
        '38 rows: client name, billing email, hourly rate, net terms. The single source of truth for both invoice generators, living on the Desktop.',
    },
    {
      id: '/home/dev/Documents/invoice-template.docx',
      label: 'invoice-template.docx',
      cluster: 'billing',
      summary:
        'Word template with merge fields for line items and totals. Last edited when the business address changed.',
    },

    {
      id: '/home/dev/Downloads/finetune_v3.ipynb',
      label: 'finetune_v3.ipynb',
      cluster: 'ml-scratch',
      summary:
        'Third pass at fine-tuning the classifier. Imports train_loop.py by relative path, which breaks whenever the notebook is opened from anywhere but Downloads.',
    },
    {
      id: '/home/dev/ml/scratch/train_loop.py',
      label: 'train_loop.py',
      cluster: 'ml-scratch',
      summary:
        'Training loop with the LR schedule and checkpointing. Writes eval metrics to CSV at the end of every run.',
    },
    {
      id: '/home/dev/ml/scratch/dataset_loader.py',
      label: 'dataset_loader.py',
      cluster: 'ml-scratch',
      summary:
        'Loads and tokenizes the training set, with the 90/10 split hardcoded. Imported by train_loop.py.',
    },
    {
      id: '/home/dev/Downloads/eval_results_final_FINAL.csv',
      label: 'eval_results_final_FINAL.csv',
      cluster: 'ml-scratch',
      summary:
        'Metrics from the last training run: per-epoch loss, accuracy, F1. The filename carries the versioning that the directory structure should.',
    },

    {
      id: '/home/dev/deploy.sh',
      label: 'deploy.sh',
      cluster: 'infra',
      summary:
        'Rsyncs the billing project to the VPS and restarts the systemd unit. Calls backup_postgres.sh first. Sits loose in the home directory.',
    },
    {
      id: '/home/dev/bin/backup_postgres.sh',
      label: 'backup_postgres.sh',
      cluster: 'infra',
      summary:
        'pg_dump of the billing database to a timestamped archive, with a 30-day retention sweep. Also snapshots clients.csv alongside the dump.',
    },
    {
      id: '/home/dev/.config/systemd/user/backup.timer',
      label: 'backup.timer',
      cluster: 'infra',
      summary:
        'Systemd user timer firing backup_postgres.sh nightly at 03:00, with Persistent=true so a missed run catches up on boot.',
    },

    {
      id: '/home/dev/Downloads/1099-NEC-2024.pdf',
      label: '1099-NEC-2024.pdf',
      cluster: 'tax-2024',
      summary:
        'Contractor income form for tax year 2024. Two of the payers on it also appear as rows in clients.csv.',
    },
    {
      id: '/home/dev/Documents/taxes/schedule-c-draft.xlsx',
      label: 'schedule-c-draft.xlsx',
      cluster: 'tax-2024',
      summary:
        'Working Schedule C. Gross receipts are keyed off the 1099 and reconciled against the December statement. Still marked draft.',
    },
    {
      id: '/home/dev/Downloads/bank-statement-dec.pdf',
      label: 'bank-statement-dec.pdf',
      cluster: 'tax-2024',
      summary:
        'December business account statement. The only month not yet filed under Documents/taxes, which is why the Schedule C total is short.',
    },
  ],

  edges: [
    // billing
    { source: '/home/dev/projects/billing/generate_invoice.py', target: '/home/dev/Desktop/clients.csv', label: 'reads' },
    { source: '/home/dev/projects/billing/generate_invoice.py', target: '/home/dev/Documents/invoice-template.docx', label: 'renders' },
    { source: '/home/dev/Downloads/invoice_gen_v2.py', target: '/home/dev/projects/billing/generate_invoice.py', label: 'supersedes' },
    { source: '/home/dev/Downloads/invoice_gen_v2.py', target: '/home/dev/Desktop/clients.csv', label: 'reads' },
    { source: '/home/dev/Downloads/invoice_gen_v2.py', target: '/home/dev/Documents/invoice-template.docx', label: 'renders' },

    // ml-scratch
    { source: '/home/dev/Downloads/finetune_v3.ipynb', target: '/home/dev/ml/scratch/train_loop.py', label: 'imports' },
    { source: '/home/dev/ml/scratch/train_loop.py', target: '/home/dev/ml/scratch/dataset_loader.py', label: 'imports' },
    { source: '/home/dev/ml/scratch/train_loop.py', target: '/home/dev/Downloads/eval_results_final_FINAL.csv', label: 'writes' },
    { source: '/home/dev/Downloads/finetune_v3.ipynb', target: '/home/dev/ml/scratch/dataset_loader.py', label: 'imports' },

    // infra
    { source: '/home/dev/.config/systemd/user/backup.timer', target: '/home/dev/bin/backup_postgres.sh', label: 'triggers' },
    { source: '/home/dev/deploy.sh', target: '/home/dev/bin/backup_postgres.sh', label: 'calls' },

    // tax-2024
    { source: '/home/dev/Documents/taxes/schedule-c-draft.xlsx', target: '/home/dev/Downloads/1099-NEC-2024.pdf', label: 'cites' },
    { source: '/home/dev/Documents/taxes/schedule-c-draft.xlsx', target: '/home/dev/Downloads/bank-statement-dec.pdf', label: 'reconciles' },

    // cross-cluster — the reason this is a graph and not four lists
    { source: '/home/dev/deploy.sh', target: '/home/dev/projects/billing/generate_invoice.py', label: 'deploys' },
    { source: '/home/dev/bin/backup_postgres.sh', target: '/home/dev/Desktop/clients.csv', label: 'backs up' },
    { source: '/home/dev/Documents/taxes/schedule-c-draft.xlsx', target: '/home/dev/Desktop/clients.csv', label: 'shares payers' },
    { source: '/home/dev/projects/billing/generate_invoice.py', target: '/home/dev/Downloads/1099-NEC-2024.pdf', label: 'same tax year' },
    { source: '/home/dev/deploy.sh', target: '/home/dev/ml/scratch/train_loop.py', label: 'schedules' },
  ],

  moves: [
    {
      from: '/home/dev/Downloads/invoice_gen_v2.py',
      to: '/home/dev/projects/billing/invoice_gen_v2.py',
      reason:
        'The newer rewrite of generate_invoice.py has been sitting in Downloads since it was written. Put it beside the file it replaces so deploy.sh can be pointed at it.',
    },
    {
      from: '/home/dev/Desktop/clients.csv',
      to: '/home/dev/projects/billing/data/clients.csv',
      reason:
        'Read by both invoice generators and snapshotted by the backup script. The Desktop is not a data directory, and nothing else references it there.',
    },
    {
      from: '/home/dev/Documents/invoice-template.docx',
      to: '/home/dev/projects/billing/templates/invoice-template.docx',
      reason:
        'The template is an asset of the billing project, not a document. Keeping it in Documents means a project checkout is missing a file it needs to run.',
    },
    {
      from: '/home/dev/Downloads/finetune_v3.ipynb',
      to: '/home/dev/ml/notebooks/finetune_v3.ipynb',
      reason:
        'The notebook imports train_loop.py by relative path and only resolves from Downloads. Moving it under ml/ makes that import work from anywhere.',
    },
    {
      from: '/home/dev/Downloads/eval_results_final_FINAL.csv',
      to: '/home/dev/ml/runs/2024-11/eval_results.csv',
      reason:
        'Output of train_loop.py, not a download. Filed under a dated run directory so the next run does not need another _FINAL suffix.',
    },
    {
      from: '/home/dev/deploy.sh',
      to: '/home/dev/bin/deploy.sh',
      reason:
        'The only executable loose in the home directory. bin/ already holds backup_postgres.sh, which this script calls, and is already on PATH.',
    },
    {
      from: '/home/dev/Downloads/1099-NEC-2024.pdf',
      to: '/home/dev/Documents/taxes/2024/1099-NEC.pdf',
      reason:
        'Cited by the Schedule C draft, which lives under Documents/taxes. The year is in the directory, so it can come out of the filename.',
    },
    {
      from: '/home/dev/Downloads/bank-statement-dec.pdf',
      to: '/home/dev/Documents/taxes/2024/statements/bank-statement-2024-12.pdf',
      reason:
        'The one month missing from the statements folder, which is why the Schedule C total does not reconcile. Renamed to sort with its siblings.',
    },
  ],
};
