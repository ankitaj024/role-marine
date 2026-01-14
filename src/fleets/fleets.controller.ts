import {
    Controller,
    Get,
    Post,
    Body,
    Patch,
    Param,
    Delete,
    Query,
    UseGuards,
    Request,
    ParseUUIDPipe,
    DefaultValuePipe,
    ParseIntPipe,
} from '@nestjs/common';
import { FleetsService } from './fleets.service';
import { CreateFleetDto } from './dto/create-fleet.dto';
import { UpdateFleetDto } from './dto/update-fleet.dto';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Fleets')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('fleets')
export class FleetsController {
    constructor(private readonly fleetsService: FleetsService) { }

    @Post()
    @Roles('SUPER-ADMIN', 'system administrator')
    @ApiOperation({ summary: 'Create a new fleet' })
    @ApiResponse({ status: 201, description: 'Fleet created successfully' })
    create(@Body() createFleetDto: CreateFleetDto) {
        return this.fleetsService.create(createFleetDto);
    }

    @Get()
    @Roles('SUPER-ADMIN', 'system administrator', 'user')
    @ApiOperation({ summary: 'Get all fleets (filtered by company)' })
    @ApiQuery({ name: 'companyId', required: true, type: String })
    @ApiQuery({ name: 'search', required: false, type: String })
    @ApiQuery({ name: 'page', required: false, type: Number })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    findAll(
        @Query('companyId') companyId: string,
        @Query('search') search?: string,
        @Query('page', new DefaultValuePipe(1), ParseIntPipe) page?: number,
        @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit?: number,
    ) {
        return this.fleetsService.findAll(companyId, search, page, limit);
    }
    @Get(':id')
    @Roles('SUPER-ADMIN', 'system administrator', 'user')
    @ApiOperation({ summary: 'Get fleet by ID' })
    findOne(@Param('id', new ParseUUIDPipe()) id: string) {
        return this.fleetsService.findOne(id);
    }

    @Patch(':id')
    @Roles('SUPER-ADMIN', 'system administrator')
    @ApiOperation({ summary: 'Update fleet' })
    update(@Param('id', new ParseUUIDPipe()) id: string, @Body() updateFleetDto: UpdateFleetDto) {
        return this.fleetsService.update(id, updateFleetDto);
    }

    @Delete(':id')
    @Roles('SUPER-ADMIN', 'system administrator')
    @ApiOperation({ summary: 'Delete fleet' })
    remove(@Param('id', new ParseUUIDPipe()) id: string) {
        return this.fleetsService.remove(id);
    }
}
