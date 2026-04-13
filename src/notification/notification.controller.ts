import { Controller, Get, Post, Body, Patch, Param, Delete, Query, UseGuards, Req, ParseIntPipe, DefaultValuePipe, HttpException, HttpStatus } from '@nestjs/common';
import { companyIdRequired, userNotAuthenticated } from '../utils/constant';
import { NotificationService } from './notification.service';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { extractCompanyId } from '../utils/common';

@ApiTags('Notifications')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationController {
    constructor(private readonly notificationService: NotificationService) { }

    @Get()
    @ApiOperation({ summary: 'Get all notifications for the current user' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    @ApiQuery({ name: 'isRead', required: false, type: Boolean })
    findAll(
        @Req() req,
        @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
        @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
        @Query('isRead') isRead?: boolean,
    ) {
        const userId = req.user?.id;
        const companyId = extractCompanyId(req);

        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }

        const isReadBool = isRead === true ? true : isRead === false ? false : undefined;
        return this.notificationService.findAll(req.user, userId, Number(page), Number(limit), isReadBool, companyId);
    }

    @Patch('read-all')
    @ApiOperation({ summary: 'Mark all notifications as read' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    markAllAsRead(@Req() req) {
        const userId = req.user?.id;
        const companyId = extractCompanyId(req);
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.notificationService.markAllAsRead(req.user, userId, companyId);
    }

    @Patch(':id/read')
    @ApiOperation({ summary: 'Mark a notification as read' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    markAsRead(@Param('id') id: string, @Req() req) {
        const userId = req.user?.id;
        const companyId = extractCompanyId(req);
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.notificationService.markAsRead(req.user, id, userId, companyId);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a notification' })
  @ApiQuery({ name: 'companyId', required: false, type: String, description: 'Optional Company ID (Super Admin only)' })
    remove(@Param('id') id: string, @Req() req) {
        const userId = req.user?.id;
        const companyId = extractCompanyId(req);
        if (!companyId) {
            throw new HttpException(companyIdRequired, HttpStatus.BAD_REQUEST);
        }
        return this.notificationService.remove(req.user, id, userId, companyId);
    }
}
