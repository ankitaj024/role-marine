import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { CreateSubsectionDto } from './dto/create-subsection.dto';
import { UpdateSubsectionDto } from './dto/update-subsection.dto';
import { PublishTemplateDto } from './dto/publish-template.dto';
import { randomUUID } from 'crypto';
import { ROLES } from '../utils/roles.constant';
import {
  RlsUserContext,
  getRoleName,
} from '../common/interfaces/rls-user-context.interface';
import { response, errorResponse } from '../utils/common';
import {
  internalServerError,
  pleaseProvideValidId,
  templateNotFound,
  questionNotFound,
  sectionNotFound,
  subsectionNotFound,
  sourceTemplateNotFound,
  insufficientPermissionsToManageTemplates,
  companyIdRequiredToCreateTemplate,
  companyIdRequiredToAccessTemplates,
  templateAlreadyPublished,
  cannotPublishArchivedTemplate,
  templateMustHaveSectionBeforePublishing,
  cannotModifyArchivedTemplate,
  cannotModifyQuestionsOfArchivedTemplate,
  sectionNotFoundInTemplate,
  subsectionNotFoundInSection,
  parentSectionNotFoundInTemplate,
  canOnlyCreateDraftFromPublished,
  templatesRetrievedSuccessfully,
  templateCreatedSuccessfully,
  templateRetrievedSuccessfully,
  templatePublishedSuccessfully,
  templateArchivedSuccessfully,
  templateClonedSuccessfully,
  templateUpdatedSuccessfully,
  questionAddedSuccessfully,
  questionUpdatedSuccessfully,
  questionDeactivatedSuccessfully,
  sectionCreatedSuccessfully,
  sectionUpdatedSuccessfully,
  sectionDeletedSuccessfully,
  subsectionCreatedSuccessfully,
  subsectionUpdatedSuccessfully,
  subsectionDeletedSuccessfully,
  returnedExistingDraftVersion,
  draftVersionCreatedSuccessfully,
  templateVersionHistoryRetrievedSuccessfully,
  questionCodeAlreadyExists,
  questionCodeAlreadyUsed,
  sectionCodeAlreadyExists,
  sectionCodeAlreadyUsed,
  subsectionCodeAlreadyExists,
  subsectionCodeAlreadyUsed,
} from '../utils/constant';
import {
  TemplateStatus,
  QuestionResponseType,
  DefectSeverity,
} from '@prisma/client';

const TEMPLATE_MANAGER_ROLES: string[] = [
  ROLES.SUPER_ADMIN,
  ROLES.HSSEQ_MANAGER_DPA,
];

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) { }

  private checkManagerPermissions(user: RlsUserContext) {
    const roleName = getRoleName(user);
    if (!TEMPLATE_MANAGER_ROLES.includes(roleName)) {
      throw new HttpException(
        insufficientPermissionsToManageTemplates,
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
          companyIdRequiredToCreateTemplate,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const groupId = randomUUID();

        const template = await tx.inspectionTemplate.create({
          data: {
            companyId,
            name: dto.name.trim(),
            category: dto.category,
            version: dto.version || '1.0',
            status: TemplateStatus.DRAFT,
            description: dto.description || null,
            applicableTypes: dto.applicableTypes || [],
            Applicable_vessel_types_harbour: dto.Applicable_vessel_types_harbour || [],
            Applicable_vessel_types_OSV: dto.Applicable_vessel_types_OSV || [],
            Applicable_vessel_types_JUB: dto.Applicable_vessel_types_JUB || [],
            importedFrom: dto.importedFrom || null,
            createdById: user.userType === 'admin' ? null : user.id,
            roleId: dto.roleId || null,
            inspectionType: (dto.inspectionType as any) || null,
            groupId,
          },
        });

        return response(
          HttpStatus.CREATED,
          templateCreatedSuccessfully,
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
    category?: string,
    status?: TemplateStatus,
    roleId?: string,
  ) {
    try {
      if (!companyId) {
        throw new HttpException(
          companyIdRequiredToAccessTemplates,
          HttpStatus.BAD_REQUEST,
        );
      }

      return await this.prisma.withRLS(user, async (tx) => {
        const roleName = getRoleName(user);
        const isDPA = TEMPLATE_MANAGER_ROLES.includes(roleName);

        const where: any = {
          companyId,
          isDeleted: false,
          name: { contains: search, mode: 'insensitive' },
        };

        if (category) where.category = category;
        if (roleId) where.roleId = roleId;

        // Visibility restrictions
        if (!isDPA) {
          // Normal users only see live (published) templates
          where.status = TemplateStatus.PUBLISHED;
        } else {
          // DPA can filter by status
          if (status) {
            where.status = status;
          } else {
            // Default list for DPA shows Drafts and Published templates, excludes Archived
            where.status = { in: [TemplateStatus.PUBLISHED, TemplateStatus.DRAFT] };
          }
        }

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

        // Fetch question counts for returned templates in one batch query
        const templateIds = templates.map((t) => t.id);
        const questionCounts = await tx.templateQuestion.groupBy({
          by: ['templateId'],
          where: {
            templateId: { in: templateIds },
            isActive: true,
            isDeleted: false,
          },
          _count: { id: true },
        });

        const questionCountMap = new Map(
          questionCounts.map((qc) => [qc.templateId, qc._count.id]),
        );

        const templatesWithCounts = templates.map((t) => {
          const questions = questionCountMap.get(t.id) ?? 0;
          return {
            ...t,
            _count: t._count ? { ...t._count, questions } : { sections: 0, questions },
          };
        });

        return response(HttpStatus.OK, templatesRetrievedSuccessfully, {
          templates: templatesWithCounts,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        const roleName = getRoleName(user);
        const isDPA = TEMPLATE_MANAGER_ROLES.includes(roleName);

        if (!isDPA && template.status !== TemplateStatus.PUBLISHED) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        // Compute total question count across all active sections
        const questionCount = await tx.templateQuestion.count({
          where: { templateId: id, isActive: true, isDeleted: false },
        });

        return response(
          HttpStatus.OK,
          templateRetrievedSuccessfully,
          { ...template, questionCount },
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
  async publish(
    user: RlsUserContext,
    id: string,
    companyId: string,
    dto?: PublishTemplateDto,
  ) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.PUBLISHED) {
          throw new HttpException(
            templateAlreadyPublished,
            HttpStatus.BAD_REQUEST,
          );
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotPublishArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const sectionCount = await tx.templateSection.count({
          where: { templateId: id, isDeleted: false },
        });

        if (sectionCount === 0) {
          throw new HttpException(
            templateMustHaveSectionBeforePublishing,
            HttpStatus.BAD_REQUEST,
          );
        }

        const groupId = template.groupId || template.id;

        // Auto-archive the previous active published version within the same template group
        await tx.inspectionTemplate.updateMany({
          where: {
            groupId,
            companyId,
            status: TemplateStatus.PUBLISHED,
            id: { not: id },
            isDeleted: false,
          },
          data: {
            status: TemplateStatus.ARCHIVED,
            archivedAt: new Date(),
            archivedBy: user.id,
          },
        });

        const updated = await tx.inspectionTemplate.update({
          where: { id },
          data: {
            status: TemplateStatus.PUBLISHED,
            version: dto?.version ? dto.version.trim() : template.version,
            publishedAt: new Date(),
            publishedBy: user.id,
            groupId,
          },
        });

        return response(
          HttpStatus.OK,
          templatePublishedSuccessfully,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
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
          templateArchivedSuccessfully,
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
            sourceTemplateNotFound,
            HttpStatus.NOT_FOUND,
          );
        }

        const newGroupId = randomUUID();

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
            Applicable_vessel_types_harbour: source.Applicable_vessel_types_harbour,
            Applicable_vessel_types_OSV: source.Applicable_vessel_types_OSV,
            Applicable_vessel_types_JUB: source.Applicable_vessel_types_JUB,
            importedFrom: source.importedFrom,
            createdById: user.userType === 'admin' ? null : user.id,
            roleId: source.roleId,
            inspectionType: source.inspectionType,
            groupId: newGroupId,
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
          templateClonedSuccessfully,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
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
            Applicable_vessel_types_harbour: dto.Applicable_vessel_types_harbour || undefined,
            Applicable_vessel_types_OSV: dto.Applicable_vessel_types_OSV || undefined,
            Applicable_vessel_types_JUB: dto.Applicable_vessel_types_JUB || undefined,
            importedFrom:
              dto.importedFrom !== undefined
                ? dto.importedFrom?.trim() || null
                : undefined,
            roleId: dto.roleId !== undefined ? dto.roleId || null : undefined,
            inspectionType: dto.inspectionType !== undefined ? (dto.inspectionType as any) || null : undefined,
          },
        });

        return response(
          HttpStatus.OK,
          templateUpdatedSuccessfully,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        // Verify section exists and belongs to this template
        const section = await tx.templateSection.findFirst({
          where: { id: dto.sectionId, templateId, isDeleted: false },
        });

        if (!section) {
          throw new HttpException(
            sectionNotFoundInTemplate,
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
              subsectionNotFoundInSection,
              HttpStatus.NOT_FOUND,
            );
          }
        }

        let finalCode = dto.code ? dto.code.trim().toUpperCase() : '';
        if (!finalCode) {
          const prefix = section.title
            .replace(/[^a-zA-Z]/g, '')
            .slice(0, 3)
            .toUpperCase();
          const questionCount = await tx.templateQuestion.count({
            where: { sectionId: dto.sectionId },
          });
          const nextNumber = questionCount + 1;
          const paddedNumber = String(nextNumber).padStart(3, '0');
          finalCode = `${prefix}${paddedNumber}`;
        }

        const existingQuestion = await tx.templateQuestion.findFirst({
          where: {
            sectionId: dto.sectionId,
            code: finalCode,
            isDeleted: false,
          },
        });

        if (existingQuestion) {
          throw new HttpException(
            questionCodeAlreadyExists(finalCode),
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.create({
          data: {
            templateId,
            sectionId: dto.sectionId,
            subsectionId: dto.subsectionId || null,
            code: finalCode,
            text: dto.text.trim(),
            guidanceNote: dto.guidanceNote?.trim() || null,
            evidenceNote: dto.evidenceNote?.trim() || null,
            responseType: dto.responseType,
            isMandatory: dto.isMandatory ?? true,
            defaultSeverity: dto.defaultSeverity || DefectSeverity.HIGH,
            defaultDept: dto.defaultDept?.trim() || null,
            requiresEvidenceIfFail: dto.requiresEvidenceIfFail ?? false,
            applicableVesselTypes: dto.applicableVesselTypes || [],
            sortOrder: dto.sortOrder ?? 0,
            isActive: true,
          },
        });

        return response(
          HttpStatus.CREATED,
          questionAddedSuccessfully,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyQuestionsOfArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.findFirst({
          where: { id: qid, templateId, isDeleted: false },
        });

        if (!question) {
          throw new HttpException(questionNotFound, HttpStatus.NOT_FOUND);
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
              questionCodeAlreadyUsed(dto.code),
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
            applicableVesselTypes: dto.applicableVesselTypes || undefined,
            sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : undefined,
          },
        });

        return response(
          HttpStatus.OK,
          questionUpdatedSuccessfully,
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
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const question = await tx.templateQuestion.findFirst({
          where: { id: qid, templateId, isDeleted: false },
        });

        if (!question) {
          throw new HttpException(questionNotFound, HttpStatus.NOT_FOUND);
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
          questionDeactivatedSuccessfully,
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

  // ── SECTION CRUD METHODS ──────────────────────────────────────────
  async addSection(
    user: RlsUserContext,
    templateId: string,
    dto: CreateSectionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const existingSection = await tx.templateSection.findFirst({
          where: {
            templateId,
            code: dto.code.trim().toUpperCase(),
            isDeleted: false,
          },
        });

        if (existingSection) {
          throw new HttpException(
            sectionCodeAlreadyExists(dto.code),
            HttpStatus.BAD_REQUEST,
          );
        }

        const section = await tx.templateSection.create({
          data: {
            templateId,
            code: dto.code.trim().toUpperCase(),
            title: dto.title.trim(),
            sortOrder: dto.sortOrder ?? 0,
          },
        });

        return response(
          HttpStatus.CREATED,
          sectionCreatedSuccessfully,
          section,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async updateSection(
    user: RlsUserContext,
    templateId: string,
    sectionId: string,
    dto: UpdateSectionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const section = await tx.templateSection.findFirst({
          where: { id: sectionId, templateId, isDeleted: false },
        });

        if (!section) {
          throw new HttpException(sectionNotFound, HttpStatus.NOT_FOUND);
        }

        if (dto.code) {
          const duplicate = await tx.templateSection.findFirst({
            where: {
              templateId,
              code: dto.code.trim().toUpperCase(),
              id: { not: sectionId },
              isDeleted: false,
            },
          });
          if (duplicate) {
            throw new HttpException(
              sectionCodeAlreadyUsed(dto.code),
              HttpStatus.BAD_REQUEST,
            );
          }
        }

        const updated = await tx.templateSection.update({
          where: { id: sectionId },
          data: {
            code: dto.code ? dto.code.trim().toUpperCase() : undefined,
            title: dto.title ? dto.title.trim() : undefined,
            sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : undefined,
          },
        });

        return response(HttpStatus.OK, sectionUpdatedSuccessfully, updated);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async deleteSection(
    user: RlsUserContext,
    templateId: string,
    sectionId: string,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const section = await tx.templateSection.findFirst({
          where: { id: sectionId, templateId, isDeleted: false },
        });

        if (!section) {
          throw new HttpException(sectionNotFound, HttpStatus.NOT_FOUND);
        }

        // Soft delete the section
        await tx.templateSection.update({
          where: { id: sectionId },
          data: { isDeleted: true },
        });

        // Cascade soft delete subsections
        await tx.templateSubsection.updateMany({
          where: { sectionId, isDeleted: false },
          data: { isDeleted: true },
        });

        // Cascade soft delete questions
        await tx.templateQuestion.updateMany({
          where: { sectionId, isDeleted: false },
          data: { isDeleted: true, isActive: false },
        });

        return response(HttpStatus.OK, sectionDeletedSuccessfully, null);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── SUBSECTION CRUD METHODS ───────────────────────────────────────
  async addSubsection(
    user: RlsUserContext,
    templateId: string,
    dto: CreateSubsectionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const section = await tx.templateSection.findFirst({
          where: { id: dto.sectionId, templateId, isDeleted: false },
        });

        if (!section) {
          throw new HttpException(
            parentSectionNotFoundInTemplate,
            HttpStatus.NOT_FOUND,
          );
        }

        const existingSub = await tx.templateSubsection.findFirst({
          where: {
            sectionId: dto.sectionId,
            code: dto.code.trim().toUpperCase(),
            isDeleted: false,
          },
        });

        if (existingSub) {
          throw new HttpException(
            subsectionCodeAlreadyExists(dto.code),
            HttpStatus.BAD_REQUEST,
          );
        }

        const subsection = await tx.templateSubsection.create({
          data: {
            sectionId: dto.sectionId,
            code: dto.code.trim().toUpperCase(),
            title: dto.title.trim(),
            sortOrder: dto.sortOrder ?? 0,
          },
        });

        return response(
          HttpStatus.CREATED,
          subsectionCreatedSuccessfully,
          subsection,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  async updateSubsection(
    user: RlsUserContext,
    templateId: string,
    subsectionId: string,
    dto: UpdateSubsectionDto,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const subsection = await tx.templateSubsection.findFirst({
          where: { id: subsectionId, isDeleted: false },
        });

        if (!subsection) {
          throw new HttpException(subsectionNotFound, HttpStatus.NOT_FOUND);
        }

        if (dto.code) {
          const duplicate = await tx.templateSubsection.findFirst({
            where: {
              sectionId: subsection.sectionId,
              code: dto.code.trim().toUpperCase(),
              id: { not: subsectionId },
              isDeleted: false,
            },
          });
          if (duplicate) {
            throw new HttpException(
              subsectionCodeAlreadyUsed(dto.code),
              HttpStatus.BAD_REQUEST,
            );
          }
        }

        const updated = await tx.templateSubsection.update({
          where: { id: subsectionId },
          data: {
            code: dto.code ? dto.code.trim().toUpperCase() : undefined,
            title: dto.title ? dto.title.trim() : undefined,
            sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : undefined,
          },
        });

        return response(
          HttpStatus.OK,
          subsectionUpdatedSuccessfully,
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

  async deleteSubsection(
    user: RlsUserContext,
    templateId: string,
    subsectionId: string,
    companyId: string,
  ) {
    try {
      this.checkManagerPermissions(user);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id: templateId, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        if (template.status === TemplateStatus.ARCHIVED) {
          throw new HttpException(
            cannotModifyArchivedTemplate,
            HttpStatus.BAD_REQUEST,
          );
        }

        const subsection = await tx.templateSubsection.findFirst({
          where: { id: subsectionId, isDeleted: false },
        });

        if (!subsection) {
          throw new HttpException(subsectionNotFound, HttpStatus.NOT_FOUND);
        }

        // Soft delete subsection
        await tx.templateSubsection.update({
          where: { id: subsectionId },
          data: { isDeleted: true },
        });

        // Cascade soft delete questions of this subsection
        await tx.templateQuestion.updateMany({
          where: { subsectionId, isDeleted: false },
          data: { isDeleted: true, isActive: false },
        });

        return response(HttpStatus.OK, subsectionDeletedSuccessfully, null);
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  // ── CREATE DRAFT VERSION OF EXISTING PUBLISHED TEMPLATE ───────────
  async createDraftFromPublished(user: RlsUserContext, id: string, companyId: string) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const source = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!source) {
          throw new HttpException(sourceTemplateNotFound, HttpStatus.NOT_FOUND);
        }

        if (source.status !== TemplateStatus.PUBLISHED) {
          throw new HttpException(
            canOnlyCreateDraftFromPublished,
            HttpStatus.BAD_REQUEST,
          );
        }

        // If the source template doesn't have a groupId, initialize it to its own ID
        const groupId = source.groupId || source.id;
        if (!source.groupId) {
          await tx.inspectionTemplate.update({
            where: { id: source.id },
            data: { groupId },
          });
        }

        // Check if an active DRAFT already exists in this template group (sharing the same groupId)
        const existingDraft = await tx.inspectionTemplate.findFirst({
          where: { groupId, companyId, status: TemplateStatus.DRAFT, isDeleted: false },
        });

        if (existingDraft) {
          return response(
            HttpStatus.OK,
            returnedExistingDraftVersion,
            existingDraft,
          );
        }

        // Generate auto-incremented minor version number
        const nextVersion = this.incrementMinorVersion(source.version);

        // Deep copy published template as a new DRAFT
        const draft = await tx.inspectionTemplate.create({
          data: {
            companyId,
            name: source.name,
            category: source.category,
            version: nextVersion,
            status: TemplateStatus.DRAFT,
            description: source.description,
            applicableTypes: source.applicableTypes,
            importedFrom: source.importedFrom,
            createdById: user.userType === 'admin' ? null : user.id,
            roleId: source.roleId,
            groupId,
          },
        });

        // Deep copy all sections, subsections, and questions
        const sections = await tx.templateSection.findMany({
          where: { templateId: source.id, isDeleted: false },
          include: {
            subsections: { where: { isDeleted: false } },
            questions: { where: { isActive: true, isDeleted: false } },
          },
        });

        for (const section of sections) {
          const createdSection = await tx.templateSection.create({
            data: {
              templateId: draft.id,
              code: section.code,
              title: section.title,
              sortOrder: section.sortOrder,
            },
          });

          const subsectionMap = new Map<string, string>();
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

          for (const q of section.questions) {
            const targetSubId = q.subsectionId ? subsectionMap.get(q.subsectionId) : null;
            await tx.templateQuestion.create({
              data: {
                templateId: draft.id,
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
          draftVersionCreatedSuccessfully,
          draft,
        );
      });
    } catch (error) {
      return errorResponse(
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
        error.message || internalServerError,
      );
    }
  }

  private incrementMinorVersion(version: string): string {
    const parts = version.split('.');
    if (parts.length === 2) {
      const major = parseInt(parts[0], 10);
      const minor = parseInt(parts[1], 10);
      if (!isNaN(major) && !isNaN(minor)) {
        return `${major}.${minor + 1}`;
      }
    }
    return '1.1'; // Default fallback
  }

  // ── GET TEMPLATE VERSION HISTORY ──────────────────────────────────
  async getVersionHistory(user: RlsUserContext, id: string, companyId: string) {
    try {
      this.checkManagerPermissions(user);
      if (!id)
        throw new HttpException(pleaseProvideValidId, HttpStatus.BAD_REQUEST);

      return await this.prisma.withRLS(user, async (tx) => {
        const template = await tx.inspectionTemplate.findFirst({
          where: { id, companyId, isDeleted: false },
        });

        if (!template) {
          throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
        }

        const history = await tx.inspectionTemplate.findMany({
          where: {
            companyId,
            isDeleted: false,
            ...(template.groupId
              ? { groupId: template.groupId }
              : { id: template.id }),
          },
          include: {
            createdBy: { select: { id: true, name: true, email: true } },
            role: { select: { id: true, name: true } },
            _count: { select: { sections: true } },
          },
          orderBy: [
            { createdAt: 'desc' },
          ],
        });

        const templateIds = history.map((t) => t.id);
        const questionCounts = await tx.templateQuestion.groupBy({
          by: ['templateId'],
          where: {
            templateId: { in: templateIds },
            isActive: true,
            isDeleted: false,
          },
          _count: { id: true },
        });

        const questionCountMap = new Map(
          questionCounts.map((qc) => [qc.templateId, qc._count.id]),
        );

        const historyWithCounts = history.map((t) => {
          const questions = questionCountMap.get(t.id) ?? 0;
          return {
            ...t,
            _count: t._count ? { ...t._count, questions } : { sections: 0, questions },
          };
        });

        return response(
          HttpStatus.OK,
          templateVersionHistoryRetrievedSuccessfully,
          historyWithCounts,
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
