import { Injectable, Inject, HttpStatus } from '@nestjs/common';
import { PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import * as crypto from 'crypto';
import { response } from 'src/utils/common';

@Injectable()
export class UploadService {
  constructor(@Inject('SPACES_CLIENT') private readonly s3: any) {}

  // Generate 12-character random filename
  private randomId() {
    return crypto.randomBytes(6).toString('hex'); // 12 chars
  }

  async uploadFile(
    file: Express.Multer.File,
    companyId: string,
    type: string,
    id?: string,
  ) {
    const bucket = process.env.DO_SPACES_BUCKET;

    const ext = file.originalname.split('.').pop() || 'bin';
    const name = this.randomId();

    const key = id
      ? `${companyId}/${type}/${id}/${name}.${ext}`
      : `${companyId}/${type}/${name}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'public-read', // remove if private
      }),
    );
    return response(HttpStatus.OK, 'File uploaded successfully', {
      key,
      url: `${process.env.DO_SPACES_ENDPOINT}/${bucket}/${key}`,
    });
  }

  async uploadCommonFile(file: Express.Multer.File) {
    const bucket = process.env.DO_SPACES_BUCKET;

    if (!file) {
      return response(HttpStatus.BAD_REQUEST, 'File is required', {});
    }

    const ext = file.originalname.split('.').pop() || 'bin';
    const name = this.randomId();

    // Common upload path
    const key = `uploads/common/${name}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'public-read', // remove if private
      }),
    );

    return response(HttpStatus.OK, 'File uploaded successfully', {
      key,
      url: `${process.env.DO_SPACES_ENDPOINT}/${bucket}/${key}`,
    });
  }

  async deleteFile(fileUrl: string) {
    const bucket = process.env.DO_SPACES_BUCKET;
    const endpoint = process.env.DO_SPACES_ENDPOINT;

    // Extract key from URL
    // URL format can be: https://endpoint/bucket/key or https://bucket.endpoint/key
    let key: string;

    // Try format: https://endpoint/bucket/key (path-style)
    const pathStylePattern = new RegExp(
      `${endpoint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/${bucket}/(.+)`,
    );
    const pathMatch = fileUrl.match(pathStylePattern);

    if (pathMatch && pathMatch[1]) {
      key = pathMatch[1];
    } else {
      // Try format: https://bucket.endpoint/key (virtual-hosted-style)
      const virtualHostStylePattern = new RegExp(
        `${bucket}\\.${endpoint
          .replace(/^https?:\/\//, '')
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(.+)`,
      );
      const virtualMatch = fileUrl.match(virtualHostStylePattern);
      if (virtualMatch && virtualMatch[1]) {
        key = virtualMatch[1];
      } else {
        // Fallback: try to extract everything after bucket name in path
        const urlObj = new URL(fileUrl);
        const pathParts = urlObj.pathname.split('/').filter(Boolean);
        const bucketIndex = pathParts.indexOf(bucket);
        if (bucketIndex !== -1 && bucketIndex < pathParts.length - 1) {
          key = pathParts.slice(bucketIndex + 1).join('/');
        } else {
          throw new Error('Invalid file URL format - cannot extract key');
        }
      }
    }

    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    return { success: true, key };
  }
}
