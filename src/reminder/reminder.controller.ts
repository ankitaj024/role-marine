import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Request,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { ReminderService } from './reminder.service';
import { CreateReminderDto } from './dto/create-reminder.dto';
import { UpdateReminderDto } from './dto/update-reminder.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

@ApiTags('Reminders')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reminders')
export class ReminderController {
  constructor(private readonly reminderService: ReminderService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new reminder schedule' })
  @ApiBody({ type: CreateReminderDto })
  @ApiResponse({ status: 201, description: 'Reminder schedule created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  create(@Body() createReminderDto: CreateReminderDto, @Request() req: any) {
    return this.reminderService.create(req.user, createReminderDto);
  }

  @Get()
  @ApiOperation({ summary: 'Retrieve all reminder schedules for logged-in user' })
  @ApiResponse({ status: 200, description: 'Reminder schedules retrieved successfully' })
  findAll(@Request() req: any) {
    return this.reminderService.findAll(req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Retrieve specific reminder schedule by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Reminder ID' })
  @ApiResponse({ status: 200, description: 'Reminder schedule retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Reminder not found' })
  findOne(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.reminderService.findOne(req.user, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update or toggle a reminder schedule by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Reminder ID' })
  @ApiBody({ type: UpdateReminderDto })
  @ApiResponse({ status: 200, description: 'Reminder schedule updated successfully' })
  @ApiResponse({ status: 404, description: 'Reminder not found' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateReminderDto: UpdateReminderDto,
    @Request() req: any,
  ) {
    return this.reminderService.update(req.user, id, updateReminderDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete specific reminder schedule by ID' })
  @ApiParam({ name: 'id', type: String, description: 'Reminder ID' })
  @ApiResponse({ status: 200, description: 'Reminder schedule deleted successfully' })
  @ApiResponse({ status: 404, description: 'Reminder not found' })
  remove(@Param('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    return this.reminderService.remove(req.user, id);
  }
}
