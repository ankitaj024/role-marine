import {
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
  UseGuards,
  Request,
  Query,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { companyIdRequired } from '../utils/constant';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';
import { extractCompanyId } from '../utils/common';

export enum UploadModuleType {
  USER = 'USER',
  VESSEL = 'VESSEL',
  DEFECT = 'DEFECT',
  DEFECT_ATTACHMENT = 'DEFECT_ATTACHMENT',
  DEFECT_COMMENT = 'DEFECT_COMMENT',
  COMPANY = 'COMPANY',
}

@ApiTags('Upload')
@Controller('upload')
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @UseInterceptors(FileInterceptor('file'))
  @ApiQuery({
    name: 'companyId',
    required: false,
    type: String,
    description: 'Optional Company ID (Super Admin only)',
  })
  @ApiOperation({
    summary: 'Upload a file',
    description:
      'Uploads a file to DigitalOcean Spaces and returns the file key and public URL.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiQuery({
    name: 'type',
    required: true,
    enum: UploadModuleType,
    description: 'Upload category / usage type',
  })
  @ApiQuery({
    name: 'id',
    required: true,
    type: String,
    example: '550e8400-e29b-41d4-a716-446655440000',
    description: 'Related entity ID (userId, vesselId, defectId, etc.)',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File to upload',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'File uploaded successfully',
    schema: {
      type: 'object',
      properties: {
        key: {
          type: 'string',
          example: 'uploads/users/abc123def456.jpg',
          description: 'S3 object key/path',
        },
        url: {
          type: 'string',
          example:
            'https://your-space-name.region.digitaloceanspaces.com/uploads/users/abc123def456.jpg',
          description: 'Publicly accessible file URL',
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad Request - file or query params missing',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error',
  })
  async uploadToSpaces(
    @Request() req: any,
    @UploadedFile() file: Express.Multer.File,
    @Query('type') type: UploadModuleType,
    @Query('id') id?: string,
  ) {
    const companyId = extractCompanyId(req);
    if (!companyId) {
      throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
    }
    return this.uploadService.uploadFile(file, companyId, type, id);
  }

  @Post('common')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({
    summary: 'Upload a common file',
    description:
      'Uploads a file to DigitalOcean Spaces under a common folder without type or ID.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'File to upload',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'File uploaded successfully',
  })
  async uploadCommon(@UploadedFile() file: Express.Multer.File) {
    return this.uploadService.uploadCommonFile(file);
  }
}
