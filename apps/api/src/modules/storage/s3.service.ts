import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { ServiceUnavailableError } from "../../lib/errors.js";

let s3ClientInstance: S3Client | null = null;
let bucketVerified = false;

export function getS3Client(): S3Client {
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: env.S3_REGION,
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
      forcePathStyle: Boolean(env.S3_FORCE_PATH_STYLE),
      credentials:
        env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
          ? {
              accessKeyId: env.S3_ACCESS_KEY_ID,
              secretAccessKey: env.S3_SECRET_ACCESS_KEY,
            }
          : undefined,
    });
  }
  return s3ClientInstance;
}

export async function ensureBucketExists(): Promise<void> {
  if (bucketVerified) return;
  const client = getS3Client();
  try {
    await client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET }));
    bucketVerified = true;
  } catch (err) {
    try {
      await client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
      bucketVerified = true;
      logger.info({ bucket: env.S3_BUCKET }, "Created S3 storage bucket");
    } catch (createErr) {
      logger.error(
        { err, createErr, bucket: env.S3_BUCKET },
        "Failed to verify or create S3 bucket",
      );
      throw new ServiceUnavailableError(
        "Object storage is currently unavailable. Please verify S3/SeaweedFS is running.",
      );
    }
  }
}

export async function uploadObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}): Promise<void> {
  await ensureBucketExists();
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
      Metadata: params.metadata,
    }),
  );
}

export async function downloadObjectBuffer(key: string): Promise<Buffer> {
  await ensureBucketExists();
  const client = getS3Client();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new ServiceUnavailableError("Stored file body is empty.");
  }

  const byteArray = await response.Body.transformToByteArray();
  return Buffer.from(byteArray);
}

export async function createSignedDownloadUrl(
  key: string,
  expiresInSeconds = 300,
  downloadFilename?: string,
): Promise<{ url: string; expiresInSeconds: number }> {
  await ensureBucketExists();
  const client = getS3Client();
  const command = new GetObjectCommand({
    Bucket: env.S3_BUCKET,
    Key: key,
    ...(downloadFilename
      ? {
          ResponseContentDisposition: `inline; filename="${downloadFilename.replace(/"/g, "")}"`,
          ResponseContentType: "application/pdf",
        }
      : {}),
  });

  const url = await getSignedUrl(client, command, {
    expiresIn: expiresInSeconds,
  });
  return { url, expiresInSeconds };
}

export async function deleteObject(key: string): Promise<void> {
  await ensureBucketExists();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: key,
    }),
  );
}
