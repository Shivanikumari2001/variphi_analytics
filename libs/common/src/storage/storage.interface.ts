export interface IStorageService {
  // Common methods
  uploadFullFile(file: Buffer, key: string): Promise<string>;
  uploadFile(buffer: Buffer, key: string): Promise<string>;
  uploadToStorage(key: string, buffer: Buffer, fileName: string): Promise<string>;
  deleteImage(key: string): Promise<void>;
  generateSignedUrl(path: string, usePresignedUrl?: boolean): Promise<{ response: { media_url: string } }>;
  generatePublicByKey(key: string): string;

  // Multipart upload methods
  initiateUpload(file_name: string): Promise<any>;
  uploadPartialFile(file: Buffer, file_name: string, index: number, upload_id: string): Promise<any>;
  completeUpload(file_name: string, upload_id: string): Promise<{ response: { media_url: string } }>;
} 