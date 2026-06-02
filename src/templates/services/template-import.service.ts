import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RlsUserContext } from '../../common/interfaces/rls-user-context.interface';
import {
  companyIdRequiredToImport,
  templateNotFound,
  cannotImportArchived,
  invalidOrCorruptXlsx,
  xlsxHasNoSheets,
  xlsxHasNoDataRows,
} from '../../utils/constant';
import {
  TemplateStatus,
  QuestionResponseType,
  DefectSeverity,
} from '@prisma/client';
import * as XLSX from 'xlsx';

@Injectable()
export class TemplateImportService {
  private readonly logger = new Logger(TemplateImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  async importFromXlsx(
    user: RlsUserContext,
    companyId: string,
    templateId: string,
    buffer: Buffer,
  ): Promise<{
    sectionsCreated: number;
    questionsCreated: number;
    warnings: string[];
  }> {
    if (!companyId) {
      throw new HttpException(
        companyIdRequiredToImport,
        HttpStatus.BAD_REQUEST,
      );
    }

    return await this.prisma.withRLS(user, async (tx) => {
      const template = await tx.inspectionTemplate.findFirst({
        where: { id: templateId, companyId, isDeleted: false },
      });

      if (!template) {
        throw new HttpException(templateNotFound, HttpStatus.NOT_FOUND);
      }

      if (template.status === TemplateStatus.ARCHIVED) {
        throw new HttpException(
          cannotImportArchived,
          HttpStatus.BAD_REQUEST,
        );
      }

      let workbook: XLSX.WorkBook;
      try {
        workbook = XLSX.read(buffer, {
          type: 'buffer',
          cellText: true,
          cellDates: false,
        });
      } catch {
        throw new HttpException(
          invalidOrCorruptXlsx,
          HttpStatus.BAD_REQUEST,
        );
      }

      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        throw new HttpException(xlsxHasNoSheets, HttpStatus.BAD_REQUEST);
      }

      const rows: any[][] = XLSX.utils.sheet_to_json(
        workbook.Sheets[sheetName],
        { header: 1, defval: '', raw: false },
      );

      if (rows.length < 2) {
        throw new HttpException(
          xlsxHasNoDataRows,
          HttpStatus.BAD_REQUEST,
        );
      }

      const warnings: string[] = [];
      const sectionMap = new Map<string, string>(); // code → DB id
      let questionsCreated = 0;
      let sectionsCreated = 0;

      // Loop through all data rows (skipping the header at index 0)
      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (!row || row.length === 0) continue;

        const [
          sectionCode,
          sectionTitle,
          qCode,
          qText,
          guidance,
          responseTypeRaw,
          severityRaw,
          mandatoryRaw,
          evidenceRaw,
          deptRaw,
        ] = row;

        if (!sectionCode?.toString().trim() || !qCode?.toString().trim()) {
          warnings.push(
            `Row ${i + 1}: Missing section code or question code — skipped`,
          );
          continue;
        }

        const sCode = sectionCode.toString().trim().toUpperCase();
        const sTitle = sectionTitle?.toString().trim() || sCode;

        // 1. Idempotently Upsert Section
        if (!sectionMap.has(sCode)) {
          const existingSection = await tx.templateSection.findFirst({
            where: { templateId, code: sCode, isDeleted: false },
          });

          if (existingSection) {
            sectionMap.set(sCode, existingSection.id);
          } else {
            const createdSection = await tx.templateSection.create({
              data: {
                templateId,
                code: sCode,
                title: sTitle,
                sortOrder: sectionMap.size,
              },
            });
            sectionMap.set(sCode, createdSection.id);
            sectionsCreated++;
          }
        }

        const sectionId = sectionMap.get(sCode)!;

        // 2. Coerce & validate Response Type
        const rtRaw = (
          responseTypeRaw?.toString().trim().toUpperCase() || 'OK_NOTOK'
        ).replace(/[-\s]/g, '_');
        const validResponseTypes = Object.values(
          QuestionResponseType,
        ) as string[];
        const responseType = validResponseTypes.includes(rtRaw)
          ? (rtRaw as QuestionResponseType)
          : QuestionResponseType.OK_NOTOK;

        if (!validResponseTypes.includes(rtRaw)) {
          warnings.push(
            `Row ${
              i + 1
            } (${qCode}): Unknown response type '${responseTypeRaw}' — defaulted to OK_NOTOK`,
          );
        }

        // 3. Coerce & validate Default Severity
        const sevRaw = severityRaw?.toString().trim().toUpperCase() || 'HIGH';
        const validSeverities = Object.values(DefectSeverity) as string[];
        const defaultSeverity = validSeverities.includes(sevRaw)
          ? (sevRaw as DefectSeverity)
          : DefectSeverity.HIGH;

        if (!validSeverities.includes(sevRaw)) {
          warnings.push(
            `Row ${
              i + 1
            } (${qCode}): Unknown severity '${severityRaw}' — defaulted to HIGH`,
          );
        }

        // 4. Idempotently Upsert Question
        const existingQuestion = await tx.templateQuestion.findFirst({
          where: {
            sectionId,
            code: qCode.toString().trim().toUpperCase(),
            isDeleted: false,
          },
        });

        const questionData = {
          code: qCode.toString().trim().toUpperCase(),
          text: qText?.toString().trim() || '',
          guidanceNote: guidance?.toString().trim() || null,
          responseType,
          defaultSeverity,
          isMandatory: mandatoryRaw?.toString().trim().toUpperCase() !== 'N',
          requiresEvidenceIfFail:
            evidenceRaw?.toString().trim().toUpperCase() === 'Y',
          defaultDept: deptRaw?.toString().trim() || null,
          sortOrder: questionsCreated,
          isActive: true,
          templateId,
        };

        if (!questionData.text) {
          warnings.push(
            `Row ${i + 1} (${qCode}): Empty question text — skipped`,
          );
          continue;
        }

        if (existingQuestion) {
          await tx.templateQuestion.update({
            where: { id: existingQuestion.id },
            data: questionData,
          });
        } else {
          await tx.templateQuestion.create({
            data: { sectionId, ...questionData },
          });
          questionsCreated++;
        }
      }

      // Update template metadata
      await tx.inspectionTemplate.update({
        where: { id: templateId },
        data: {
          importedFrom: `xlsx-import-${new Date().toISOString().split('T')[0]}`,
        },
      });

      this.logger.log(
        `Template ${templateId}: imported ${questionsCreated} questions across ${sectionsCreated} sections`,
      );
      return { sectionsCreated, questionsCreated, warnings };
    });
  }
}
