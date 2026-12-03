import ImageKit from "imagekit";
import type { StorageProvider, UploadAuthParams } from "./index";

const IMAGEKIT_UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

export class ImageKitStorageProvider implements StorageProvider {
  readonly providerName = "imagekit";
  private client: ImageKit | null = null;

  private readConfig() {
    const publicKey = process.env.IMAGEKIT_PUBLIC_KEY?.trim() || "";
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim() || "";
    const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT?.trim() || "";
    return { publicKey, privateKey, urlEndpoint };
  }

  isConfigured(): boolean {
    const { publicKey, privateKey, urlEndpoint } = this.readConfig();
    return Boolean(
      publicKey &&
        privateKey &&
        urlEndpoint &&
        !publicKey.includes("REPLACE_WITH") &&
        !privateKey.includes("REPLACE_WITH") &&
        !urlEndpoint.includes("REPLACE_WITH"),
    );
  }

  private getClient(): ImageKit {
    if (!this.isConfigured()) {
      throw new Error(
        "ImageKit storage is not configured. Set IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT.",
      );
    }
    if (!this.client) {
      const { publicKey, privateKey, urlEndpoint } = this.readConfig();
      this.client = new ImageKit({ publicKey, privateKey, urlEndpoint });
    }
    return this.client;
  }

  getUploadAuthParams(chamberId: string): UploadAuthParams {
    const client = this.getClient();
    const { publicKey, urlEndpoint } = this.readConfig();
    const auth = client.getAuthenticationParameters();
    return {
      token: auth.token,
      expire: auth.expire,
      signature: auth.signature,
      publicKey,
      urlEndpoint,
      folder: `/deedly/${chamberId}`,
      uploadUrl: IMAGEKIT_UPLOAD_URL,
    };
  }

  getSignedDownloadUrl(storageKey: string, ttlSeconds?: number): string {
    const client = this.getClient();
    const ttl =
      ttlSeconds ??
      (Number(process.env.VAULT_SIGNED_URL_TTL_SECONDS) || 90);
    const normalizedPath = storageKey.startsWith("/")
      ? storageKey
      : `/${storageKey}`;
    return client.url({
      path: normalizedPath,
      signed: true,
      expireSeconds: ttl,
    });
  }
}

let singleton: ImageKitStorageProvider | null = null;

export function getImageKitStorageProvider(): StorageProvider {
  if (!singleton) {
    singleton = new ImageKitStorageProvider();
  }
  return singleton;
}
