export interface UploadAuthParams {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
  folder: string;
  uploadUrl: string;
}

export interface StorageProvider {
  readonly providerName: string;
  isConfigured(): boolean;
  getUploadAuthParams(chamberId: string): UploadAuthParams;
  getSignedDownloadUrl(storageKey: string, ttlSeconds?: number): string;
}

export { getImageKitStorageProvider } from "./imagekit";
