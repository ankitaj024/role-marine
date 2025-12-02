import { Injectable, Inject } from '@nestjs/common';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import * as crypto from 'crypto';

@Injectable()
export class UploadService {
  constructor(@Inject('SPACES_CLIENT') private readonly s3: any) {}

  // Generate 12-character random filename
  private randomId() {
    return crypto.randomBytes(6).toString('hex'); // 12 chars
  }

  async uploadFile(file: Express.Multer.File) {
    const bucket = process.env.DO_SPACES_BUCKET;

    const ext = file.originalname.split('.').pop() || 'bin';
    const id = this.randomId();

    // ALWAYS upload inside "testing" folder
    const key = `testing/${id}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'public-read', // remove if private
      }),
    );

    return {
      key,
      url: `${process.env.DO_SPACES_ENDPOINT}/${bucket}/${key}`,
    };
  }
}
