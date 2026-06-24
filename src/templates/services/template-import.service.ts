import { Injectable, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RlsUserContext } from '../../common/interfaces/rls-user-context.interface';
import {
  companyIdRequiredToImport,
  invalidOrCorruptXlsx,
} from '../../utils/constant';
import {
  TemplateStatus,
  QuestionResponseType,
  DefectSeverity,
  InspectionType,
} from '@prisma/client';
import * as XLSX from 'xlsx';
import { randomUUID } from 'crypto';

@Injectable()
export class TemplateImportService {
  private readonly logger = new Logger(TemplateImportService.name);

  constructor(private readonly prisma: PrismaService) {}

  private parseSheetToNormalizedObjects(sheet: XLSX.WorkSheet): any[] {
    const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (rows.length === 0) return [];
    
    let headerRowIndex = 0;
    while (headerRowIndex < rows.length && rows[headerRowIndex].every(cell => !cell)) {
      headerRowIndex++;
    }
    if (headerRowIndex >= rows.length) return [];
    
    const headers = rows[headerRowIndex].map(h => h?.toString().trim().toLowerCase().replace(/[\s_]+/g, ''));
    
    const result: any[] = [];
    for (let i = headerRowIndex + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length === 0 || row.every(cell => cell === '')) continue;
      
      const obj: any = {};
      for (let j = 0; j < headers.length; j++) {
        const header = headers[j];
        if (header) {
          obj[header] = row[j] !== undefined ? row[j] : '';
        }
      }
      result.push(obj);
    }
    return result;
  }

  async importFromXlsx(
    user: RlsUserContext,
    companyId: string,
    buffer: Buffer,
  ): Promise<{
    templateId: string;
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

      const requiredSheets = ['MAIN_DATA', 'SECTIONS', 'QUESTIONS'];
      for (const sheet of requiredSheets) {
        if (!workbook.SheetNames.includes(sheet)) {
          throw new HttpException(
            `Required worksheet '${sheet}' is missing from the Excel file.`,
            HttpStatus.BAD_REQUEST,
          );
        }
      }

      const warnings: string[] = [];

      // 1. Parse MAIN_DATA sheet
      const mainDataSheet = workbook.Sheets['MAIN_DATA'];
      const mainRows: any[][] = XLSX.utils.sheet_to_json(mainDataSheet, { header: 1, defval: '' });
      const mainMap: Record<string, string> = {};
      for (const row of mainRows) {
        if (!row || row.length < 2) continue;
        const key = row[0]?.toString().trim().toLowerCase().replace(/[\s_]+/g, '');
        const val = row[1]?.toString().trim();
        if (key) {
          mainMap[key] = val || '';
        }
      }

      if (!mainMap['inspectiontemplatename']?.trim()) {
        throw new HttpException(
          "Inspection template name is required in MAIN_DATA sheet",
          HttpStatus.BAD_REQUEST,
        );
      }

      const inspectionTypeRaw = mainMap['inspectiontype']?.trim().toUpperCase();
      const inspectionType = inspectionTypeRaw === 'EXTERNAL' ? InspectionType.EXTERNAL : InspectionType.INTERNAL;
      if (inspectionTypeRaw && inspectionTypeRaw !== 'INTERNAL' && inspectionTypeRaw !== 'EXTERNAL') {
        warnings.push(`Unknown Inspection Type '${mainMap['inspectiontype']}' in MAIN_DATA — defaulted to INTERNAL`);
      }

      const applicableTypes = mainMap['vesseltypes']
        ? mainMap['vesseltypes'].split(',').map(t => t.trim()).filter(Boolean)
        : [];

      const Applicable_vessel_types_harbour = mainMap['applicablevesseltypesharbour']
        ? mainMap['applicablevesseltypesharbour'].split(',').map(t => t.trim()).filter(Boolean)
        : [];

      const Applicable_vessel_types_OSV = mainMap['applicablevesseltypesosv']
        ? mainMap['applicablevesseltypesosv'].split(',').map(t => t.trim()).filter(Boolean)
        : [];

      const Applicable_vessel_types_JUB = mainMap['applicablevesseltypesjub']
        ? mainMap['applicablevesseltypesjub'].split(',').map(t => t.trim()).filter(Boolean)
        : [];

      // Create new Template on the fly inside the transaction
      const groupId = randomUUID();
      const template = await tx.inspectionTemplate.create({
        data: {
          companyId,
          name: mainMap['inspectiontemplatename'],
          description: mainMap['inspectiondescription'] || null,
          inspectionType,
          category: mainMap['inspectioncategory'] || null,
          version: mainMap['templateversionnumber'] || '1.0',
          applicableTypes,
          Applicable_vessel_types_harbour,
          Applicable_vessel_types_OSV,
          Applicable_vessel_types_JUB,
          importedFrom: `xlsx-import-${new Date().toISOString().split('T')[0]}`,
          createdById: user.userType === 'admin' ? null : user.id,
          groupId,
          status: TemplateStatus.DRAFT,
        },
      });

      const templateId = template.id;

      // 2. Parse SECTIONS sheet
      const sectionsSheet = workbook.Sheets['SECTIONS'];
      const sectionRows = this.parseSheetToNormalizedObjects(sectionsSheet);

      const sectionCodeToId = new Map<string, string>();
      const sectionTitleToId = new Map<string, string>();
      const sectionIdToSubsections = new Map<string, Map<string, string>>();

      let sectionsCreated = 0;

      const normalizeTitle = (title: string): string => {
        return (title || '').toString().trim().toLowerCase();
      };

      for (let i = 0; i < sectionRows.length; i++) {
        const row = sectionRows[i];
        const sectionCode = row.sectioncode?.toString().trim().toUpperCase();
        const sectionTitle = row.sectiontitle?.toString().trim();

        if (!sectionCode) {
          warnings.push(`SECTIONS row ${i + 2}: Missing section code — skipped`);
          continue;
        }

        let sectionId: string;
        if (sectionCodeToId.has(sectionCode)) {
          sectionId = sectionCodeToId.get(sectionCode)!;
        } else {
          const existingSection = await tx.templateSection.findFirst({
            where: { templateId, code: sectionCode, isDeleted: false },
          });

          const sortOrder = isNaN(parseInt(row.sortorder, 10)) ? 0 : parseInt(row.sortorder, 10);
          if (existingSection) {
            const updated = await tx.templateSection.update({
              where: { id: existingSection.id },
              data: { title: sectionTitle || existingSection.title, sortOrder },
            });
            sectionId = updated.id;
          } else {
            const created = await tx.templateSection.create({
              data: {
                templateId,
                code: sectionCode,
                title: sectionTitle || sectionCode,
                sortOrder,
              },
            });
            sectionId = created.id;
            sectionsCreated++;
          }
          sectionCodeToId.set(sectionCode, sectionId);
          sectionTitleToId.set(normalizeTitle(sectionTitle || sectionCode), sectionId);
        }

        const subCode = row.subsectioncode?.toString().trim().toUpperCase();
        const subTitle = row.subsectiontitle?.toString().trim() || subCode;

        if (subCode) {
          if (!sectionIdToSubsections.has(sectionId)) {
            sectionIdToSubsections.set(sectionId, new Map());
          }
          const subMap = sectionIdToSubsections.get(sectionId)!;

          const existingSub = await tx.templateSubsection.findFirst({
            where: { sectionId, code: subCode, isDeleted: false },
          });

          const subSortOrder = isNaN(parseInt(row.sortorder, 10)) ? 0 : parseInt(row.sortorder, 10);
          let subId: string;
          if (existingSub) {
            const updatedSub = await tx.templateSubsection.update({
              where: { id: existingSub.id },
              data: { title: subTitle || existingSub.title, sortOrder: subSortOrder },
            });
            subId = updatedSub.id;
          } else {
            const createdSub = await tx.templateSubsection.create({
              data: {
                sectionId,
                code: subCode,
                title: subTitle || subCode,
                sortOrder: subSortOrder,
              },
            });
            subId = createdSub.id;
          }
          subMap.set(normalizeTitle(subTitle || subCode), subId);
        }
      }

      // 3. Parse QUESTIONS sheet
      const questionsSheet = workbook.Sheets['QUESTIONS'];
      const questionRows = this.parseSheetToNormalizedObjects(questionsSheet);
      let questionsCreated = 0;

      const sectionQuestionIndex = new Map<string, number>();

      for (let i = 0; i < questionRows.length; i++) {
        const row = questionRows[i];
        const sectionName = row.sectionname?.toString().trim();
        const subsectionName = row.subsectionname?.toString().trim();

        if (!sectionName) {
          warnings.push(`QUESTIONS row ${i + 2}: Missing section name — skipped`);
          continue;
        }

        const normSectionName = normalizeTitle(sectionName);
        let sectionId: string;

        if (sectionTitleToId.has(normSectionName)) {
          sectionId = sectionTitleToId.get(normSectionName)!;
        } else {
          // Dynamic section creation
          const cleanName = sectionName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
          const prefix = cleanName.substring(0, 3) || 'SEC';
          const sectionCode = `${prefix}-DYN-${sectionCodeToId.size + 1}`;
          
          const createdSection = await tx.templateSection.create({
            data: {
              templateId,
              code: sectionCode,
              title: sectionName,
              sortOrder: sectionCodeToId.size,
            },
          });
          sectionId = createdSection.id;
          sectionCodeToId.set(sectionCode, sectionId);
          sectionTitleToId.set(normSectionName, sectionId);
          sectionsCreated++;
          warnings.push(`QUESTIONS row ${i + 2}: Section '${sectionName}' not found in SECTIONS sheet. Dynamically created section with code '${sectionCode}'.`);
        }

        if (!sectionIdToSubsections.has(sectionId)) {
          sectionIdToSubsections.set(sectionId, new Map());
        }
        const subMap = sectionIdToSubsections.get(sectionId)!;

        let subsectionId: string | null = null;
        if (subsectionName) {
          const normSubName = normalizeTitle(subsectionName);
          if (subMap.has(normSubName)) {
            subsectionId = subMap.get(normSubName)!;
          } else {
            // Dynamic subsection creation
            const secCode = Array.from(sectionCodeToId.entries()).find(([code, id]) => id === sectionId)?.[0] || 'SEC';
            const subCode = `${secCode}-SUB-${subMap.size + 1}`;
            
            const createdSub = await tx.templateSubsection.create({
              data: {
                sectionId,
                code: subCode,
                title: subsectionName,
                sortOrder: subMap.size,
              },
            });
            subsectionId = createdSub.id;
            subMap.set(normSubName, subsectionId);
            warnings.push(`QUESTIONS row ${i + 2}: Subsection '${subsectionName}' not found under section '${sectionName}' in SECTIONS sheet. Dynamically created subsection with code '${subCode}'.`);
          }
        }

        if (!sectionQuestionIndex.has(sectionId)) {
          const count = await tx.templateQuestion.count({
            where: { sectionId, isDeleted: false },
          });
          sectionQuestionIndex.set(sectionId, count + 1);
        }
        const nextIdx = sectionQuestionIndex.get(sectionId)!;
        sectionQuestionIndex.set(sectionId, nextIdx + 1);

        let qCode = row.questioncode?.toString().trim();
        if (!qCode || qCode.toLowerCase() === 'auto') {
          const prefix = sectionName
            .replace(/[^a-zA-Z]/g, '')
            .substring(0, 3)
            .toUpperCase() || 'Q';
          const paddedNumber = String(nextIdx).padStart(3, '0');
          qCode = `${prefix}${paddedNumber}`;
        } else {
          qCode = qCode.toUpperCase();
        }

        const rtRaw = (row.responsetype?.toString().trim().toUpperCase() || 'OK_NOTOK').replace(/[-\s]/g, '_');
        const validResponseTypes = Object.values(QuestionResponseType) as string[];
        const responseType = validResponseTypes.includes(rtRaw)
          ? (rtRaw as QuestionResponseType)
          : QuestionResponseType.OK_NOTOK;
        if (row.responsetype && !validResponseTypes.includes(rtRaw)) {
          warnings.push(`QUESTIONS row ${i + 2} (${qCode}): Unknown response type '${row.responsetype}' — defaulted to OK_NOTOK`);
        }

        const sevRaw = row.defaultseverityiffail?.toString().trim().toUpperCase() || 'HIGH';
        const validSeverities = Object.values(DefectSeverity) as string[];
        const defaultSeverity = validSeverities.includes(sevRaw)
          ? (sevRaw as DefectSeverity)
          : DefectSeverity.HIGH;
        if (row.defaultseverityiffail && !validSeverities.includes(sevRaw)) {
          warnings.push(`QUESTIONS row ${i + 2} (${qCode}): Unknown severity '${row.defaultseverityiffail}' — defaulted to HIGH`);
        }

        const mandatoryStr = row.questionismandatory?.toString().trim().toLowerCase();
        const isMandatory = mandatoryStr === 'yes' || mandatoryStr === 'y' || mandatoryStr === 'true' || mandatoryStr === '1' || mandatoryStr === '';

        const evidenceStr = row.evidencerequirediffail?.toString().trim().toLowerCase();
        const requiresEvidenceIfFail = evidenceStr === 'yes' || evidenceStr === 'y' || evidenceStr === 'true' || evidenceStr === '1';

        const qText = row.questiontext?.toString().trim();
        if (!qText) {
          warnings.push(`QUESTIONS row ${i + 2} (${qCode}): Empty question text — skipped`);
          continue;
        }

        const qSortOrder = isNaN(parseInt(row.sortorder, 10)) ? questionsCreated : parseInt(row.sortorder, 10);

        const existingQuestion = await tx.templateQuestion.findFirst({
          where: { sectionId, code: qCode, isDeleted: false },
        });

        const applicableVesselTypes = row.applicablevesseltypes
          ? row.applicablevesseltypes.toString().split(',').map((t: string) => t.trim()).filter(Boolean)
          : [];

        const questionData = {
          templateId,
          sectionId,
          subsectionId,
          code: qCode,
          text: qText,
          guidanceNote: row.guidancenote?.toString().trim() || null,
          responseType,
          defaultSeverity,
          isMandatory,
          requiresEvidenceIfFail,
          applicableVesselTypes,
          defaultDept: row.defaultresponsibledepartment?.toString().trim() || null,
          sortOrder: qSortOrder,
          isActive: true,
        };

        if (existingQuestion) {
          await tx.templateQuestion.update({
            where: { id: existingQuestion.id },
            data: questionData,
          });
        } else {
          await tx.templateQuestion.create({
            data: questionData,
          });
          questionsCreated++;
        }
      }

      this.logger.log(
        `Template ${templateId}: imported ${questionsCreated} questions across ${sectionsCreated} sections`,
      );

      return { templateId, sectionsCreated, questionsCreated, warnings };
    });
  }
}
