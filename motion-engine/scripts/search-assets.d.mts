export type LibraryItem = {kind: 'asset' | 'component' | 'link'; id: string; name: string; category: string; license: string; file?: string;
  tags?: string[]; source?: string; source_url?: string; redistribution_allowed?: boolean | null; commercial_use?: boolean | null; duration?: number | null; [k: string]: unknown};
export function loadLibrary(): LibraryItem[];
export function searchAssets(query: string, opts?: {category?: string; kind?: string; license?: string; redistributable?: boolean; commercial?: boolean; limit?: number}, lib?: LibraryItem[]): LibraryItem[];
