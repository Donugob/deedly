export interface UploadAuthParams {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder: string;
  uploadUrl: string;
}

export interface VerifiedUploadedFile {
  fileId: string;
  filePath: string;
  size: number;
  mime: string | null;
  isPrivateFile: boolean;
}

export interface StorageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  getUploadAuthParams(chamberId: string): UploadAuthParams;
  getSignedDownloadUrl(storageKey: string, ttlSeconds?: number): string;
  verifyUploadedFile?(fileId: string): Promise<VerifiedUploadedFile | null>;
  deleteFile?(fileId: string): Promise<void>;
}

export { getImageKitStorageProvider } from "./imagekit";
