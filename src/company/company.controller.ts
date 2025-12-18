import { Controller, Get, Post, Body, Patch, Param, Query, UseGuards, Request, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { CompanyService } from './company.service';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@ApiTags('Company')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('company')
export class CompanyController {
  constructor(private readonly companyService: CompanyService) { }

  @Roles('SUPER-ADMIN', 'system administrator')
  @Get()
  @ApiOperation({ summary: 'Get company by ID' })
  @ApiQuery({ name: 'id', type: String, description: 'Company ID', required: false })
  @ApiResponse({ status: 200, description: 'Company found successfully' })
  @ApiResponse({ status: 404, description: 'Company not found' })
  findOne(@Query('id', new ParseUUIDPipe()) id: string, @Request() req: any) {
    const role = req.user.role
    if (!id && req.user.companyId) {
       id = req.user.companyId
    }
    return this.companyService.findCompanyById(id, role);
  }

  @Roles('SUPER-ADMIN', 'system administrator')
  @Patch(':id')
  @ApiOperation({ summary: 'Update company by ID' })
  @ApiQuery({ name: 'id', type: String, description: 'Company ID', required:false })
  @ApiBody({ type: UpdateCompanyDto })
  @ApiResponse({ status: 200, description: 'Company updated successfully' })
  @ApiResponse({ status: 404, description: 'Company not found' })
  updateCompany(@Param('id', new ParseUUIDPipe()) id: string, @Body() updateCompanyDto: UpdateCompanyDto, @Request() req: any ) {
    const role = req.user.role
    if (!id && req.user.companyId) {
      id = req.user.companyId
   }
    return this.companyService.updateCompany(id, updateCompanyDto, role);
  }
}

