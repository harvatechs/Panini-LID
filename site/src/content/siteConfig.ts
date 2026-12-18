export const SITE_CONFIG = {
  name: 'Panini-LID',
  version: '1.0.0',
  organization: 'Asimov Super Intelligence',
  license: 'Apache-2.0',
  repoOwner: 'harvatechs',
  repoName: 'Panini-LID',
  repoUrl: 'https://github.com/harvatechs/Panini-LID',
  colabUrl:
    'https://colab.research.google.com/github/harvatechs/Panini-LID/blob/main/notebooks/Panini_LID_Colab.ipynb',
  docsArchitectureUrl: 'https://github.com/harvatechs/Panini-LID/blob/main/docs/ARCHITECTURE.md',
  docsIntegrationsUrl: 'https://github.com/harvatechs/Panini-LID/blob/main/docs/INTEGRATIONS.md',
  weights: {
    safetensorsSize: '14.0 MB',
    asikerSize: '13.99 MB',
    onnxSize: '25.6 MB',
    onnxOpset: 17,
  },
  thresholds: {
    minMargin: 0.25,
    alwaysUnreliable: ['no', 'sv', 'da'] as const,
    sampleRate: 16000,
    windowSeconds: 30,
    recommendedWindows: 3,
  },
  bibtex: `@software{panini_lid_2026,
  title  = {Panini-LID: On-device spoken language identification across 99 languages},
  author = {Asimov Super Intelligence},
  year   = {2026}
}`,
} as const;
