import type { SourceId } from '@brique/core/types';

// O worker registra adapters apenas para estas fontes. runPending descarta
// silenciosamente o resto, então o painel não pode oferecê-las como se rodassem.
export const SUPPORTED_SOURCES: SourceId[] = ['olx', 'meli'];
