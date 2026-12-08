export type ChunkType = 'reasoning' | 'message' | 'done';

export interface ChatChunk {
  type: ChunkType;
  text: string;
}
