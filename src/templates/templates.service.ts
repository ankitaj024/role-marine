import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import {
  RlsUserContext,
  getRoleName,
} from '../common/interfaces/rls-user-context.interface';
import { response, errorResponse } from '../utils/common';
import { internalServerError, pleaseProvideValidId } from '../utils/constant';
import {
  TemplateStatus,
  TemplateCategory,
  QuestionResponseType,
  DefectSeverity,
} from '@prisma/client';

const TEMPLATE_MANAGER_ROLES = [
  'SUPER-ADMIN',
  'system administrator',
  'fleet manager',
];

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  private checkManagerPermissions(user: RlsUserContext) {
    const roleName = getRoleName(user);
    if (!TEMPLATE_MANAGER_ROLES.includes(roleName)) {
      throw new HttpException(
        'Insufficient permissions to manage templates',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  // ── 1. CREATE DRAFT TEMPLATE ──────────────────────────────────────
  async create(
    user: RlsUserContext,
    dto: CreateTemplateDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);
      if (!companyId) {
        throw new HttpException(
          'Company ID is required to create a template',
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.create({
          data: {
            companyId,
            name: dto.name.trim(),
            category: dto.category,
            version: dto.version || '1.0',
            status: TemplateStatus.DRAFT,
            description: dto.description || null,
            applicableTypes: dto.applicableTypes || [],
            importedFrom: dto.importedFrom || null,
            createdById: user.userType === 'admin' ? null : user.id,
            roleId: dto.roleId || null,
          },
        });

        return response(
          HttpStatus.CREATED,
          'Template created successfully',
          template,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 2. GET ALL TEMPLATES (PAGINATED) ──────────────────────────────
  async findAll(
    user: RlsUserContext,
    companyId: string,
    search = '',
    page = 1,
    limit = 10,
    category?: TemplateCategory,
    status?: TemplateStatus,
    roleId?: string,
  ) {
    try {
      if (!companyId) {
        throw new HttpException(
          'Company ID is required to access templates',
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const where: any = {
          companyId,
          isDeleted: false,
          name: { contains: search, mode: 'insensitive' },
        };

        if (category) where.category = category;
        if (status) where.status = status;
        if (roleId) where.roleId = roleId;

        const [templates, total] = await Promise.all([
          tx.inspectionTemplate.findMany({
            where,
            skip: (page - 1) * limit,
            take: limit,
            include: {
              createdBy: { select: { id: true, name: true, email: true } },
              role: { select: { id: true, name: true } },
              _count: { select: { sections: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
          tx.inspectionTemplate.count({ where }),
        ]);

        return response(HttpStatus.OK, 'Templates retrieved successfully', {
          templates,
          total,
          page,
          limit,
        });
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 3. GET SINGLE TEMPLATE WITH FULL TREE ─────────────────────────
  async findOne(user: RlsUserContext, id: string, companyId: string) {
    try {
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
            role: { select: { id: true, name: true } },
            sections: {
              where: { isDeleted: false },
               include: {
                subsections: {
                  where: { isDeleted: false },
                  orderBy: { sortOrder: 'asc' },
                },
                questions: {
                  where: { isActive: true, isDeleted: false },
                  orderBy: { sortOrder: 'asc' },
                },
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        return response(
          HttpStatus.OK,
          'Template retrieved successfully',
          template,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 4. PUBLISH TEMPLATE ──────────────────────────────────────────
  async publish(user: RlsUserContext, id: string, companyId: string) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            'Cannot publish an archived template',
            HttpStatus.BAD_REQUEST,
          );
        }

        const sectionCount = await tx.templateSection.count({
          where: { templateId: id, isDeleted: false },
        });

        if (sectionCount === 0) {
          throw new HttpException(
            'Template must have at least one section before publishing',
            HttpStatus.BAD_REQUEST,
          );
        }

        const updated = await tx.inspectionTemplate.update({
          where: { id },
          data: {
            status: TemplateStatus.PUBLISHED,
            publishedAt: new Date(),
            publishedBy: user.id,
          },
        });

        return response(
          HttpStatus.OK,
          'Template published successfully',
          updated,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 5. ARCHIVE TEMPLATE ──────────────────────────────────────────
  async archive(user: RlsUserContext, id: string, companyId: string) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        const updated = await tx.inspectionTemplate.update({
          where: { id },
          data: {
            status: TemplateStatus.ARCHIVED,
            archivedAt: new Date(),
            archivedBy: user.id,
          },
        });

        return response(
          HttpStatus.OK,
          'Template archived successfully',
          updated,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 6. CLONE TEMPLATE (DEEP COPY) ─────────────────────────────────
  async clone(user: RlsUserContext, id: string, companyId: string) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const source = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
          include: {
            sections: {
              where: { isDeleted: false },
              include: {
                subsections: {
                  where: { isDeleted: false },
                },
                questions: {
                  where: { isActive: true, isDeleted: false },
                },
              },
            },
          },
        });

        if (!source) {
          throw new HttpException(
            'Source template not found',
            HttpStatus.NOT_FOUND,
          );
        }

        // Create new draft template copy
        const clone = await tx.inspectionTemplate.create({
          data: {
            companyId,
            name: `${source.name} (Copy)`,
            category: source.category,
            version: '1.0',
            status: TemplateStatus.DRAFT,
            description: source.description,
            applicableTypes: source.applicableTypes,
            importedFrom: source.importedFrom,
            createdById: user.userType === 'admin' ? null : user.id,
            roleId: source.roleId,
          },
        });

        // Loop through and deep copy all sections, subsections, and questions
        for (const section of source.sections) {
          const createdSection = await tx.templateSection.create({
            data: {
              templateId: clone.id,
              code: section.code,
              title: section.title,
              sortOrder: section.sortOrder,
            },
          });

          // Track cloned subsections mapping to map questions correctly
          const subsectionMap = new Map<string, string>(); // oldId -> newId

          for (const sub of section.subsections) {
            const createdSub = await tx.templateSubsection.create({
              data: {
                sectionId: createdSection.id,
                code: sub.code,
                title: sub.title,
                sortOrder: sub.sortOrder,
              },
            });
            subsectionMap.set(sub.id, createdSub.id);
          }

          // Clone questions in this section
          for (const q of section.questions) {
            const targetSubId = q.subsectionId
              ? subsectionMap.get(q.subsectionId)
              : null;

            await tx.templateQuestion.create({
              data: {
                templateId: clone.id,
                sectionId: createdSection.id,
                subsectionId: targetSubId || null,
                code: q.code,
                text: q.text,
                guidanceNote: q.guidanceNote,
                evidenceNote: q.evidenceNote,
                responseType: q.responseType,
                isMandatory: q.isMandatory,
                defaultSeverity: q.defaultSeverity,
                defaultDept: q.defaultDept,
                requiresEvidenceIfFail: q.requiresEvidenceIfFail,
                sortOrder: q.sortOrder,
                isActive: true,
              },
            });
          }
        }

        return response(
          HttpStatus.CREATED,
          'Template cloned successfully',
          clone,
        );
      });
    } catch (error) {
      return errorResponse(
         error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 6.1. UPDATE TEMPLATE ──────────────────────────────────────────
  async update(
    user: RlsUserContext,
    id: string,
    dto: UpdateTemplateDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);
      if (!id) {
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            'Cannot modify an archived template',
            HttpStatus.BAD_REQUEST,
          );
        }

        const updated = await tx.inspectionTemplate.update({
          where: { id },
          data: {
            name: dto.name !== undefined ? dto.name.trim() : undefined,
            category: dto.category || undefined,
            version: dto.version || undefined,
            description:
              dto.description !== undefined
                ? dto.description?.trim() || null
                : undefined,
            applicableTypes: dto.applicableTypes || undefined,
            importedFrom:
              dto.importedFrom !== undefined
                ? dto.importedFrom?.trim() || null
                : undefined,
            roleId: dto.roleId !== undefined ? dto.roleId || null : undefined,
          },
        });

        return response(
          HttpStatus.OK,
          'Template updated successfully',
          updated,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 7. ADD QUESTION TO SECTION ────────────────────────────────────
  async addQuestion(
    user: RlsUserContext,
    templateId: string,
    dto: CreateQuestionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            'Cannot modify an archived template',
            HttpStatus.BAD_REQUEST,
          );
        }

        // Verify section exists and belongs to this template
        const section = await tx.templateSection.findFirst({
          where: { id: dto.sectionId, templateId, isDeleted: false },
        });

        if (!section) {
          throw new HttpException(
            'Section not found in this template',
            HttpStatus.NOT_FOUND,
          );
        }

        if (dto.subsectionId) {
          const sub = await tx.templateSubsection.findFirst({
            where: {
              id: dto.subsectionId,
              sectionId: dto.sectionId,
              isDeleted: false,
            },
          });
          if (!sub) {
            throw new HttpException(
              'Subsection not found in this section',
              HttpStatus.NOT_FOUND,
            );
          }
        }

        const existingQuestion = await tx.templateQuestion.findFirst({
          where: {
            sectionId: dto.sectionId,
            code: dto.code.trim().toUpperCase(),
            isDeleted: false,
          },
        });

        if (existingQuestion) {
          throw new HttpException(
            `Question with code "${dto.code}" already exists in this section`,
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.create({
          data: {
            templateId,
            sectionId: dto.sectionId,
            subsectionId: dto.subsectionId || null,
            code: dto.code.trim().toUpperCase(),
            text: dto.text.trim(),
            guidanceNote: dto.guidanceNote?.trim() || null,
            evidenceNote: dto.evidenceNote?.trim() || null,
            responseType: dto.responseType,
            isMandatory: dto.isMandatory ?? true,
            defaultSeverity: dto.defaultSeverity || DefectSeverity.HIGH,
            defaultDept: dto.defaultDept?.trim() || null,
            requiresEvidenceIfFail: dto.requiresEvidenceIfFail ?? false,
            sortOrder: dto.sortOrder ?? 0,
            isActive: true,
          },
        });

        return response(
          HttpStatus.CREATED,
          'Question added successfully',
          question,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 8. UPDATE QUESTION ───────────────────────────────────────────
  async updateQuestion(
    user: RlsUserContext,
    templateId: string,
    qid: string,
    dto: UpdateQuestionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            'Cannot modify questions of an archived template',
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.findFirst({
          where: { id: qid, templateId, isDeleted: false },
        });

        if (!question) {
          throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
        }

        if (dto.code) {
          const duplicate = await tx.templateQuestion.findFirst({
            where: {
              sectionId: question.sectionId,
              code: dto.code.trim().toUpperCase(),
              id: { not: qid },
              isDeleted: false,
            },
          });
          if (duplicate) {
            throw new HttpException(
              `Another question already uses code "${dto.code}" in this section`,
              HttpStatus.BAD_REQUEST,
            );
          }
        }

        const updated = await tx.templateQuestion.update({
          where: { id: qid },
          data: {
            code: dto.code ? dto.code.trim().toUpperCase() : undefined,
            text: dto.text ? dto.text.trim() : undefined,
            guidanceNote:
              dto.guidanceNote !== undefined
                ? dto.guidanceNote?.trim() || null
                : undefined,
            evidenceNote:
              dto.evidenceNote !== undefined
                ? dto.evidenceNote?.trim() || null
                : undefined,
            responseType: dto.responseType || undefined,
            isMandatory:
              dto.isMandatory !== undefined ? dto.isMandatory : undefined,
            defaultSeverity: dto.defaultSeverity || undefined,
            defaultDept:
              dto.defaultDept !== undefined
                ? dto.defaultDept?.trim() || null
                : undefined,
            requiresEvidenceIfFail:
              dto.requiresEvidenceIfFail !== undefined
                ? dto.requiresEvidenceIfFail
                : undefined,
            sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : undefined,
          },
        });

        return response(
          HttpStatus.OK,
          'Question updated successfully',
          updated,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── 9. SOFT-DISABLE QUESTION ─────────────────────────────────────
  async deleteQuestion(
    user: RlsUserContext,
    templateId: string,
    qid: string,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException('Template not found', HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            'Cannot modify an archived template',
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.findFirst({
          where: { id: qid, templateId, isDeleted: false },
        });

        if (!question) {
          throw new HttpException('Question not found', HttpStatus.NOT_FOUND);
        }

        // Deactivate & soft delete
        await tx.templateQuestion.update({
          where: { id: qid },
          data: {
            isActive: false,
            isDeleted: true,
          },
        });

        return response(
          HttpStatus.OK,
          'Question deactivated successfully',
          null,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }
}
