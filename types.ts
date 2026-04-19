
export interface AudioFile {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  compressedSize?: number;
  status: 'pending' | 'processing' | 'completed' | 'error';
  progress: number;
  compressedBlob?: Blob;
  analysis?: string;
}

export enum CompressionQuality {
  SUPER_MAX = 'super_max',
  ULTRA_TINY = 'ultra_tiny',
  EXTREME = 'extreme',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}

export interface CompressionSettings {
  quality: CompressionQuality;
  sampleRate: number;
  channels: number;
  bitDepth: 8 | 16;
}
