import { Controller, Post, UploadedFile, UseInterceptors, UseGuards, Request } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Upload')
@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload a file to DigitalOcean Spaces' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File to upload'
        }
      },
      required: ['file']
    }
  })
  @ApiResponse({ 
    status: 200, 
    description: 'File uploaded successfully',
    schema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          example: 'testing/abc123def456.jpg',
          description: 'S3 key/path of the uploaded file'
        },
        url: {
          type: 'string',
          example: 'https://endpoint.com/bucket/testing/abc123def456.jpg',
          description: 'Public URL of the uploaded file'
        }
      }
    }
  })
  @ApiResponse({ status: 400, description: 'Bad request - file is required' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async uploadToSpaces(@UploadedFile() file: Express.Multer.File) {
    return this.uploadService.uploadFile(file);
  }
}
