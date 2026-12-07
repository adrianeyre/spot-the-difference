import type { Plugin } from 'vite';

export interface ChunkInfo {
  fileName: string;
  isEntry: boolean;
  isDynamicEntry: boolean;
  facadeModuleId: string | null;
  imports: string[];
  dynamicImports: string[];
  modules: string[];
  bytes: number;
}

/** Writes dist/chunk-report.json so CI can check which code each chunk pulls in (ADR-0006). */
export function chunkReport(): Plugin {
  return {
    name: 'chunk-report',
    apply: 'build',
    generateBundle(_options, bundle) {
      const root = process.cwd();
      const rel = (id: string) => id.replace(root, '').replace(/^\/+/, '');
      const chunks: ChunkInfo[] = [];
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        chunks.push({
          fileName: item.fileName,
          isEntry: item.isEntry,
          isDynamicEntry: item.isDynamicEntry,
          facadeModuleId: item.facadeModuleId ? rel(item.facadeModuleId) : null,
          imports: item.imports,
          dynamicImports: item.dynamicImports,
          modules: Object.keys(item.modules).map(rel),
          bytes: Buffer.byteLength(item.code),
        });
      }
      this.emitFile({
        type: 'asset',
        fileName: 'chunk-report.json',
        source: JSON.stringify(chunks, null, 2),
      });
    },
  };
}
