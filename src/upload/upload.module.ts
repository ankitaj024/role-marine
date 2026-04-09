import { Module } from '@nestjs/common';
import { S3Client } from '@aws-sdk/client-s3';
import { UploadService } from './upload.service';
import { UploadController } from './upload.controller';

@Module({
  controllers: [UploadController],
  providers: [
    UploadService,
    {
      provide: 'SPACES_CLIENT',
      useFactory: () => {
        return new S3Client({
          region: process.env.DO_SPACES_REGION,
          endpoint: process.env.DO_SPACES_ENDPOINT,
          forcePathStyle: false,
          credentials: {
            accessKeyId: process.env.DO_SPACES_KEY,
            secretAccessKey: process.env.DO_SPACES_SECRET,
          },
        });
      },
    },
  ],
  exports: ['SPACES_CLIENT', UploadService],
})
export class UploadModule {}
